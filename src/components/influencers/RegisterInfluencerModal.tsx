"use client";

import React, { useEffect, useState } from "react";
import {
  Calendar,
  ChevronDown,
  Contact2,
  CreditCard,
  IdCard,
  Landmark,
  X,
} from "lucide-react";
import { getTodayYMD } from "@/lib/dateUtils";
import { Influencer, InfluencerSegment } from "@/lib/types";

export const INFLUENCER_SEGMENT_OPTIONS: {
  num: number;
  value: InfluencerSegment;
  label: string;
}[] = [
  { num: 1, value: "Cement & Rod", label: "1. Cement & Rod" },
  { num: 2, value: "Electrical & Plumbing", label: "2. Electrical & Plumbing" },
  { num: 3, value: "Painter", label: "3. Painter" },
  { num: 4, value: "Hardware & Carpenter", label: "4. Hardware & Carpenter" },
  { num: 5, value: "Mix & Miscellaneous", label: "5. Mix & Miscellaneous" },
];

export interface RegisterInfluencerPayload {
  organization: "shrisahusons";
  sss_id: string;
  name: string;
  registration_date: string;
  address: string;
  phone_1: string;
  phone_2?: string;
  segment: InfluencerSegment;
  aadhaar: {
    number: string;
    dob: string;
    guardian_name: string;
    address_home: string;
  };
  pan: {
    number: string;
    dob: string;
    father_name: string;
  };
  bank: {
    account_type_number: string;
    bank_name: string;
    branch_address: string;
    ifsc_code: string;
  };
}

interface RegisterInfluencerModalProps {
  isOpen: boolean;
  nextSssId?: string;
  onClose: () => void;
  onSubmit: (payload: RegisterInfluencerPayload) => Influencer | void | Promise<Influencer | void>;
}

interface FieldErrors {
  name?: string;
  registrationDate?: string;
  address?: string;
  phone1?: string;
  phone2?: string;
  segment?: string;
  aadhaarNumber?: string;
  panNumber?: string;
  ifscCode?: string;
}

function formatAadhaarGrouped(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 12);
  const groups = digits.match(/.{1,4}/g);
  return groups ? groups.join(" ") : "";
}

function formatPhoneInput(raw: string): string {
  return raw.replace(/[^\d+\-\s()]/g, "").slice(0, 16);
}

function isValidIndianPhone(val: string): boolean {
  const digits = val.replace(/\D/g, "");
  return digits.length === 10 || (digits.length === 12 && digits.startsWith("91"));
}

