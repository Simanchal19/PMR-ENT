import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { normalizeHomepageConfig } from "@/lib/homepageConfig";
import {
  getHomepageConfigServer,
  saveHomepageConfigServer,
} from "@/lib/homepageStore.server";
import {
  createServerSupabaseClient,
  getSupabaseAdminClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import type { UserRole } from "@/lib/types";

export const dynamic = "force-dynamic";

async function authorizeOwnerOrAdmin() {
  if (!isSupabaseConfigured) {
    return {
      error:
        "Authentication is required. Supabase authentication is not configured on this server.",
      status: 503 as const,
    };
  }

  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase client could not be initialized.", status: 503 as const };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized. Please sign in as Owner or Admin.", status: 401 as const };
  }

  const db = getSupabaseAdminClient() || supabase;
  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("id, business_id, full_name, email, role, is_active")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || !profile.is_active) {
    return { error: "Forbidden. Active account profile required.", status: 403 as const };
  }

  const role = profile.role as UserRole;
  if (role !== "owner" && role !== "admin") {
    return {
      error: "Forbidden. Only Owner or Admin accounts can modify homepage content.",
      status: 403 as const,
    };
  }

  return {
    businessId: String(profile.business_id),
    actorName: String(profile.full_name || profile.email || role),
    role,
  };
}

export async function GET() {
  try {
    const config = await getHomepageConfigServer();
    return NextResponse.json(
      { config },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Unable to load homepage configuration." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorizeOwnerOrAdmin();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  try {
    const existing = await getHomepageConfigServer();
    const incoming = (body.config && typeof body.config === "object"
      ? body.config
      : body) as Record<string, unknown>;

    const merged = normalizeHomepageConfig({
      ...existing,
      ...incoming,
      social: {
        ...existing.social,
        ...(incoming.social && typeof incoming.social === "object"
          ? (incoming.social as Record<string, unknown>)
          : {}),
      },
      updatedBy: auth.actorName,
    });

    const result = await saveHomepageConfigServer(merged, {
      businessId: auth.businessId,
    });

    revalidatePath("/");

    return NextResponse.json({
      ok: true,
      storage: result.storage,
      config: result.config,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to save homepage configuration." },
      { status: 500 }
    );
  }
}
