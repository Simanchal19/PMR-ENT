import { NextRequest, NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

const ALLOWED_ROLES: UserRole[] = ["owner", "manager", "admin", "operator", "viewer"];

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !serviceKey) return null;
  return createSupabaseAdmin(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function authorizeCaller() {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase is not configured on this server.", status: 503 as const };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized. Please sign in again.", status: 401 as const };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, business_id, role, is_active")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || !profile.is_active) {
    return { error: "Forbidden. Active user profile required.", status: 403 as const };
  }

  if (profile.role !== "owner" && profile.role !== "admin") {
    return {
      error: "Forbidden. Only Owner or Admin accounts can manage users.",
      status: 403 as const,
    };
  }

  return { supabase, user, profile };
}

function mapProfileRow(row: any) {
  return {
    id: row.id,
    email: row.email,
    username: row.username || (row.email ? String(row.email).split("@")[0] : "user"),
    fullName: row.full_name,
    role: row.role as UserRole,
    businessId: row.business_id,
    isActive: row.is_active ?? true,
    avatarUrl: row.avatar_url || undefined,
    lastLogin: row.last_login || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET() {
  const auth = await authorizeCaller();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { supabase, profile } = auth;
  const adminClient = getAdminClient();
  const db = adminClient || supabase;

  const { data, error } = await db
    .from("profiles")
    .select("id, business_id, username, full_name, email, role, avatar_url, is_active, last_login, created_at, updated_at")
    .eq("business_id", profile.business_id)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    users: (data || []).map(mapProfileRow),
    serviceRoleConfigured: Boolean(adminClient),
  });
}

