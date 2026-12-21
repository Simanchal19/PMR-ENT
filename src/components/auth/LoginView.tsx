"use client";

import { useState, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Crown,
  BriefcaseBusiness,
  ShieldCheck,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Loader2,
  KeyRound,
  ArrowLeft,
  Home,
} from "lucide-react";
import Link from "next/link";
import { BusinessProfile, PortalRole } from "@/lib/types";
import { getBusinessProfile } from "@/lib/storage";
import {
  signInWithPortal,
  requestPasswordReset,
  PORTAL_METADATA,
  getClientSession,
} from "@/lib/auth";

interface LoginViewProps {
  initialRole?: PortalRole | null;
}

function BrandLogoMark({ className = "w-14 h-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 86 44" className={`${className} shrink-0`} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="loginLogoGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FBE69B" />
          <stop offset="50%" stopColor="#D9AF43" />
          <stop offset="100%" stopColor="#A9781B" />
        </linearGradient>
      </defs>
      <path d="M62 11V18" stroke="url(#loginLogoGold)" strokeWidth="2.8" strokeLinecap="round" />
      <path
        d="M8 24L43 6L78 24"
        stroke="url(#loginLogoGold)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M14 22V39" stroke="url(#loginLogoGold)" strokeWidth="2.8" strokeLinecap="round" />
      <rect x="36" y="18" width="5.5" height="5.5" rx="0.6" fill="url(#loginLogoGold)" />
      <rect x="44" y="18" width="5.5" height="5.5" rx="0.6" fill="url(#loginLogoGold)" />
      <rect x="36" y="25.5" width="5.5" height="5.5" rx="0.6" fill="url(#loginLogoGold)" />
      <rect x="44" y="25.5" width="5.5" height="5.5" rx="0.6" fill="url(#loginLogoGold)" />
    </svg>
  );
}

const PORTAL_DISPLAY: Record<
  PortalRole,
  {
    label: string;
    subtitle: string;
    accentPill: string;
    buttonGrad: string;
  }
> = {
  owner: {
    label: "Owner Portal",
    subtitle: "Executive oversight, website administration & financial control",
    accentPill: "bg-[#D4AF37]/15 text-[#FCE79C] border-[#D4AF37]/40",
    buttonGrad:
      "from-[#E6C05A] via-[#D4AF37] to-[#B07E1E] text-[#081224] hover:brightness-105 shadow-[#D4AF37]/20",
  },
  manager: {
    label: "Manager Portal",
    subtitle: "Daily business operations, billing & customer accounts",
    accentPill: "bg-emerald-500/15 text-emerald-300 border-emerald-400/35",
    buttonGrad:
      "from-emerald-500 to-teal-600 text-white hover:from-emerald-600 hover:to-teal-700 shadow-emerald-500/20",
  },
  admin: {
    label: "Admin Portal",
    subtitle: "System governance, users, audit logs & site management",
    accentPill: "bg-amber-500/15 text-amber-200 border-amber-400/35",
    buttonGrad:
      "from-[#E6C05A] via-[#D4AF37] to-[#B07E1E] text-[#081224] hover:brightness-105 shadow-[#D4AF37]/20",
  },
};

