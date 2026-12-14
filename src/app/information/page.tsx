"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Save,
  Settings,
  Sparkles,
  Tag,
} from "lucide-react";
import {
  getBusinessProfile,
  getStoredUserRole,
  fetchAndSyncBusinessProfile,
  saveAndSyncBusinessProfile,
} from "@/lib/storage";
import { getClientSession } from "@/lib/auth";
import { AuthUser, UserRole } from "@/lib/types";

export default function CompanyInformationPage() {
  const [name, setName] = useState("THE PRAMOD MAHARAJ ENTERPRISES");
  const [shortName, setShortName] = useState("TPM");
  const [tagline, setTagline] = useState("Building Materials, Cement, Steel & Electricals ERP");
  const [gstin, setGstin] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [updatedAt, setUpdatedAt] = useState<string | undefined>(undefined);

  const [role, setRole] = useState<UserRole>("owner");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadProfile = () => {
    const profile = getBusinessProfile();
    setName(profile.name);
    setShortName(profile.shortName || "TPM");
    setTagline(profile.tagline || "");
    setGstin(profile.gstin);
    setPhone(profile.phone);
    setEmail(profile.email);
    setAddress(profile.address);
    setUpdatedAt(profile.updatedAt);
  };

  useEffect(() => {
    loadProfile();
    fetchAndSyncBusinessProfile();
    setRole(getStoredUserRole());
    const session = getClientSession();
    if (session?.user) {
      setCurrentUser(session.user);
      if (session.user.role) setRole(session.user.role);
    }

    const handleSync = () => loadProfile();
    window.addEventListener("tpm_data_updated", handleSync);
    return () => window.removeEventListener("tpm_data_updated", handleSync);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isSaving) return;
    setIsSaving(true);
    setErrorMessage(null);
    setStatusMessage(null);

    const actor = currentUser?.fullName
      ? `${currentUser.fullName} (${role.toUpperCase()})`
      : role === "owner"
      ? "Owner"
      : role.toUpperCase();

    try {
      const result = await saveAndSyncBusinessProfile(
        {
          name: name.trim(),
          shortName: shortName.trim() || "SSS",
          tagline: tagline.trim(),
          gstin: gstin.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
        },
        actor
      );

      if (!result.success) {
        setErrorMessage(result.error || "Failed to save company information to Supabase.");
        return;
      }

      setName(result.profile.name);
      setShortName(result.profile.shortName || "SSS");
      setTagline(result.profile.tagline || "");
      setUpdatedAt(result.profile.updatedAt);
      setSaved(true);
      setStatusMessage("Company title and business information saved & synced across all devices!");
      setTimeout(() => {
        setSaved(false);
        setStatusMessage(null);
      }, 4500);
    } finally {
      setIsSaving(false);
    }
  };

  const previewTitle = name.trim() || "THE PRAMOD MAHARAJ ENTERPRISES";
  const previewShort = (shortName.trim() || "TPM").toUpperCase().slice(0, 5);
  const previewTagline = tagline.trim() || "Building Materials, Cement, Steel & Electricals ERP";

  return (
    <div className="w-full mx-auto space-y-5">
      {/* Page Title Bar */}
      <div className="pb-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Building2 className="w-6 h-6 text-blue-600 shrink-0" />
            <span>Company Information</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manually edit your business title, logo short code, tagline, GSTIN &amp; contact details shown across the ERP
          </p>
        </div>

        <Link
          href="/settings"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs self-start sm:self-auto"
        >
          <Settings className="w-3.5 h-3.5 text-slate-500" />
          <span>Settings &amp; Audit</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Editable Company Information Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-slate-900 text-sm sm:text-base">
                Business Identity &amp; Letterhead Details
              </h2>
              <p className="text-xs text-slate-500">
                Changes apply immediately to the Sidebar, Header bar, Bills, Statements &amp; Reports
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold shrink-0">
              Live Sync
            </span>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {statusMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-semibold">{statusMessage}</span>
              </div>
            )}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-semibold">{errorMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 text-xs">
              <div className="sm:col-span-9">
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Company Title / Business Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. THE PRAMOD MAHARAJ ENTERPRISES"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Displayed in the top header, sidebar, browser tab, and invoice letterheads.
                </p>
              </div>

              <div className="sm:col-span-3">
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Logo Code
                </label>
                <input
                  type="text"
                  maxLength={5}
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value.toUpperCase())}
                  placeholder="TPM"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white font-mono font-bold uppercase text-center text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                <p className="text-[11px] text-slate-400 mt-1 text-center">Max 5 chars</p>
              </div>

              <div className="sm:col-span-12">
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Subtitle / Business Tagline
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="e.g. Building Materials, Cement, Steel & Electricals ERP"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block font-semibold text-slate-700 mb-1.5">
                  GSTIN Number
                </label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="21AAAAA1234A1Z5"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white font-mono uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Contact Phone
                </label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 94370 12345"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Official Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="info@company.in"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="sm:col-span-6">
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Shop &amp; Godown Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Market Complex, Main Road, City"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                {updatedAt
                  ? `Last updated: ${new Date(updatedAt).toLocaleString("en-IN")}`
                  : "Stored locally & applied immediately"}
              </span>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={loadProfile}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg text-xs font-bold shadow-sm transition-colors"
                >
                  {isSaving ? (
                    <span>Saving...</span>
                  ) : saved ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-300" />
                      <span>Saved Changes</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Save Information</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* Right: Live Preview Panel */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
              <div>
                <h3 className="text-xs font-bold text-slate-900">Live Display Preview</h3>
                <p className="text-[11px] text-slate-500">
                  Preview before clicking Save Information
                </p>
              </div>
            </div>

            <div className="p-4 space-y-4 text-xs">
              {/* 1. Sidebar Brand Preview */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Sidebar Brand Card
                </div>
                <div className="rounded-xl bg-[#14243A] text-white p-3.5 flex items-center gap-3 shadow-xs">
                  <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center font-black text-white text-sm tracking-wider shrink-0">
                    {previewShort}
                  </div>
                  <div className="min-w-0 leading-tight">
                    <div className="font-bold text-sm text-white uppercase truncate">
                      {previewTitle}
                    </div>
                    <div className="text-[11px] font-medium text-blue-300 truncate mt-0.5">
                      {previewTagline}
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Top Header Preview */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Top Page Header
                </div>
                <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <div className="text-sm font-bold text-[#14243A] tracking-tight uppercase truncate">
                    {previewTitle}
                  </div>
                  <div className="text-[11px] text-slate-500 font-medium truncate mt-0.5">
                    {previewTagline}
                  </div>
                </div>
              </div>

              {/* 3. Print / PDF Letterhead Preview */}
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Invoice &amp; Statement Letterhead
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-300">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#14243A] text-white font-black text-xs flex items-center justify-center shrink-0">
                        {previewShort}
                      </div>
                      <div className="min-w-0">
                        <div className="font-black text-xs text-slate-950 uppercase truncate">
                          {previewTitle}
                        </div>
                        <div className="text-[10px] text-blue-800 font-semibold truncate">
                          {previewTagline}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="font-mono font-semibold text-slate-800">
                        GSTIN: {gstin.trim().toUpperCase() || "—"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                      <span>{phone.trim() || "—"}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{email.trim() || "—"}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="truncate">{address.trim() || "—"}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
