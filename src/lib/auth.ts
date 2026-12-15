import { AuthUser, AuthSession, UserRole, PortalRole } from "./types";
import { setStoredUserRole, addAuditLog } from "./storage";
import { flushPendingErpSync, resetErpSyncClientState } from "./erpSync";
import { createClient, isSupabaseConfigured } from "./supabase/client";

export const AUTH_COOKIE_NAME = "tpm_auth_session";

export const PORTAL_METADATA: Record<
  PortalRole,
  {
    title: string;
    badge: string;
    description: string;
    targetDashboard: string;
    allowedRole: UserRole;
    accentColor: string;
  }
> = {
  owner: {
    title: "Owner Login",
    badge: "Executive Control",
    description: "Complete business overview, financial performance and management control.",
    targetDashboard: "/dashboard",
    allowedRole: "owner",
    accentColor: "from-blue-600 to-indigo-700",
  },
  manager: {
    title: "Manager Login",
    badge: "Operations Desk",
    description: "Manage daily business operations, sales, customers and collections.",
    targetDashboard: "/dashboard",
    allowedRole: "manager",
    accentColor: "from-emerald-600 to-teal-700",
  },
  admin: {
    title: "Admin Login",
    badge: "System Administration",
    description:
      "Manage users, system settings, Excel migration, audit logs and authorized financial corrections.",
    targetDashboard: "/settings",
    allowedRole: "admin",
    accentColor: "from-purple-600 to-indigo-800",
  },
};

export interface SignInParams {
  emailOrUsername: string;
  password: string;
  portalRole: PortalRole;
  rememberMe?: boolean;
}

export interface AuthResult {
  success: boolean;
  error?: string;
  user?: AuthUser;
  redirectTo?: string;
  suggestedPortal?: PortalRole;
}

function parseCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(^|;\\s*)(${name})=([^;]*)`));
  return match ? decodeURIComponent(match[3]) : null;
}

function setCookie(name: string, value: string, days: number) {
  if (typeof document === "undefined") return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  const secureAttr = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax${secureAttr}`;
}

function removeCookie(name: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
}

/**
 * Read the current active authenticated session from client cookie.
 */
export function getClientSession(): AuthSession | null {
  const raw = parseCookie(AUTH_COOKIE_NAME);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as AuthSession;
    if (session.expiresAt && Date.now() > session.expiresAt) {
      removeCookie(AUTH_COOKIE_NAME);
      return null;
    }
    return session;
  } catch {
    removeCookie(AUTH_COOKIE_NAME);
    return null;
  }
}

/**
 * Unified Role-Based Sign In via Supabase Authentication.
 * Enforces strict matching between portal type and user's public.profiles role.
 */