export default function RegisterInfluencerModal({
  isOpen,
  nextSssId = "INF0001",
  onClose,
  onSubmit,
}: RegisterInfluencerModalProps) {
  const [name, setName] = useState("");
  const [registrationDate, setRegistrationDate] = useState(getTodayYMD());
  const [address, setAddress] = useState("");
  const [phone1, setPhone1] = useState("");
  const [phone2, setPhone2] = useState("");
  const [segment, setSegment] = useState<InfluencerSegment | "">("");

  // Aadhaar details
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [aadhaarDob, setAadhaarDob] = useState("");
  const [aadhaarGuardian, setAadhaarGuardian] = useState("");
  const [aadhaarAddressHome, setAadhaarAddressHome] = useState("");

  // PAN details
  const [panNumber, setPanNumber] = useState("");
  const [panDob, setPanDob] = useState("");
  const [panFatherName, setPanFatherName] = useState("");

  // Bank details
  const [bankAcTypeNumber, setBankAcTypeNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankBranchAddress, setBankBranchAddress] = useState("");
  const [ifscCode, setIfscCode] = useState("");

  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRegistrationDate(getTodayYMD());
    setErrors({});

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const clearError = (key: keyof FieldErrors) => {
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const resetFields = () => {
    setName("");
    setRegistrationDate(getTodayYMD());
    setAddress("");
    setPhone1("");
    setPhone2("");
    setSegment("");
    setAadhaarNumber("");
    setAadhaarDob("");
    setAadhaarGuardian("");
    setAadhaarAddressHome("");
    setPanNumber("");
    setPanDob("");
    setPanFatherName("");
    setBankAcTypeNumber("");
    setBankName("");
    setBankBranchAddress("");
    setIfscCode("");
    setErrors({});
  };

  const validate = (): boolean => {
    const next: FieldErrors = {};

    if (!name.trim()) {
      next.name = "Influencer Name is required.";
    }
    if (!registrationDate.trim()) {
      next.registrationDate = "Registration Date is required.";
    }
    if (!address.trim()) {
      next.address = "Influencer Address is required.";
    }
    if (!phone1.trim()) {
      next.phone1 = "Primary phone number is required.";
    } else if (!isValidIndianPhone(phone1)) {
      next.phone1 = "Enter a valid 10-digit phone number.";
    }
    if (phone2.trim() && !isValidIndianPhone(phone2)) {
      next.phone2 = "Enter a valid 10-digit phone number.";
    }
    if (!segment) {
      next.segment = "Please select an Influencer Segment.";
    }

    const aadhaarDigits = aadhaarNumber.replace(/\D/g, "");
    if (aadhaarDigits.length > 0 && aadhaarDigits.length !== 12) {
      next.aadhaarNumber = "Aadhaar Number must be exactly 12 digits.";
    }

    const cleanPan = panNumber.trim().toUpperCase();
    if (cleanPan.length > 0 && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      next.panNumber = "Enter a valid 10-character PAN (e.g. ABCDE1234F).";
    }

    const cleanIfsc = ifscCode.trim().toUpperCase();
    if (cleanIfsc.length > 0 && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      next.ifscCode = "Enter a valid 11-character IFSC (e.g. SBIN0001234).";
    }

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || !segment) return;

    setSubmitting(true);
    try {
      const payload: RegisterInfluencerPayload = {
        organization: "shrisahusons",
        sss_id: nextSssId,
        name: name.trim(),
        registration_date: registrationDate,
        address: address.trim(),
        phone_1: phone1.trim(),
        phone_2: phone2.trim() || undefined,
        segment,
        aadhaar: {
          number: aadhaarNumber.replace(/\D/g, ""),
          dob: aadhaarDob,
          guardian_name: aadhaarGuardian.trim(),
          address_home: aadhaarAddressHome.trim(),
        },
        pan: {
          number: panNumber.trim().toUpperCase(),
          dob: panDob,
          father_name: panFatherName.trim(),
        },
        bank: {
          account_type_number: bankAcTypeNumber.trim(),
          bank_name: bankName.trim(),
          branch_address: bankBranchAddress.trim(),
          ifsc_code: ifscCode.trim().toUpperCase(),
        },
      };

      await onSubmit(payload);
      resetFields();
    } finally {
      setSubmitting(false);
    }
  };

  const inputBase =
    "w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors";
  const inputError =
    "border-rose-400 focus:ring-rose-500/20 focus:border-rose-500";
  const labelBase = "block text-xs font-semibold text-slate-800 mb-1.5";

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-influencer-modal-title"
    >
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200 bg-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center shrink-0">
              <Contact2 className="w-4 h-4" />
            </div>
            <h2
              id="register-influencer-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate"
            >
              Register New Influencer
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Register New Influencer modal"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Two-Column Form Body */}
        <form onSubmit={handleSubmit} noValidate className="flex flex-col flex-1 min-h-0">
          <div className="overflow-y-auto px-5 sm:px-6 py-5 space-y-6 flex-1 min-h-0">
            {/* 1. Top Row: Influencer Name | Registration Date */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-start">
              <div>
                <label htmlFor="inf-name" className={labelBase}>
                  Influencer Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="inf-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearError("name");
                  }}
                  placeholder="Enter influencer's full name"
                  aria-invalid={Boolean(errors.name)}
                  className={`${inputBase} ${errors.name ? inputError : ""}`}
                />
                {errors.name && (
                  <p className="text-[11px] font-medium text-rose-600 mt-1">{errors.name}</p>
                )}
              </div>

              <div>
                <label htmlFor="inf-reg-date" className={labelBase}>
                  Registration Date <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="inf-reg-date"
                    type="date"
                    required
                    value={registrationDate}
                    onChange={(e) => {
                      setRegistrationDate(e.target.value);
                      clearError("registrationDate");
                    }}
                    aria-invalid={Boolean(errors.registrationDate)}
                    className={`${inputBase} pr-9 ${errors.registrationDate ? inputError : ""}`}
                  />
                  <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
                {errors.registrationDate && (
                  <p className="text-[11px] font-medium text-rose-600 mt-1">
                    {errors.registrationDate}
                  </p>
                )}
              </div>
            </div>

            {/* 2 & 3. Second + Segment/Contact Rows (Clean 2-Column Alignment) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-start">
              {/* Left Column: Address + Stacked Phone Numbers */}
              <div className="space-y-4">
                <div>
                  <label htmlFor="inf-address" className={labelBase}>
                    Influencer Address <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    id="inf-address"
                    rows={3}
                    required
                    value={address}
                    onChange={(e) => {
                      setAddress(e.target.value);
                      clearError("address");
                    }}
                    placeholder="Home/Work Address"
                    aria-invalid={Boolean(errors.address)}
                    className={`w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors resize-y min-h-[84px] ${
                      errors.address ? inputError : ""
                    }`}
                  />
                  {errors.address && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">
                      {errors.address}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="inf-phone-1" className={labelBase}>
                    Influencer Number 1 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="inf-phone-1"
                    type="tel"
                    required
                    value={phone1}
                    onChange={(e) => {
                      setPhone1(formatPhoneInput(e.target.value));
                      clearError("phone1");
                    }}
                    placeholder="Primary phone number"
                    aria-invalid={Boolean(errors.phone1)}
                    className={`${inputBase} ${errors.phone1 ? inputError : ""}`}
                  />
                  {errors.phone1 && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">{errors.phone1}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="inf-phone-2" className={labelBase}>
                    Influencer Number 2
                  </label>
                  <input
                    id="inf-phone-2"
                    type="tel"
                    value={phone2}
                    onChange={(e) => {
                      setPhone2(formatPhoneInput(e.target.value));
                      clearError("phone2");
                    }}
                    placeholder="Secondary phone number"
                    aria-invalid={Boolean(errors.phone2)}
                    className={`${inputBase} ${errors.phone2 ? inputError : ""}`}
                  />
                  {errors.phone2 && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">{errors.phone2}</p>
                  )}
                </div>
              </div>

              {/* Right Column: Auto-generated SSS-ID + Segment Select */}
              <div className="space-y-4">
                <div>
                  <label htmlFor="inf-sss-id" className={labelBase}>
                    Influencer SSS-ID
                  </label>
                  <input
                    id="inf-sss-id"
                    type="text"
                    readOnly
                    value={nextSssId}
                    className="w-full h-10 px-3.5 rounded-lg border border-slate-200 bg-slate-50 text-sm font-mono font-semibold text-slate-700 focus:outline-none cursor-default"
                  />
                </div>

                <div>
                  <label htmlFor="inf-segment" className={labelBase}>
                    Influencer Segment <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      id="inf-segment"
                      required
                      value={segment}
                      onChange={(e) => {
                        setSegment(e.target.value as InfluencerSegment | "");
                        clearError("segment");
                      }}
                      aria-invalid={Boolean(errors.segment)}
                      className={`${inputBase} appearance-none pr-9 ${
                        !segment ? "text-slate-400" : "text-slate-900 font-medium"
                      } ${errors.segment ? inputError : ""}`}
                    >
                      <option value="">Select a Segment</option>
                      {INFLUENCER_SEGMENT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value} className="text-slate-900">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  {errors.segment && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">{errors.segment}</p>
                  )}
                </div>
              </div>
            </div>

            {/* 4. KYC Section: Aadhaar Number Details (Left) | PAN Number Details (Right) */}
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6 items-start">
              {/* Left: Aadhaar Number Details */}
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <IdCard className="w-4 h-4 text-slate-600 shrink-0" />
                  <h3>Aadhaar Number Details</h3>
                </div>

                <div>
                  <label htmlFor="inf-aadhaar-no" className={labelBase}>
                    Number
                  </label>
                  <input
                    id="inf-aadhaar-no"
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={aadhaarNumber}
                    onChange={(e) => {
                      setAadhaarNumber(formatAadhaarGrouped(e.target.value));
                      clearError("aadhaarNumber");
                    }}
                    placeholder="12-digit Aadhaar Number"
                    aria-invalid={Boolean(errors.aadhaarNumber)}
                    className={`${inputBase} font-mono tracking-wide ${
                      errors.aadhaarNumber ? inputError : ""
                    }`}
                  />
                  {errors.aadhaarNumber && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">
                      {errors.aadhaarNumber}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="inf-aadhaar-dob" className={labelBase}>
                    DOB
                  </label>
                  <div className="relative">
                    <input
                      id="inf-aadhaar-dob"
                      type="date"
                      value={aadhaarDob}
                      onChange={(e) => setAadhaarDob(e.target.value)}
                      className={`${inputBase} pr-9`}
                    />
                    <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label htmlFor="inf-aadhaar-guardian" className={labelBase}>
                    C/O - S/O - Father / Mother
                  </label>
                  <input
                    id="inf-aadhaar-guardian"
                    type="text"
                    value={aadhaarGuardian}
                    onChange={(e) => setAadhaarGuardian(e.target.value)}
                    placeholder="C/O - S/O - Father / Mother"
                    className={inputBase}
                  />
                </div>

                <div>
                  <label htmlFor="inf-aadhaar-home" className={labelBase}>
                    Address Home
                  </label>
                  <input
                    id="inf-aadhaar-home"
                    type="text"
                    value={aadhaarAddressHome}
                    onChange={(e) => setAadhaarAddressHome(e.target.value)}
                    placeholder="Address Home"
                    className={inputBase}
                  />
                </div>
              </div>

              {/* Right: PAN Number Details */}
              <div className="space-y-3.5">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <CreditCard className="w-4 h-4 text-slate-600 shrink-0" />
                  <h3>PAN Number Details</h3>
                </div>

                <div>
                  <label htmlFor="inf-pan-no" className={labelBase}>
                    Number
                  </label>
                  <input
                    id="inf-pan-no"
                    type="text"
                    maxLength={10}
                    value={panNumber}
                    onChange={(e) => {
                      setPanNumber(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
                      clearError("panNumber");
                    }}
                    placeholder="PAN Number"
                    aria-invalid={Boolean(errors.panNumber)}
                    className={`${inputBase} font-mono uppercase tracking-wider ${
                      errors.panNumber ? inputError : ""
                    }`}
                  />
                  {errors.panNumber && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">
                      {errors.panNumber}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="inf-pan-dob" className={labelBase}>
                    DOB
                  </label>
                  <div className="relative">
                    <input
                      id="inf-pan-dob"
                      type="date"
                      value={panDob}
                      onChange={(e) => setPanDob(e.target.value)}
                      className={`${inputBase} pr-9`}
                    />
                    <Calendar className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div>
                  <label htmlFor="inf-pan-father" className={labelBase}>
                    S/O - Father Name
                  </label>
                  <input
                    id="inf-pan-father"
                    type="text"
                    value={panFatherName}
                    onChange={(e) => setPanFatherName(e.target.value)}
                    placeholder="S/O - Father Name"
                    className={inputBase}
                  />
                </div>
              </div>
            </div>

            {/* 5. Banking Section — BANK A/C Details */}
            <div className="pt-3 border-t border-slate-100 space-y-3.5">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Landmark className="w-4 h-4 text-slate-600 shrink-0" />
                <h3>BANK A/C Details</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                <div>
                  <label htmlFor="inf-bank-ac" className={labelBase}>
                    A/C Type &amp; Number
                  </label>
                  <input
                    id="inf-bank-ac"
                    type="text"
                    value={bankAcTypeNumber}
                    onChange={(e) => setBankAcTypeNumber(e.target.value)}
                    placeholder="A/C Type & Number"
                    className={inputBase}
                  />
                </div>

                <div>
                  <label htmlFor="inf-bank-name" className={labelBase}>
                    Bank Name
                  </label>
                  <input
                    id="inf-bank-name"
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="Bank Name"
                    className={inputBase}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                <div>
                  <label htmlFor="inf-bank-branch" className={labelBase}>
                    Branch Address
                  </label>
                  <input
                    id="inf-bank-branch"
                    type="text"
                    value={bankBranchAddress}
                    onChange={(e) => setBankBranchAddress(e.target.value)}
                    placeholder="Branch Address"
                    className={inputBase}
                  />
                </div>

                <div>
                  <label htmlFor="inf-bank-ifsc" className={labelBase}>
                    IFSC Code
                  </label>
                  <input
                    id="inf-bank-ifsc"
                    type="text"
                    maxLength={11}
                    value={ifscCode}
                    onChange={(e) => {
                      setIfscCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
                      clearError("ifscCode");
                    }}
                    placeholder="IFSC Code"
                    aria-invalid={Boolean(errors.ifscCode)}
                    className={`${inputBase} font-mono uppercase tracking-wider ${
                      errors.ifscCode ? inputError : ""
                    }`}
                  />
                  {errors.ifscCode && (
                    <p className="text-[11px] font-medium text-rose-600 mt-1">
                      {errors.ifscCode}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Footer Bar Aligned Right */}
          <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
            >
              {submitting ? "Registering..." : "Register Influencer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
