"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  FileText,
  Image as ImageIcon,
  Share2,
  Eye,
  Settings,
  LogOut,
  Save,
  CheckCircle2,
  AlertCircle,
  Upload,
  Crop,
  RotateCcw,
  Trash2,
  ExternalLink,
  Monitor,
  Smartphone,
  ShieldCheck,
  KeyRound,
  ArrowUpRight,
  Menu,
  X,
  Phone,
  Sparkles,
  UserCheck,
  Loader2,
} from "lucide-react";
import {
  DEFAULT_HERO_BACKGROUND_URL,
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_PROPRIETOR_PHOTO_URL,
  HomepageConfig,
} from "@/lib/homepageConfig";
import { AuthUser } from "@/lib/types";
import { getClientSession, requestPasswordReset, signOutUser } from "@/lib/auth";
import CorporateHomepage from "@/components/storefront/CorporateHomepage";
import ImageCropperModal from "./ImageCropperModal";

type AdminTabId =
  | "dashboard"
  | "content"
  | "images"
  | "social"
  | "preview"
  | "account";

const ADMIN_NAV_ITEMS: {
  id: AdminTabId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Overview & quick actions",
    icon: LayoutDashboard,
  },
  {
    id: "content",
    label: "Homepage Content",
    description: "Identity, hero & proprietor",
    icon: FileText,
  },
  {
    id: "images",
    label: "Logo & Images",
    description: "Upload, replace & crop",
    icon: ImageIcon,
  },
  {
    id: "social",
    label: "Social Media",
    description: "Contact phone & channels",
    icon: Share2,
  },
  {
    id: "preview",
    label: "Preview Homepage",
    description: "Desktop 1440×900 & Mobile",
    icon: Eye,
  },
  {
    id: "account",
    label: "Account Settings",
    description: "Owner security & ERP access",
    icon: Settings,
  },
];

type CropTarget = "logo" | "proprietor" | "background";

interface OwnerAdminPanelProps {
  initialConfig: HomepageConfig;
  initialUser: AuthUser | null;
}