export default function LoginView({ initialRole = null }: LoginViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [activePortal, setActivePortal] = useState<PortalRole>(initialRole || "owner");
  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [suggestedPortal, setSuggestedPortal] = useState<PortalRole | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Forgot password modal state
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>({
    name: "SHRI SAHU SONS",
    shortName: "SSS",
    tagline: "Best in Class Building Materials Integrator",
    gstin: "",
    phone: "",
    email: "",
    address: "",
  });

  useEffect(() => {
    const profile = getBusinessProfile();
    setBusinessProfile({
      ...profile,
      name: profile.name || "SHRI SAHU SONS",
      tagline:
        profile.tagline === "Building Materials, Cement, Steel & Electricals ERP" ||
        profile.tagline === "Best in Class Building Materials Integration"
          ? "Best in Class Building Materials Integrator"
          : profile.tagline || "Best in Class Building Materials Integrator",
    });

    const session = getClientSession();
    if (session && session.user?.role) {
      const redirect = session.user.role === "admin" ? "/settings" : "/dashboard";
      router.replace(redirect);
    }
  }, [router]);

  useEffect(() => {
    if (initialRole) {
      setActivePortal(initialRole);
      setErrorMsg(null);
      setSuggestedPortal(null);
    }
  }, [initialRole]);

  const handleTabChange = (role: PortalRole) => {
    setActivePortal(role);
    setErrorMsg(null);
    setSuggestedPortal(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuggestedPortal(null);
    setSuccessMsg(null);
    setIsLoading(true);

    try {
      const res = await signInWithPortal({
        emailOrUsername,
        password,
        portalRole: activePortal,
        rememberMe,
      });

      if (!res.success) {
        setErrorMsg(res.error || "Authentication failed. Please verify your credentials.");
        if (res.suggestedPortal) {
          setSuggestedPortal(res.suggestedPortal);
        }
        setIsLoading(false);
        return;
      }

      setSuccessMsg(`Welcome, ${res.user?.fullName}!`);
      const returnUrl = searchParams.get("from");
      const target = returnUrl || res.redirectTo || "/dashboard";

      setTimeout(() => {
        window.location.href = target;
      }, 300);
    } catch (err: any) {
      setErrorMsg(err.message || "An unexpected network error occurred.");
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);
    setResetLoading(true);

    try {
      const res = await requestPasswordReset(resetEmail);
      if (!res.success) {
        setResetError(res.message);
      } else {
        setResetSuccess(res.message);
        setTimeout(() => {
          setShowForgotPassword(false);
          setResetSuccess(null);
          setResetEmail("");
        }, 2500);
      }
    } catch (err: any) {
      setResetError(err.message || "Unable to send password recovery instructions.");
    } finally {
      setResetLoading(false);
    }
  };

  const activeDisplay = PORTAL_DISPLAY[activePortal];

  return (
    <div className="relative min-h-screen w-full bg-[#071122] text-slate-100 flex flex-col justify-between overflow-x-hidden font-sans">
      {/* Architectural Twilight Backdrop + Atmospheric Layers */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/hero-architectural.jpg"
          alt=""
          className="w-full h-full object-cover object-center opacity-35"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 20% 20%, rgba(212,175,55,0.12) 0%, transparent 45%), linear-gradient(135deg, rgba(7,16,33,0.96) 0%, rgba(9,20,40,0.88) 55%, rgba(6,12,24,0.96) 100%)",
          }}
        />
        <div className="absolute inset-0 bg-[radial-gradient(rgba(212,175,55,0.08)_1px,transparent_1px)] [background-size:28px_28px] opacity-30" />
      </div>

      {/* Top Navigation Strip */}
      <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-8 pt-4 sm:pt-6 flex items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0D1A30]/85 hover:bg-[#16294B] border border-[#D4AF37]/40 hover:border-[#F3D37A] text-xs font-semibold text-[#F7F1E3] hover:text-[#FCE79C] transition-all shadow-sm"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Homepage</span>
        </Link>

        <Link
          href="/"
          aria-label="Home"
          title="Home"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0D1A30]/80 hover:bg-[#16294B] border border-white/10 hover:border-[#D4AF37]/40 text-xs font-medium text-slate-300 hover:text-white transition-all"
        >
          <Home className="w-3.5 h-3.5 text-[#E5BE5B]" />
          <span className="hidden sm:inline">Home</span>
        </Link>
      </header>

      {/* Main Split Container */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-10 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* LEFT SHOWCASE COLUMN (Desktop rich branding; compact header on Mobile) */}
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
            <div className="inline-flex items-center justify-center lg:justify-start gap-3">
              <div className="p-2.5 rounded-2xl bg-[#0D1A30]/90 border border-[#D4AF37]/40 shadow-lg">
                <BrandLogoMark className="w-12 h-7 sm:w-14 sm:h-8" />
              </div>
              <div className="text-left">
                <div
                  className="text-lg sm:text-xl font-extrabold tracking-[0.06em] uppercase bg-gradient-to-b from-[#FCE9A6] via-[#E2B74B] to-[#B68324] bg-clip-text text-transparent"
                  style={{ fontFamily: "var(--font-cinzel), serif" }}
                >
                  {businessProfile.name}
                </div>
                <div className="text-[11px] sm:text-xs text-[#E8DFC9] font-medium">
                  {businessProfile.tagline}
                </div>
              </div>
            </div>

            <div className="hidden lg:block space-y-3 pt-1">
              <p className="text-sm text-slate-300 leading-relaxed max-w-md">
                Sign in with your authorized role credentials to manage business operations,
                website content, and system administration.
              </p>
            </div>
          </div>

          {/* RIGHT SIGN-IN CARD */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <div className="w-full max-w-[440px] rounded-3xl p-[1.5px] bg-gradient-to-br from-[#F3D37A]/55 via-[#D4AF37]/25 to-[#0D1A30] shadow-[0_28px_80px_rgba(0,0,0,0.75)]">
              <div className="w-full rounded-[22px] bg-[#0B1526]/95 backdrop-blur-2xl p-5 sm:p-8 space-y-5">
                {/* Card Title */}
                <div className="space-y-1">
                  <h2
                    className="text-2xl sm:text-[28px] font-bold text-white tracking-tight"
                    style={{ fontFamily: "var(--font-playfair), serif" }}
                  >
                    Sign In
                  </h2>
                  <p className="text-xs text-slate-400">
                    Select your portal role and enter your registered credentials.
                  </p>
                </div>

                {/* 3-Way Role Switcher */}
                <div className="grid grid-cols-3 gap-1 bg-[#07101F] p-1 rounded-2xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => handleTabChange("owner")}
                    className={`py-2.5 px-2 rounded-xl font-bold text-xs transition-all duration-200 flex items-center justify-center gap-1.5 ${
                      activePortal === "owner"
                        ? "bg-gradient-to-r from-[#E6C05A] to-[#C28E28] text-[#081224] shadow-md"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span>Owner</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTabChange("manager")}
                    className={`py-2.5 px-2 rounded-xl font-bold text-xs transition-all duration-200 flex items-center justify-center gap-1.5 ${
                      activePortal === "manager"
                        ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <BriefcaseBusiness className="w-3.5 h-3.5 shrink-0" />
                    <span>Manager</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTabChange("admin")}
                    className={`py-2.5 px-2 rounded-xl font-bold text-xs transition-all duration-200 flex items-center justify-center gap-1.5 ${
                      activePortal === "admin"
                        ? "bg-gradient-to-r from-[#E6C05A] to-[#C28E28] text-[#081224] shadow-md"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Admin</span>
                  </button>
                </div>

                {/* Error Alert */}
                {errorMsg && (
                  <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div className="leading-snug font-medium">{errorMsg}</div>
                    </div>
                    {suggestedPortal && suggestedPortal !== activePortal && (
                      <button
                        type="button"
                        onClick={() => handleTabChange(suggestedPortal)}
                        className="w-full py-1.5 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] transition-colors flex items-center justify-center gap-1.5"
                      >
                        <span>Switch to {PORTAL_METADATA[suggestedPortal].title}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

                {/* Success Alert */}
                {successMsg && (
                  <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="font-semibold">{successMsg}</div>
                  </div>
                )}

                {/* Form */}
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Email Address
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Mail className="w-4 h-4" />
                      </div>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        inputMode="email"
                        value={emailOrUsername}
                        onChange={(e) => setEmailOrUsername(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full pl-10 pr-3.5 py-3 rounded-xl border border-white/15 bg-[#07101F]/90 hover:border-[#D4AF37]/45 focus:border-[#F3D37A] focus:outline-hidden focus:ring-2 focus:ring-[#D4AF37]/30 font-medium text-white text-base sm:text-sm transition-all placeholder:text-slate-500 [&:-webkit-autofill]:shadow-[inset_0_0_0px_1000px_#07101F] [&:-webkit-autofill]:[-webkit-text-fill-color:#ffffff]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-10 pr-11 py-3 rounded-xl border border-white/15 bg-[#07101F]/90 hover:border-[#D4AF37]/45 focus:border-[#F3D37A] focus:outline-hidden focus:ring-2 focus:ring-[#D4AF37]/30 font-medium text-white text-base sm:text-sm transition-all placeholder:text-slate-500 [&:-webkit-autofill]:shadow-[inset_0_0_0px_1000px_#07101F] [&:-webkit-autofill]:[-webkit-text-fill-color:#ffffff]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-[#F3D37A] transition-colors"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-0.5">
                    <label className="flex items-center gap-2 cursor-pointer select-none py-1">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="w-4 h-4 rounded border-white/25 bg-[#07101F] text-[#D4AF37] focus:ring-[#D4AF37]"
                      />
                      <span className="font-medium text-slate-300 text-xs">Remember Me</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => {
                        setShowForgotPassword(true);
                        setResetEmail(emailOrUsername.includes("@") ? emailOrUsername : "");
                        setResetError(null);
                        setResetSuccess(null);
                      }}
                      className="font-semibold text-[#E5C15C] hover:text-[#FCE79C] text-xs transition-colors py-1"
                    >
                      Forgot password?
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm shadow-lg transition-all duration-200 flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60 bg-gradient-to-r mt-2 ${activeDisplay.buttonGrad}`}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Signing In...</span>
                      </>
                    ) : (
                      <>
                        <span>Sign In</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                <div className="pt-4 border-t border-white/10 flex items-center justify-center gap-1.5 text-[11px] text-slate-400 font-medium">
                  <Lock className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span>Protected by Supabase Role-Based Access Control</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Subtle Footer Note */}
      <footer className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-8 pb-4 text-center text-[11px] text-slate-400">
        {businessProfile.name} · Secure Portal
      </footer>

      {/* Forgot Password Modal */}
      {showForgotPassword && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#0B1526] border border-[#D4AF37]/40 rounded-3xl max-w-md w-full p-6 text-slate-100 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#F3D37A] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-white">Reset Password</h3>
                <p className="text-xs text-slate-400">
                  Enter your registered email to receive recovery instructions.
                </p>
              </div>
            </div>

            {resetError && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{resetError}</span>
              </div>
            )}

            {resetSuccess && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-emerald-200 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{resetSuccess}</span>
              </div>
            )}

            <form onSubmit={handleResetPassword} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-300 mb-1.5">
                  Registered Account Email
                </label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#07101F] text-white focus:outline-hidden focus:ring-2 focus:ring-[#D4AF37]/40 focus:border-[#F3D37A] text-base sm:text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(false)}
                  className="px-4 py-2 rounded-xl text-slate-300 hover:bg-white/10 font-semibold text-xs transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#E6C05A] to-[#C28E28] text-[#081224] font-bold text-xs flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                >
                  {resetLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Send Reset Link</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
