import { redirect } from "next/navigation";
import OwnerAdminPanel from "@/components/admin/OwnerAdminPanel";
import { getHomepageConfigServer } from "@/lib/homepageStore.server";
import {
  createServerSupabaseClient,
  getSupabaseAdminClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import type { AuthUser, UserRole } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Owner Website Panel — SHRI SAHU SONS",
  description: "Secure Owner & Admin panel for managing SHRI SAHU SONS homepage content.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminPanelPage() {
  if (!isSupabaseConfigured) {
    redirect("/login?from=/admin");
  }

  const supabase = createServerSupabaseClient();
  if (!supabase) {
    redirect("/login?from=/admin");
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login?from=/admin");
  }

  const db = getSupabaseAdminClient() || supabase;
  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("id, business_id, username, full_name, email, role, is_active, avatar_url")
    .eq("id", user.id)
    .single();

  if (profileError || !profile || !profile.is_active) {
    redirect("/login?from=/admin");
  }

  const role = profile.role as UserRole;
  if (role !== "owner" && role !== "admin") {
    redirect("/dashboard");
  }

  const initialUser: AuthUser = {
    id: profile.id,
    email: profile.email || user.email || "",
    username: profile.username || (profile.email || "owner").split("@")[0],
    fullName: profile.full_name || "Owner",
    role,
    businessId: profile.business_id,
    avatarUrl: profile.avatar_url || undefined,
    isActive: profile.is_active ?? true,
  };

  const initialConfig = await getHomepageConfigServer();

  return <OwnerAdminPanel initialConfig={initialConfig} initialUser={initialUser} />;
}