export default function OwnerAdminPanel({
  initialConfig,
  initialUser,
}: OwnerAdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTabId>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [savedConfig, setSavedConfig] = useState<HomepageConfig>(initialConfig);
  const [draft, setDraft] = useState<HomepageConfig>(initialConfig);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(initialUser);

  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");

  // Cropper state
  const [cropperState, setCropperState] = useState<{
    isOpen: boolean;
    target: CropTarget;
    src: string;
  }>({
    isOpen: false,
    target: "proprietor",
    src: "",
  });

  // Password reset feedback
  const [resetLoading, setResetLoading] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetErr, setResetErr] = useState<string | null>(null);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const proprietorInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!currentUser) {
      const session = getClientSession();
      if (session?.user) {
        setCurrentUser(session.user);
      }
    }
  }, [currentUser]);

  const hasUnsavedChanges = JSON.stringify(draft) !== JSON.stringify(savedConfig);

  const handleSave = async (configToSave: HomepageConfig = draft) => {
    if (isSaving) return;
    setIsSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    try {
      const res = await fetch("/api/homepage", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: configToSave }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setSaveError(data?.error || "Unable to save homepage changes.");
        return;
      }

      if (data?.config) {
        setSavedConfig(data.config);
        setDraft(data.config);
      } else {
        setSavedConfig(configToSave);
      }

      setSaveMessage("Changes saved and published to the live homepage!");
      setTimeout(() => setSaveMessage(null), 5000);
    } catch (err: any) {
      setSaveError(err?.message || "Network error while saving changes.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileSelected = (target: CropTarget, file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSaveError("Please select a valid image file (PNG, JPG, or WebP).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : "";
      if (!src) return;
      setCropperState({
        isOpen: true,
        target,
        src,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleCropComplete = (croppedDataUrl: string) => {
    const target = cropperState.target;
    setDraft((prev) => {
      if (target === "logo") return { ...prev, logoUrl: croppedDataUrl };
      if (target === "proprietor") return { ...prev, proprietorPhotoUrl: croppedDataUrl };
      return { ...prev, backgroundImageUrl: croppedDataUrl };
    });
    setCropperState((prev) => ({ ...prev, isOpen: false, src: "" }));
  };

  const handleLogout = async () => {
    if (confirm("Are you sure you want to log out of the Admin Panel?")) {
      await signOutUser();
      window.location.href = "/login";
    }
  };

  const handleSendPasswordReset = async () => {
    if (!currentUser?.email) return;
    setResetLoading(true);
    setResetErr(null);
    setResetMsg(null);
    try {
      const res = await requestPasswordReset(currentUser.email);
      if (res.success) {
        setResetMsg(res.message);
      } else {
        setResetErr(res.message);
      }
    } finally {
      setResetLoading(false);
    }
  };

  const updateHighlight = (index: 0 | 1 | 2, value: string) => {
    setDraft((prev) => {
      const next = [...prev.highlights] as HomepageConfig["highlights"];
      next[index] = { ...next[index], label: value };
      return { ...prev, highlights: next };
    });
  };

  const configuredSocialCount = [
    draft.social.facebookUrl,
    draft.social.instagramUrl,
    draft.social.youtubeUrl,
  ].filter(Boolean).length;

  const cropModalProps = (() => {
    if (cropperState.target === "logo") {
      return {
        title: "Crop Business Logo",
        aspectRatio: 1.8,
        outputWidth: 540,
        outputHeight: 300,
        outputMime: "image/png" as const,
      };
    }
    if (cropperState.target === "background") {
      return {
        title: "Crop Architectural Background (16:9)",
        aspectRatio: 16 / 9,
        outputWidth: 1600,
        outputHeight: 900,
        outputMime: "image/jpeg" as const,
      };
    }
    return {
      title: "Crop Principal Proprietor Photograph",
      aspectRatio: 1,
      outputWidth: 640,
      outputHeight: 640,
      outputMime: "image/jpeg" as const,
    };
  })();

  const renderSidebarNav = (closeMobile?: boolean) => (
    <div className="flex flex-col h-full">
      {/* Brand Block */}
      <div className="p-5 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F3D37A] to-[#B68324] text-[#081224] font-black text-sm flex items-center justify-center shrink-0 shadow-md">
            SSS
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm text-white truncate tracking-wide">
              {draft.businessName}
            </div>
            <div className="text-[11px] text-[#E5C15C] font-medium truncate">
              Owner Website Panel
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Items */}
      <nav aria-label="Owner Admin Navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
        {ADMIN_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                if (closeMobile) setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-all ${
                isActive
                  ? "bg-gradient-to-r from-[#D4AF37]/20 to-[#D4AF37]/5 text-[#F6DF93] border border-[#D4AF37]/40 shadow-xs"
                  : "text-slate-300 hover:bg-white/5 hover:text-white border border-transparent"
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? "text-[#F3D37A]" : "text-slate-400"
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{item.label}</div>
                <div className="text-[10px] text-slate-400 truncate">{item.description}</div>
              </div>
            </button>
          );
        })}

        <div className="pt-3 mt-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <div>
              <div className="text-xs font-semibold">Logout</div>
              <div className="text-[10px] text-rose-300/70">End owner session</div>
            </div>
          </button>
        </div>
      </nav>

      {/* Bottom ERP Link */}
      <div className="p-4 border-t border-white/10 space-y-2.5 bg-[#060E1C]/60">
        <Link
          href="/"
          target="_blank"
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-[#F7F1E3] transition-colors"
        >
          <span>View Live Homepage</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#F3D37A]" />
        </Link>
        <Link
          href="/dashboard"
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 hover:bg-white/5 text-xs font-medium text-slate-300 transition-colors"
        >
          <span>Open ERP Dashboard</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-72 bg-[#081224] text-white flex-col shrink-0 sticky top-0 h-screen border-r border-slate-800 shadow-xl">
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile Top Bar */}
      <header className="lg:hidden bg-[#081224] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-30 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#F3D37A] to-[#B68324] text-[#081224] font-black text-xs flex items-center justify-center shrink-0">
            SSS
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold truncate">{draft.businessName}</div>
            <div className="text-[10px] text-[#E5C15C]">Owner Website Panel</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          aria-label="Open menu"
          className="w-9 h-9 rounded-lg bg-white/10 flex items-center justify-center"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#081224] text-white h-full z-10 flex flex-col shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
              className="absolute top-4 right-3 w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarNav(true)}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Action Bar */}
        <div className="bg-white border-b border-slate-200 px-4 sm:px-8 py-4 sticky top-0 lg:top-0 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900">
              {ADMIN_NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </h1>
            <p className="text-xs text-slate-500">
              Manage your public SHRI SAHU SONS homepage without editing any code.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {hasUnsavedChanges && (
              <span className="px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                Unsaved changes
              </span>
            )}
            {hasUnsavedChanges && (
              <button
                type="button"
                onClick={() => setDraft(savedConfig)}
                className="px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors"
              >
                Discard
              </button>
            )}
            <button
              type="button"
              disabled={isSaving || !hasUnsavedChanges}
              onClick={() => handleSave()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B172C] hover:bg-[#15294A] disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F3D37A]" />
                  <span>Publishing...</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 text-[#F3D37A]" />
                  <span>Save &amp; Publish</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Status Alerts */}
        <div className="px-4 sm:px-8 pt-4 space-y-3">
          {saveMessage && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{saveMessage}</span>
              </div>
              <Link
                href="/"
                target="_blank"
                className="inline-flex items-center gap-1 text-emerald-800 underline shrink-0"
              >
                <span>Open Homepage</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          )}

          {saveError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}
        </div>

        {/* Tab Bodies */}
        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full space-y-6">
          {/* =============================================================== */}
          {/* 1. DASHBOARD                                                    */}
          {/* =============================================================== */}
          {activeTab === "dashboard" && (
            <div className="space-y-6">
              {/* Overview Hero Banner */}
              <div className="rounded-2xl bg-gradient-to-r from-[#081224] via-[#0F1F3A] to-[#162B4D] text-white p-6 sm:p-8 border border-[#C9A23F]/30 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-5">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#F6DF93] text-[11px] font-bold uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Public Corporate Website Active</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold">
                    Welcome, {currentUser?.fullName || "Owner"}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 max-w-xl">
                    Every update you save here immediately updates the public{" "}
                    <strong className="text-white">{savedConfig.businessName}</strong> homepage.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab("preview")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-bold transition-colors"
                  >
                    <Eye className="w-4 h-4 text-[#F3D37A]" />
                    <span>Preview Site</span>
                  </button>
                  <Link
                    href="/"
                    target="_blank"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#B68324] text-[#081224] text-xs font-bold shadow-md hover:brightness-105 transition-all"
                  >
                    <span>Visit Live Site</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>

              {/* Status Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Proprietor Name
                  </div>
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {savedConfig.proprietorName || "Not entered yet"}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("content")}
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    {savedConfig.proprietorName ? "Edit name →" : "Enter proprietor name →"}
                  </button>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Profile Photo
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {savedConfig.proprietorPhotoUrl ? "Uploaded & Framed" : "Pending Upload"}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("images")}
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    Upload &amp; crop photo →
                  </button>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Contact Phone
                  </div>
                  <div className="text-sm font-bold text-slate-900 tabular-nums">
                    {savedConfig.contactPhone}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("social")}
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    Manage phone &amp; links →
                  </button>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1.5 shadow-2xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Social URLs Linked
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {configuredSocialCount} of 3 Configured
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("social")}
                    className="text-xs font-semibold text-amber-700 hover:underline"
                  >
                    Add social URLs →
                  </button>
                </div>
              </div>

              {/* Quick Management Shortcuts */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab("content")}
                  className="bg-white hover:border-[#C9A23F] rounded-2xl border border-slate-200 p-5 text-left transition-all shadow-2xs group"
                >
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center mb-3 group-hover:bg-amber-100">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="font-bold text-sm text-slate-900">Edit Homepage Text</div>
                  <p className="text-xs text-slate-500 mt-1">
                    Update business identity, Smart Mart proposition, USP, highlights, and proprietor details.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("images")}
                  className="bg-white hover:border-[#C9A23F] rounded-2xl border border-slate-200 p-5 text-left transition-all shadow-2xs group"
                >
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mb-3 group-hover:bg-blue-100">
                    <Crop className="w-5 h-5" />
                  </div>
                  <div className="font-bold text-sm text-slate-900">Manage Logo &amp; Photos</div>
                  <p className="text-xs text-slate-500 mt-1">
                    Upload and interactively crop the proprietor photograph, company logo, and backdrop image.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("social")}
                  className="bg-white hover:border-[#C9A23F] rounded-2xl border border-slate-200 p-5 text-left transition-all shadow-2xs group"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3 group-hover:bg-emerald-100">
                    <Share2 className="w-5 h-5" />
                  </div>
                  <div className="font-bold text-sm text-slate-900">Contact &amp; Social Media</div>
                  <p className="text-xs text-slate-500 mt-1">
                    Update your clickable phone number and link Facebook, Instagram, and YouTube profiles.
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* 2. HOMEPAGE CONTENT                                             */}
          {/* =============================================================== */}
          {activeTab === "content" && (
            <div className="space-y-6">
              {/* Header & Hero Identity */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-2xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Header &amp; Hero Identity
                    </h2>
                    <p className="text-xs text-slate-500">
                      Main corporate branding displayed at the top and left hero area.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        businessName: DEFAULT_HOMEPAGE_CONFIG.businessName,
                        tagline: DEFAULT_HOMEPAGE_CONFIG.tagline,
                        heroTitle: DEFAULT_HOMEPAGE_CONFIG.heroTitle,
                        proposition: DEFAULT_HOMEPAGE_CONFIG.proposition,
                        usp: DEFAULT_HOMEPAGE_CONFIG.usp,
                        highlights: DEFAULT_HOMEPAGE_CONFIG.highlights,
                      }))
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Text Defaults</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Header Business Name
                    </label>
                    <input
                      type="text"
                      value={draft.businessName}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, businessName: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F] font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Header Tagline
                    </label>
                    <input
                      type="text"
                      value={draft.tagline}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, tagline: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Hero Main Business Name
                    </label>
                    <input
                      type="text"
                      value={draft.heroTitle}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, heroTitle: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F] font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Main Proposition
                    </label>
                    <input
                      type="text"
                      value={draft.proposition}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, proposition: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Unique Selling Proposition (USP Banner)
                    </label>
                    <input
                      type="text"
                      value={draft.usp}
                      onChange={(e) => setDraft((prev) => ({ ...prev, usp: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                    />
                  </div>
                </div>
              </div>

              {/* Three Business Highlights */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xs">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Three Business Highlights
                  </h2>
                  <p className="text-xs text-slate-500">
                    Short labels displayed horizontally below the USP banner.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  {draft.highlights.map((item, idx) => (
                    <div key={item.id}>
                      <label className="block font-semibold text-slate-700 mb-1.5">
                        Highlight {idx + 1}
                      </label>
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) =>
                          updateHighlight(idx as 0 | 1 | 2, e.target.value)
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Principal Proprietor Profile Text */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xs">
                <div className="border-b border-slate-100 pb-3 flex items-center gap-2.5">
                  <UserCheck className="w-4 h-4 text-[#B68324]" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Principal Proprietor Card Details
                    </h2>
                    <p className="text-xs text-slate-500">
                      Enter the proprietor name and credentials displayed on the right-hand profile card.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Proprietor Name
                    </label>
                    <input
                      type="text"
                      value={draft.proprietorName}
                      placeholder="Enter proprietor full name"
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, proprietorName: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      Leave blank if you do not want a name shown yet.
                    </p>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Credentials Heading
                    </label>
                    <input
                      type="text"
                      value={draft.proprietorCredentialsHeading}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          proprietorCredentialsHeading: e.target.value,
                        }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Credentials
                    </label>
                    <input
                      type="text"
                      value={draft.proprietorCredentials}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          proprietorCredentials: e.target.value,
                        }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* 3. LOGO & IMAGES                                                */}
          {/* =============================================================== */}
          {activeTab === "images" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Hidden file inputs */}
              <input
                ref={proprietorInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleFileSelected("proprietor", e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleFileSelected("logo", e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <input
                ref={bgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  handleFileSelected("background", e.target.files?.[0]);
                  e.target.value = "";
                }}
              />

              {/* Principal Proprietor Photo Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-4 shadow-2xs">
                <div className="space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Principal Proprietor Photograph
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Upload a portrait photo and crop it cleanly to fit the profile card.
                    </p>
                  </div>

                  <div className="aspect-square rounded-xl overflow-hidden bg-[#F5EEDB] border border-[#C6952D]/40 flex items-center justify-center">
                    {draft.proprietorPhotoUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={draft.proprietorPhotoUrl}
                        alt="Proprietor preview"
                        className="w-full h-full object-contain bg-[#FAF5E9]"
                      />
                    ) : (
                      <div className="text-center p-4 text-slate-500 text-xs">
                        No proprietor photo uploaded yet.
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => proprietorInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B172C] hover:bg-[#16294B] text-white text-xs font-bold transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#F3D37A]" />
                    <span>{draft.proprietorPhotoUrl ? "Replace Photo" : "Upload Photo"}</span>
                  </button>

                  {draft.proprietorPhotoUrl !== DEFAULT_PROPRIETOR_PHOTO_URL && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          proprietorPhotoUrl: DEFAULT_PROPRIETOR_PHOTO_URL,
                        }))
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Default</span>
                    </button>
                  )}

                  {draft.proprietorPhotoUrl && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setCropperState({
                            isOpen: true,
                            target: "proprietor",
                            src: draft.proprietorPhotoUrl,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <Crop className="w-3.5 h-3.5" />
                        <span>Crop</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, proprietorPhotoUrl: "" }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                        title="Remove photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Business Logo Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-4 shadow-2xs">
                <div className="space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">Business Logo</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Replace the default architectural gold emblem with a custom logo image.
                    </p>
                  </div>

                  <div className="aspect-[4/3.65] rounded-xl overflow-hidden bg-[#081224] border border-slate-800 flex items-center justify-center p-4">
                    {draft.logoUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={draft.logoUrl}
                        alt="Business logo preview"
                        className="max-h-28 w-auto object-contain"
                      />
                    ) : (
                      <div className="text-center space-y-2">
                        <div className="text-[#E5B84B] text-xs font-bold uppercase tracking-widest">
                          Default Gold Emblem Active
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Uses the approved gold architectural roofline emblem.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B172C] hover:bg-[#16294B] text-white text-xs font-bold transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#F3D37A]" />
                    <span>{draft.logoUrl ? "Replace Logo" : "Upload Logo"}</span>
                  </button>

                  {draft.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, logoUrl: "" }))}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Default</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Background Architectural Image Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between space-y-4 shadow-2xs">
                <div className="space-y-3">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Hero Background Image
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Widescreen 16:9 twilight architectural visual behind the hero content.
                    </p>
                  </div>

                  <div className="aspect-[4/3.65] rounded-xl overflow-hidden bg-[#081224] border border-slate-800 relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={draft.backgroundImageUrl || DEFAULT_HERO_BACKGROUND_URL}
                      alt="Hero background preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => bgInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B172C] hover:bg-[#16294B] text-white text-xs font-bold transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#F3D37A]" />
                    <span>Replace Backdrop</span>
                  </button>

                  {draft.backgroundImageUrl !== DEFAULT_HERO_BACKGROUND_URL && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          backgroundImageUrl: DEFAULT_HERO_BACKGROUND_URL,
                        }))
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Default</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* 4. SOCIAL MEDIA & CONTACT                                       */}
          {/* =============================================================== */}
          {activeTab === "social" && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-2xs">
                <div className="border-b border-slate-100 pb-3 flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#B68324]" />
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Direct Contact &amp; WhatsApp Numbers
                    </h2>
                    <p className="text-xs text-slate-500">
                      Displayed in the bottom footer strip as clickable WhatsApp and call buttons.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Call Phone Number
                    </label>
                    <input
                      type="tel"
                      value={draft.contactPhone}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, contactPhone: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F] font-bold tracking-wider"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={draft.whatsappPhone}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, whatsappPhone: e.target.value }))
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F] font-bold tracking-wider"
                    />
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-2xs">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Social Media Channels
                  </h2>
                  <p className="text-xs text-slate-500">
                    Social names become clickable links on the homepage once a valid profile URL is entered. Leave URL blank to display the name without a link.
                  </p>
                </div>

                <div className="space-y-5 text-xs">
                  {/* Facebook */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">
                        Facebook Display Name
                      </label>
                      <input
                        type="text"
                        value={draft.social.facebookLabel}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            social: { ...prev.social, facebookLabel: e.target.value },
                          }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">
                        Facebook Page URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={draft.social.facebookUrl}
                        placeholder="https://facebook.com/your-page"
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            social: { ...prev.social, facebookUrl: e.target.value },
                          }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                      />
                    </div>
                  </div>

                  {/* Instagram */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">
                        Instagram Display Name
                      </label>
                      <input
                        type="text"
                        value={draft.social.instagramLabel}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            social: { ...prev.social, instagramLabel: e.target.value },
                          }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">
                        Instagram Profile URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={draft.social.instagramUrl}
                        placeholder="https://instagram.com/your-handle"
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            social: { ...prev.social, instagramUrl: e.target.value },
                          }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                      />
                    </div>
                  </div>

                  {/* YouTube */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">
                        YouTube Display Name
                      </label>
                      <input
                        type="text"
                        value={draft.social.youtubeLabel}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            social: { ...prev.social, youtubeLabel: e.target.value },
                          }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1.5">
                        YouTube Channel URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={draft.social.youtubeUrl}
                        placeholder="https://youtube.com/@your-channel"
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            social: { ...prev.social, youtubeUrl: e.target.value },
                          }))
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-hidden focus:ring-2 focus:ring-[#C9A23F]"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* 5. PREVIEW HOMEPAGE                                             */}
          {/* =============================================================== */}
          {activeTab === "preview" && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewMode("desktop")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      previewMode === "desktop"
                        ? "bg-[#081224] text-[#F3D37A]"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Desktop (1440 × 900)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode("mobile")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      previewMode === "mobile"
                        ? "bg-[#081224] text-[#F3D37A]"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Mobile (390px)</span>
                  </button>
                </div>

                <Link
                  href="/"
                  target="_blank"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#081224] hover:underline"
                >
                  <span>Open Live Homepage in New Tab</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>

              {previewMode === "desktop" ? (
                <div className="rounded-2xl border border-slate-300 bg-slate-900 p-3 overflow-x-auto shadow-xl">
                  <div
                    className="mx-auto overflow-hidden rounded-xl border border-slate-700"
                    style={{ width: "960px", height: "600px" }}
                  >
                    <div
                      style={{
                        width: "1440px",
                        height: "900px",
                        transform: "scale(0.666667)",
                        transformOrigin: "top left",
                      }}
                    >
                      <CorporateHomepage config={draft} isPreview />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex justify-center">
                  <div className="w-[390px] max-w-full rounded-[28px] border-4 border-slate-800 overflow-hidden shadow-2xl bg-[#081224]">
                    <CorporateHomepage config={draft} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* 6. ACCOUNT SETTINGS                                             */}
          {/* =============================================================== */}
          {activeTab === "account" && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-2xs">
                <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center border border-amber-200">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-slate-900">
                      Signed-In Owner / Admin Account
                    </h2>
                    <p className="text-xs text-slate-500">
                      Protected by Supabase Authentication and Role-Based Access Control.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] uppercase font-bold text-slate-400">
                      Account Name
                    </div>
                    <div className="font-bold text-slate-900 mt-1">
                      {currentUser?.fullName || "Owner Account"}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] uppercase font-bold text-slate-400">
                      Email Address
                    </div>
                    <div className="font-mono font-semibold text-slate-900 mt-1 truncate">
                      {currentUser?.email || "Authenticated Session"}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] uppercase font-bold text-slate-400">
                      Role
                    </div>
                    <div className="font-bold text-amber-700 uppercase mt-1">
                      {currentUser?.role || "owner"}
                    </div>
                  </div>
                </div>

                {resetMsg && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                    {resetMsg}
                  </div>
                )}
                {resetErr && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                    {resetErr}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  {currentUser?.email && (
                    <button
                      type="button"
                      disabled={resetLoading}
                      onClick={handleSendPasswordReset}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                      <span>
                        {resetLoading ? "Sending Reset Link..." : "Send Password Reset Email"}
                      </span>
                    </button>
                  )}

                  <Link
                    href="/settings?section=users"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-800 transition-colors"
                  >
                    <span>Manage Staff &amp; Users in ERP</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Image Cropper Modal */}
      <ImageCropperModal
        isOpen={cropperState.isOpen}
        imageSrc={cropperState.src}
        title={cropModalProps.title}
        aspectRatio={cropModalProps.aspectRatio}
        outputWidth={cropModalProps.outputWidth}
        outputHeight={cropModalProps.outputHeight}
        outputMime={cropModalProps.outputMime}
        onCancel={() => setCropperState((prev) => ({ ...prev, isOpen: false, src: "" }))}
        onCropComplete={handleCropComplete}
      />
    </div>
  );
}