export async function POST(request: NextRequest) {
  const auth = await authorizeCaller();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const adminClient = getAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is missing on the server. Add it in .env.local / Vercel Environment Variables to create Supabase users from the UI.",
      },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const fullName = String(body?.fullName || "").trim();
  const username = String(body?.username || "")
    .trim()
    .toLowerCase();
  const email = String(body?.email || "")
    .trim()
    .toLowerCase();
  const password = String(body?.password || "");
  const role = String(body?.role || "manager") as UserRole;

  if (!fullName || !username || !email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Full name, username, and a valid email address are required." },
      { status: 400 }
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters long." },
      { status: 400 }
    );
  }
  if (!ALLOWED_ROLES.includes(role)) {
    return NextResponse.json({ error: "Invalid role specified." }, { status: 400 });
  }

  const { data: createdAuth, error: createAuthError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      full_name: fullName,
      username,
      role,
    },
  });

  if (createAuthError || !createdAuth.user) {
    return NextResponse.json(
      { error: createAuthError?.message || "Failed to create Supabase Auth user." },
      { status: 400 }
    );
  }

  const { data: insertedProfile, error: profileInsertError } = await adminClient
    .from("profiles")
    .insert({
      id: createdAuth.user.id,
      business_id: auth.profile.business_id,
      username,
      allowed_usernames: [username],
      full_name: fullName,
      email,
      role,
      is_active: true,
    })
    .select("id, business_id, username, full_name, email, role, avatar_url, is_active, last_login, created_at, updated_at")
    .single();

  if (profileInsertError) {
    await adminClient.auth.admin.deleteUser(createdAuth.user.id);
    return NextResponse.json({ error: profileInsertError.message }, { status: 400 });
  }

  return NextResponse.json({ user: mapProfileRow(insertedProfile) }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await authorizeCaller();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const adminClient = getAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is missing on the server. Add it in .env.local / Vercel Environment Variables to update Supabase users.",
      },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const targetId = String(body?.id || "");
  const action = String(body?.action || "update_profile");

  if (!targetId) {
    return NextResponse.json({ error: "User ID is required." }, { status: 400 });
  }

  const { data: existing, error: fetchError } = await adminClient
    .from("profiles")
    .select("*")
    .eq("id", targetId)
    .eq("business_id", auth.profile.business_id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json({ error: "User profile not found." }, { status: 404 });
  }

  if (action === "reset_password") {
    const newPassword = String(body?.password || "");
    if (newPassword.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const { error } = await adminClient.auth.admin.updateUserById(targetId, {
      password: newPassword,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  }

  if (action === "toggle_status") {
    const isActive = Boolean(body?.isActive);
    if (!isActive && existing.role === "admin") {
      const { count } = await adminClient
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("business_id", auth.profile.business_id)
        .eq("role", "admin")
        .eq("is_active", true)
        .neq("id", targetId);

      if ((count || 0) === 0) {
        return NextResponse.json(
          { error: "Cannot deactivate the only active Administrator account." },
          { status: 400 }
        );
      }
    }

    const { error: authBanErr } = await adminClient.auth.admin.updateUserById(targetId, {
      ban_duration: isActive ? "none" : "876000h",
    });
    if (authBanErr) {
      return NextResponse.json({ error: authBanErr.message }, { status: 400 });
    }

    const { data: updated, error: updateErr } = await adminClient
      .from("profiles")
      .update({ is_active: isActive })
      .eq("id", targetId)
      .select("id, business_id, username, full_name, email, role, avatar_url, is_active, last_login, created_at, updated_at")
      .single();

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    return NextResponse.json({ user: mapProfileRow(updated) });
  }

  // Default: update_profile
  const fullName = body?.fullName !== undefined ? String(body.fullName).trim() : existing.full_name;
  const username =
    body?.username !== undefined
      ? String(body.username).trim().toLowerCase()
      : existing.username;
  const email =
    body?.email !== undefined ? String(body.email).trim().toLowerCase() : existing.email;
  const role = (body?.role !== undefined ? String(body.role) : existing.role) as UserRole;

  if (!fullName || !email || !email.includes("@")) {
    return NextResponse.json({ error: "Full name and valid email are required." }, { status: 400 });
  }
  if (!ALLOWED_ROLES.includes(role)) {
    return NextResponse.json({ error: "Invalid role specified." }, { status: 400 });
  }

  const { error: authUpdateErr } = await adminClient.auth.admin.updateUserById(targetId, {
    email,
    user_metadata: {
      full_name: fullName,
      username,
      role,
    },
  });
  if (authUpdateErr) {
    return NextResponse.json({ error: authUpdateErr.message }, { status: 400 });
  }

  const { data: updatedProfile, error: profileUpdateErr } = await adminClient
    .from("profiles")
    .update({
      full_name: fullName,
      username,
      email,
      role,
    })
    .eq("id", targetId)
    .select("id, business_id, username, full_name, email, role, avatar_url, is_active, last_login, created_at, updated_at")
    .single();

  if (profileUpdateErr) {
    return NextResponse.json({ error: profileUpdateErr.message }, { status: 400 });
  }

  return NextResponse.json({ user: mapProfileRow(updatedProfile) });
}

export async function DELETE(request: NextRequest) {
  const auth = await authorizeCaller();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const adminClient = getAdminClient();
  if (!adminClient) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is missing on the server. Add it in .env.local / Vercel Environment Variables to delete Supabase users.",
      },
      { status: 503 }
    );
  }

  const targetId = request.nextUrl.searchParams.get("id") || "";
  if (!targetId) {
    return NextResponse.json({ error: "User ID is required." }, { status: 400 });
  }
  if (targetId === auth.user.id) {
    return NextResponse.json({ error: "You cannot delete your own active account." }, { status: 400 });
  }

  const { data: existing } = await adminClient
    .from("profiles")
    .select("id, role")
    .eq("id", targetId)
    .eq("business_id", auth.profile.business_id)
    .single();

  if (!existing) {
    return NextResponse.json({ error: "User profile not found." }, { status: 404 });
  }

  if (existing.role === "admin") {
    const { count } = await adminClient
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("business_id", auth.profile.business_id)
      .eq("role", "admin")
      .neq("id", targetId);

    if ((count || 0) === 0) {
      return NextResponse.json(
        { error: "Cannot delete the last remaining Administrator account." },
        { status: 400 }
      );
    }
  }

  const { error: deleteErr } = await adminClient.auth.admin.deleteUser(targetId);
  if (deleteErr) {
    return NextResponse.json({ error: deleteErr.message }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
