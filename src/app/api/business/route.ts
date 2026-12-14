import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, getSupabaseAdminClient } from "@/lib/supabase/server";
import type { BusinessProfile, UserRole } from "@/lib/types";

interface AuthenticatedCaller {
  db: NonNullable<ReturnType<typeof getSupabaseAdminClient>> | NonNullable<ReturnType<typeof createServerSupabaseClient>>;
  businessId: string;
  role: UserRole;
}

async function authorizeCaller(): Promise<
  AuthenticatedCaller | { error: string; status: 401 | 403 | 503 }
> {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return { error: "Supabase is not configured on this server.", status: 503 };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized. Please sign in again.", status: 401 };
  }

  const db = getSupabaseAdminClient() || supabase;

  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("id, business_id, role, is_active")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || !profile.is_active) {
    return { error: "Forbidden. Active user profile required.", status: 403 };
  }

  return {
    db,
    businessId: profile.business_id,
    role: profile.role as UserRole,
  };
}

function mapBusinessRow(row: Record<string, any>): BusinessProfile {
  return {
    name: String(row.name || row.legal_name || "SHRI SAHU SONS"),
    shortName: String(row.short_name || "SSS").toUpperCase().slice(0, 5),
    tagline:
      row.tagline !== null && row.tagline !== undefined
        ? String(row.tagline)
        : "Building Materials, Cement, Steel & Electricals ERP",
    gstin: String(row.gstin || ""),
    phone: String(row.phone || ""),
    email: String(row.email || ""),
    address: String(row.address || ""),
    updatedAt: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export async function GET() {
  const auth = await authorizeCaller();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.db
    .from("businesses")
    .select("*")
    .eq("id", auth.businessId)
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Business record not found." },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: mapBusinessRow(data) });
}

export async function PATCH(request: NextRequest) {
  const auth = await authorizeCaller();
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (auth.role !== "owner" && auth.role !== "admin") {
    return NextResponse.json(
      { error: "Only Owner or Admin accounts can update company details." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => null);
  const name = String(body?.name || "").trim();
  const shortName = String(body?.shortName || "SSS")
    .trim()
    .toUpperCase()
    .slice(0, 5);
  const tagline = String(body?.tagline ?? "").trim();
  const gstin = String(body?.gstin ?? "")
    .trim()
    .toUpperCase();
  const phone = String(body?.phone ?? "").trim();
  const email = String(body?.email ?? "").trim();
  const address = String(body?.address ?? "").trim();

  if (!name) {
    return NextResponse.json(
      { error: "Company / Legal Trade Name is required." },
      { status: 400 }
    );
  }

  const basePayload = {
    name,
    legal_name: name,
    gstin,
    phone,
    email,
    address,
  };

  let { data, error } = await auth.db
    .from("businesses")
    .update({
      ...basePayload,
      short_name: shortName || "SSS",
      tagline,
    })
    .eq("id", auth.businessId)
    .select("*")
    .single();

  // Fallback if an older schema lacks short_name / tagline columns
  if (error && (error.code === "42703" || /short_name|tagline/i.test(error.message))) {
    const fallbackRes = await auth.db
      .from("businesses")
      .update(basePayload)
      .eq("id", auth.businessId)
      .select("*")
      .single();

    if (!fallbackRes.error && fallbackRes.data) {
      const mapped = mapBusinessRow(fallbackRes.data);
      return NextResponse.json({
        profile: { ...mapped, shortName: shortName || mapped.shortName, tagline },
      });
    }
    error = fallbackRes.error;
    data = fallbackRes.data;
  }

  if (error || !data) {
    return NextResponse.json(
      { error: error?.message || "Failed to update business profile in Supabase." },
      { status: 500 }
    );
  }

  return NextResponse.json({ profile: mapBusinessRow(data) });
}