export async function signInWithPortal(params: SignInParams): Promise<AuthResult> {
  const email = params.emailOrUsername.trim().toLowerCase();
  const password = params.password;
  const portalRole = params.portalRole;
  const meta = PORTAL_METADATA[portalRole];

  if (!email || !email.includes("@")) {
    return { success: false, error: "Please enter a valid registered email address." };
  }
  if (!password) {
    return { success: false, error: "Please enter your password." };
  }

  if (!isSupabaseConfigured) {
    return {
      success: false,
      error:
        "Supabase Authentication is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    };
  }

  const supabase = createClient();
  if (!supabase) {
    return {
      success: false,
      error: "Unable to initialize Supabase client.",
    };
  }

  try {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (authError || !authData.user) {
      return {
        success: false,
        error: authError?.message || "Invalid email or password.",
      };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, business_id, username, full_name, email, role, is_active, avatar_url")
      .eq("id", authData.user.id)
      .single();

    if (profileError || !profile) {
      await supabase.auth.signOut();
      const detail = profileError
        ? `[${profileError.code || "DB_ERR"}] ${profileError.message}${
            profileError.details ? ` — ${profileError.details}` : ""
          } (Auth UID: ${authData.user.id})`
        : `No matching row returned for Auth UID: ${authData.user.id}`;
      return {
        success: false,
        error: `Access Denied: Unable to load ERP profile from public.profiles. ${detail}`,
      };
    }

    if (profile.is_active === false) {
      await supabase.auth.signOut();
      return {
        success: false,
        error: "This account has been deactivated. Please contact your System Administrator.",
      };
    }

    const actualRole = profile.role as UserRole;
    if (actualRole !== meta.allowedRole) {
      await supabase.auth.signOut();
      const suggestedPortal: PortalRole | undefined =
        actualRole === "owner" || actualRole === "manager" || actualRole === "admin"
          ? actualRole
          : undefined;
      return {
        success: false,
        suggestedPortal,
        error: `Access Denied: Your account is registered as '${actualRole.toUpperCase()}'. Please sign in through the ${actualRole.toUpperCase()} Login portal.`,
      };
    }

    // Best-effort last_login update
    await supabase
      .from("profiles")
      .update({ last_login: new Date().toISOString() })
      .eq("id", profile.id);

    const authUser: AuthUser = {
      id: profile.id,
      email: profile.email || authData.user.email || email,
      username: profile.username || (profile.email || email).split("@")[0] || "user",
      fullName: profile.full_name || "Enterprise User",
      role: actualRole,
      businessId: profile.business_id,
      avatarUrl: profile.avatar_url || undefined,
      isActive: profile.is_active ?? true,
      lastLogin: new Date().toISOString(),
    };

    const days = params.rememberMe ? 30 : 1;
    const session: AuthSession = {
      user: authUser,
      token: "supabase-ssr",
      expiresAt: Date.now() + days * 864e5,
    };

    setCookie(AUTH_COOKIE_NAME, JSON.stringify(session), days);
    setStoredUserRole(actualRole);

    addAuditLog({
      action: "USER_LOGIN",
      entity: `User ${authUser.email} (${actualRole.toUpperCase()})`,
      actor: authUser.fullName,
      notes: `Authenticated through ${meta.title} via Supabase Auth.`,
    });

    return {
      success: true,
      user: authUser,
      redirectTo: meta.targetDashboard,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Authentication failed. Please try again.",
    };
  }
}

/**
 * Sign Out: Clears Supabase session and active session cookie.
 */
export async function signOutUser(): Promise<void> {
  const current = getClientSession();
  if (current) {
    addAuditLog({
      action: "USER_LOGOUT",
      entity: `User ${current.user.email}`,
      actor: current.user.fullName,
      notes: "User signed out from active session.",
    });
  }

  try {
    await flushPendingErpSync();
  } catch {
    // Best-effort flush before clearing session
  }

  if (isSupabaseConfigured) {
    try {
      const supabase = createClient();
      if (supabase) await supabase.auth.signOut();
    } catch {
      // Ignore signOut errors
    }
  }

  resetErpSyncClientState();
  removeCookie(AUTH_COOKIE_NAME);
  setStoredUserRole("owner");
}

/**
 * Request Password Reset via Supabase Authentication.
 */
export async function requestPasswordReset(
  email: string
): Promise<{ success: boolean; message: string }> {
  const trimmed = (email || "").trim().toLowerCase();
  if (!trimmed || !trimmed.includes("@")) {
    return { success: false, message: "Please provide a valid email address." };
  }

  if (!isSupabaseConfigured) {
    return {
      success: false,
      message: "Supabase Authentication is not configured.",
    };
  }

  const supabase = createClient();
  if (!supabase) {
    return {
      success: false,
      message: "Unable to initialize Supabase client.",
    };
  }

  try {
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: `${typeof window !== "undefined" ? window.location.origin : ""}/login?reset=success`,
    });

    if (error) {
      return { success: false, message: error.message };
    }

    addAuditLog({
      action: "PASSWORD_RESET_REQUEST",
      entity: `User ${trimmed}`,
      actor: trimmed,
      notes: "Requested Supabase password recovery email.",
    });

    return {
      success: true,
      message: `Password recovery instructions have been sent to ${trimmed}. Please check your inbox.`,
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || "Unable to send password recovery instructions.",
    };
  }
}
