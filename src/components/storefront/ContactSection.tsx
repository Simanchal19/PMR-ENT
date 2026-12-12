"use client";

import { useState, useEffect } from "react";
import {
  Phone,
  MessageCircle,
  MapPin,
  Mail,
  Clock,
  Send,
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Loader2,
} from "lucide-react";
import {
  SiteContactConfig,
  formatTelHref,
  formatWhatsAppUrl,
} from "@/config/siteConfig";

interface ContactSectionProps {
  config: SiteContactConfig;
  prefilledCategory: string;
  prefilledProductNote: string;
}

const ENQUIRY_CATEGORIES = [
  "Electrical Products",
  "Plumbing Materials",
  "Iron & Steel",
  "Cement & Construction",
  "Hardware & Tools",
  "Other Building Materials",
  "Multiple Categories",
];

export default function ContactSection({
  config,
  prefilledCategory,
  prefilledProductNote,
}: ContactSectionProps) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState(prefilledCategory || "Electrical Products");
  const [message, setMessage] = useState(prefilledProductNote || "");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitState, setSubmitState] = useState<{
    mode: "backend" | "whatsapp_fallback";
    notice: string;
    summaryText: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (prefilledCategory) setCategory(prefilledCategory);
  }, [prefilledCategory]);

  useEffect(() => {
    if (prefilledProductNote) setMessage(prefilledProductNote);
  }, [prefilledProductNote]);

  const telHref = formatTelHref(config.phoneNumber);
  const whatsappDirectUrl = formatWhatsAppUrl(
    config.whatsappNumber,
    `Hello ${config.businessName}, I would like to enquire about building materials.`
  );

  const buildEnquirySummary = () =>
    [
      `Enquiry for ${config.businessName}`,
      `Name: ${fullName.trim()}`,
      `Phone: ${phone.trim()}`,
      email.trim() ? `Email: ${email.trim()}` : null,
      `Category: ${category}`,
      `Message: ${message.trim()}`,
    ]
      .filter(Boolean)
      .join("\n");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitState(null);

    if (fullName.trim().length < 2) {
      setErrorMsg("Please enter your full name.");
      return;
    }
    if (phone.replace(/[^\d]/g, "").length < 7) {
      setErrorMsg("Please enter a valid contact phone number.");
      return;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg("Please enter a valid email address or leave it blank.");
      return;
    }
    if (message.trim().length < 5) {
      setErrorMsg("Please enter details about the materials or quote you need.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/enquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          category,
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || "Unable to validate your enquiry. Please check your inputs.");
        return;
      }

      const summaryText = buildEnquirySummary();
      if (data.delivered) {
        setSubmitState({
          mode: "backend",
          notice: data.message || "Your enquiry has been submitted to our sales desk.",
          summaryText,
        });
        setFullName("");
        setPhone("");
        setEmail("");
        setMessage("");
      } else {
        setSubmitState({
          mode: "whatsapp_fallback",
          notice:
            data.message ||
            "No backend email/CRM endpoint is configured. Please send your validated enquiry directly via WhatsApp, email, or copy it below.",
          summaryText,
        });
      }
    } catch {
      setSubmitState({
        mode: "whatsapp_fallback",
        notice:
          "Could not reach an automated enquiry backend. Use WhatsApp or direct contact below to send your enquiry.",
        summaryText: buildEnquirySummary(),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopySummary = async () => {
    if (!submitState?.summaryText) return;
    try {
      await navigator.clipboard.writeText(submitState.summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Ignore clipboard permission denial
    }
  };

  const fallbackWhatsAppUrl = submitState
    ? formatWhatsAppUrl(config.whatsappNumber, submitState.summaryText)
    : null;

  const fallbackMailtoUrl =
    submitState && config.emailAddress
      ? `mailto:${config.emailAddress}?subject=${encodeURIComponent(
          `Material Enquiry — ${category}`
        )}&body=${encodeURIComponent(submitState.summaryText)}`
      : null;

  return (
    <section id="contact" className="py-16 sm:py-24 bg-[#F5F7FA] scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Section Header */}
        <div className="max-w-2xl space-y-2">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#F28C28]">
            Contact &amp; Enquiries
          </span>
          <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-[#14283F] tracking-tight">
            Request a Quote or Get in Touch
          </h2>
          <p className="text-sm text-[#77818D] leading-relaxed">
            Share your project category and material requirements. Contact details below are
            centrally configurable in{" "}
            <code className="text-xs font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 text-[#14283F]">
              src/config/siteConfig.ts
            </code>
            .
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Configurable Contact Details & Map */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
              <h3 className="font-heading text-lg font-bold text-[#14283F]">
                Business Contact Information
              </h3>

              <div className="space-y-4 text-sm">
                {/* Phone */}
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-[#14283F] text-[#F28C28] flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#77818D]">
                      Phone Number
                    </div>
                    {telHref ? (
                      <a
                        href={telHref}
                        className="font-bold text-[#14283F] hover:text-[#F28C28] transition-colors"
                      >
                        {config.phoneNumber}
                      </a>
                    ) : (
                      <p className="text-xs text-[#77818D] italic mt-0.5">
                        Configure <code className="font-mono">NEXT_PUBLIC_CONTACT_PHONE</code>
                      </p>
                    )}
                  </div>
                </div>

                {/* WhatsApp */}
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#77818D]">
                      WhatsApp Number
                    </div>
                    {whatsappDirectUrl ? (
                      <a
                        href={whatsappDirectUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#14283F] hover:text-emerald-700 transition-colors inline-flex items-center gap-1"
                      >
                        <span>{config.whatsappNumber}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <p className="text-xs text-[#77818D] italic mt-0.5">
                        Configure <code className="font-mono">NEXT_PUBLIC_WHATSAPP_NUMBER</code>
                      </p>
                    )}
                  </div>
                </div>

                {/* Email */}
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-[#F5F7FA] border border-slate-200 text-[#14283F] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#77818D]">
                      Email Address
                    </div>
                    {config.emailAddress ? (
                      <a
                        href={`mailto:${config.emailAddress}`}
                        className="font-bold text-[#14283F] hover:text-[#F28C28] transition-colors break-all"
                      >
                        {config.emailAddress}
                      </a>
                    ) : (
                      <p className="text-xs text-[#77818D] italic mt-0.5">
                        Configure <code className="font-mono">NEXT_PUBLIC_CONTACT_EMAIL</code>
                      </p>
                    )}
                  </div>
                </div>

                {/* Business Address */}
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-[#F5F7FA] border border-slate-200 text-[#14283F] flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#77818D]">
                      Business Address
                    </div>
                    {config.businessAddress ? (
                      <p className="font-medium text-[#252B33] leading-relaxed">
                        {config.businessAddress}
                      </p>
                    ) : (
                      <p className="text-xs text-[#77818D] italic mt-0.5">
                        Configure <code className="font-mono">NEXT_PUBLIC_BUSINESS_ADDRESS</code>
                      </p>
                    )}
                  </div>
                </div>

                {/* Business Hours */}
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-[#F5F7FA] border border-slate-200 text-[#14283F] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#77818D]">
                      Business Hours
                    </div>
                    {config.businessHours ? (
                      <p className="font-medium text-[#252B33]">{config.businessHours}</p>
                    ) : (
                      <p className="text-xs text-[#77818D] italic mt-0.5">
                        Configure <code className="font-mono">NEXT_PUBLIC_BUSINESS_HOURS</code>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Google Maps Card */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              {config.googleMapsEmbedUrl ? (
                <iframe
                  title={`${config.businessName} Location Map`}
                  src={config.googleMapsEmbedUrl}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-56 border-0"
                />
              ) : (
                <div className="p-6 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-[#77818D]">
                      Google Maps Location
                    </div>
                    <p className="text-xs text-[#77818D] mt-1">
                      {config.googleMapsUrl
                        ? "Open our verified storefront location in Google Maps."
                        : "Add NEXT_PUBLIC_GOOGLE_MAPS_URL or NEXT_PUBLIC_GOOGLE_MAPS_EMBED_URL to display map directions."}
                    </p>
                  </div>
                  {config.googleMapsUrl && (
                    <a
                      href={config.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#14283F] text-white text-xs font-bold shrink-0"
                    >
                      <span>Open Map</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#F28C28]" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Validated Product Enquiry Form */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
            <div className="mb-6 space-y-1">
              <h3 className="font-heading text-xl font-bold text-[#14283F]">
                Product &amp; Quote Enquiry Form
              </h3>
              <p className="text-xs sm:text-sm text-[#77818D]">
                Tell us what materials you need and our team will assist with availability and
                pricing.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="font-medium">{errorMsg}</span>
              </div>
            )}

            {submitState?.mode === "backend" && (
              <div className="mb-5 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Enquiry Sent</div>
                  <p className="text-xs mt-0.5">{submitState.notice}</p>
                </div>
              </div>
            )}

            {submitState?.mode === "whatsapp_fallback" && (
              <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-[#252B33] space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
                  <div className="text-xs sm:text-sm">
                    <div className="font-bold text-[#14283F]">
                      Send Your Validated Enquiry Directly
                    </div>
                    <p className="text-[#77818D] mt-0.5">{submitState.notice}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  {fallbackWhatsAppUrl && (
                    <a
                      href={fallbackWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Send via WhatsApp</span>
                    </a>
                  )}

                  {fallbackMailtoUrl && (
                    <a
                      href={fallbackMailtoUrl}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#14283F] hover:bg-[#1b3654] text-white text-xs font-bold shadow-xs transition-colors"
                    >
                      <Mail className="w-4 h-4 text-[#F28C28]" />
                      <span>Open in Email App</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-[#14283F] text-xs font-bold transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        <span>Copied Enquiry</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copy Enquiry Text</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="enquiry-name"
                    className="block text-xs font-bold text-[#14283F] mb-1.5"
                  >
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="enquiry-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name or company name"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-[#F5F7FA] focus:bg-white text-sm text-[#252B33] focus:outline-none focus:ring-2 focus:ring-[#F28C28]/30 focus:border-[#F28C28] transition-all"
                  />
                </div>

                <div>
                  <label
                    htmlFor="enquiry-phone"
                    className="block text-xs font-bold text-[#14283F] mb-1.5"
                  >
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="enquiry-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Enter contact phone number"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-[#F5F7FA] focus:bg-white text-sm text-[#252B33] focus:outline-none focus:ring-2 focus:ring-[#F28C28]/30 focus:border-[#F28C28] transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="enquiry-email"
                    className="block text-xs font-bold text-[#14283F] mb-1.5"
                  >
                    Email Address <span className="text-[#77818D] font-normal">(optional)</span>
                  </label>
                  <input
                    id="enquiry-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-[#F5F7FA] focus:bg-white text-sm text-[#252B33] focus:outline-none focus:ring-2 focus:ring-[#F28C28]/30 focus:border-[#F28C28] transition-all"
                  />
                </div>

                <div>
                  <label
                    htmlFor="enquiry-category"
                    className="block text-xs font-bold text-[#14283F] mb-1.5"
                  >
                    Product Category <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="enquiry-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-[#F5F7FA] focus:bg-white text-sm text-[#252B33] font-medium focus:outline-none focus:ring-2 focus:ring-[#F28C28]/30 focus:border-[#F28C28] transition-all"
                  >
                    {ENQUIRY_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="enquiry-message"
                  className="block text-xs font-bold text-[#14283F] mb-1.5"
                >
                  Enquiry Message <span className="text-rose-500">*</span>
                </label>
                <textarea
                  id="enquiry-message"
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share material names, approximate quantities, or site delivery location..."
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-[#F5F7FA] focus:bg-white text-sm text-[#252B33] focus:outline-none focus:ring-2 focus:ring-[#F28C28]/30 focus:border-[#F28C28] transition-all resize-y"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg bg-[#F28C28] hover:bg-[#dc7b1a] text-white font-bold text-sm shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Submitting Enquiry...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Submit Enquiry</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
