"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Contact2,
  CreditCard,
  IdCard,
  Landmark,
  Phone,
  Search,
  UserPlus,
} from "lucide-react";
import {
  createInfluencer,
  generateNextInfluencerSssId,
  getInfluencers,
  reconcileInfluencerRecommendations,
} from "@/lib/storage";
import { getClientSession } from "@/lib/auth";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Influencer, InfluencerSegment } from "@/lib/types";
import RegisterInfluencerModal, {
  INFLUENCER_SEGMENT_OPTIONS,
  RegisterInfluencerPayload,
} from "@/components/influencers/RegisterInfluencerModal";

function maskAadhaarDisplay(num: string): string {
  const digits = (num || "").replace(/\D/g, "");
  if (digits.length === 12) {
    return `XXXX XXXX ${digits.slice(8)}`;
  }
  return digits || "—";
}

export default function InfluencersPage() {
  const [influencers, setInfluencers] = useState<Influencer[]>([]);
  const [search, setSearch] = useState("");
  const [segmentFilter, setSegmentFilter] = useState<"all" | InfluencerSegment>("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [createdBanner, setCreatedBanner] = useState<Influencer | null>(null);

  const loadData = () => {
    setInfluencers(reconcileInfluencerRecommendations());
  };

  useEffect(() => {
    loadData();
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("register") === "1") {
        setIsModalOpen(true);
      }
    }
    window.addEventListener("tpm_data_updated", loadData);
    window.addEventListener("storage", loadData);
    return () => {
      window.removeEventListener("tpm_data_updated", loadData);
      window.removeEventListener("storage", loadData);
    };
  }, []);

  const nextSssId = useMemo(
    () => generateNextInfluencerSssId(influencers),
    [influencers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return influencers.filter((inf) => {
      if (segmentFilter !== "all" && inf.segment !== segmentFilter) return false;
      if (!q) return true;
      return (
        inf.name.toLowerCase().includes(q) ||
        inf.sss_id.toLowerCase().includes(q) ||
        inf.phone_1.toLowerCase().includes(q) ||
        (inf.phone_2 || "").toLowerCase().includes(q) ||
        inf.address.toLowerCase().includes(q) ||
        inf.segment.toLowerCase().includes(q)
      );
    });
  }, [influencers, search, segmentFilter]);

  const handleRegisterInfluencer = (payload: RegisterInfluencerPayload) => {
    const session = getClientSession();
    const actor = session?.user?.fullName || session?.user?.username || "System User";
    const created = createInfluencer(
      {
        name: payload.name,
        registration_date: payload.registration_date,
        address: payload.address,
        phone_1: payload.phone_1,
        phone_2: payload.phone_2,
        segment: payload.segment,
        aadhaar: payload.aadhaar,
        pan: payload.pan,
        bank: payload.bank,
      },
      actor
    );
    setCreatedBanner(created);
    setIsModalOpen(false);
    loadData();
    return created;
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#14263D] text-white flex items-center justify-center shadow-sm shrink-0">
            <Contact2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Influencer Directory &amp; KYC
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              {influencers.length} registered influencer{influencers.length === 1 ? "" : "s"} ·
              Organization: <span className="font-mono font-semibold text-slate-700">shrisahusons</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          data-testid="open-register-influencer-btn"
          className="h-10 inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-colors self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Register New Influencer</span>
        </button>
      </div>

      {/* Registration Confirmation Banner */}
      {createdBanner && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-950">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <strong>{createdBanner.name}</strong> registered as{" "}
              <span className="px-2 py-0.5 rounded bg-emerald-100 font-mono font-bold text-emerald-900">
                {createdBanner.sss_id}
              </span>{" "}
              ({createdBanner.segment}) · Next ID ready:{" "}
              <span className="font-mono font-semibold">{nextSssId}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCreatedBanner(null)}
            className="text-xs font-semibold text-emerald-800 underline self-start sm:self-auto"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Segment Filters & Search */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSegmentFilter("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              segmentFilter === "all"
                ? "bg-[#14263D] text-white"
                : "bg-slate-100 text-slate-600 hover:text-slate-900"
            }`}
          >
            All ({influencers.length})
          </button>
          {INFLUENCER_SEGMENT_OPTIONS.map((seg) => (
            <button
              key={seg.value}
              type="button"
              onClick={() => setSegmentFilter(seg.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                segmentFilter === seg.value
                  ? "bg-blue-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:text-slate-900"
              }`}
            >
              {seg.value}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, INF ID, phone..."
            className="w-full h-9 pl-8 pr-3 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>
      </div>

      {/* Influencers Table / Empty State */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-3">
            <Contact2 className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-700">
              {influencers.length === 0
                ? "No influencers registered yet"
                : "No matching influencers found"}
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Register contractors, masons, electricians, plumbers, painters, and carpenters with KYC &amp; bank details.
            </p>
            {influencers.length === 0 && (
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>Register First Influencer ({nextSssId})</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-xs border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-bold uppercase">
                <tr>
                  <th className="py-3 px-4">SSS-ID</th>
                  <th className="py-3 px-4">Influencer &amp; Address</th>
                  <th className="py-3 px-4">Segment</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">KYC (Aadhaar / PAN)</th>
                  <th className="py-3 px-4">Bank A/C</th>
                  <th className="py-3 px-4 text-right">Recommended Sales</th>
                  <th className="py-3 px-4">Reg. Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filtered.map((inf) => (
                  <tr key={inf.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 align-top font-mono font-bold text-blue-700 whitespace-nowrap">
                      {inf.sss_id}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-bold text-slate-900">{inf.name}</div>
                      <div className="text-[11px] text-slate-500 max-w-xs break-words">
                        {inf.address}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-bold">
                        {inf.segment}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <div className="flex items-center gap-1 font-semibold text-slate-800">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{inf.phone_1}</span>
                      </div>
                      {inf.phone_2 && (
                        <div className="text-[11px] text-slate-500 pl-4">{inf.phone_2}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top space-y-0.5">
                      <div className="flex items-center gap-1 text-[11px] font-mono">
                        <IdCard className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{maskAadhaarDisplay(inf.aadhaar?.number)}</span>
                      </div>
                      {inf.pan?.number && (
                        <div className="flex items-center gap-1 text-[11px] font-mono text-slate-600">
                          <CreditCard className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{inf.pan.number}</span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top">
                      {inf.bank?.bank_name || inf.bank?.account_type_number ? (
                        <div className="space-y-0.5 text-[11px]">
                          <div className="flex items-center gap-1 font-semibold text-slate-800">
                            <Landmark className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{inf.bank.bank_name || "Bank A/C"}</span>
                          </div>
                          {inf.bank.account_type_number && (
                            <div className="font-mono text-slate-600 pl-4">
                              {inf.bank.account_type_number}
                            </div>
                          )}
                          {inf.bank.ifsc_code && (
                            <div className="font-mono text-slate-400 pl-4">
                              IFSC: {inf.bank.ifsc_code}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                      <div className="font-mono font-bold text-emerald-700">
                        {formatCurrency(inf.total_recommended_amount || 0)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {inf.total_recommended_bills || 0} bill{(inf.total_recommended_bills || 0) === 1 ? "" : "s"}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top font-mono text-slate-600 whitespace-nowrap">
                      {formatDate(inf.registration_date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Register New Influencer Modal */}
      <RegisterInfluencerModal
        isOpen={isModalOpen}
        nextSssId={nextSssId}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleRegisterInfluencer}
      />
    </div>
  );
}
