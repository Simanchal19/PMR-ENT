"use client";

import { MessageCircle, Phone } from "lucide-react";
import {
  SiteContactConfig,
  formatTelHref,
  formatWhatsAppUrl,
} from "@/config/siteConfig";

interface FloatingActionsProps {
  config: SiteContactConfig;
  onFallbackContact: () => void;
}

export default function FloatingActions({
  config,
  onFallbackContact,
}: FloatingActionsProps) {
  const waHref = formatWhatsAppUrl(
    config.whatsappNumber,
    `Hello ${config.businessName}, I would like to request a quote for building materials.`
  );
  const telHref = formatTelHref(config.phoneNumber);

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
      {/* Mobile Click-to-Call Button (when phone configured) */}
      {telHref && (
        <a
          href={telHref}
          aria-label="Call business desk"
          className="md:hidden w-12 h-12 rounded-full bg-[#14283F] hover:bg-[#1b3654] text-white shadow-xl border border-white/15 flex items-center justify-center transition-transform hover:scale-105"
        >
          <Phone className="w-5 h-5 text-[#F28C28]" />
        </a>
      )}

      {/* WhatsApp Floating Contact Button */}
      {waHref ? (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Contact us on WhatsApp"
          className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xl transition-all hover:scale-105"
        >
          <MessageCircle className="w-5 h-5 shrink-0" />
          <span className="hidden sm:inline">WhatsApp Enquiry</span>
        </a>
      ) : (
        <button
          type="button"
          onClick={onFallbackContact}
          aria-label="Open Enquiry Form"
          className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#F28C28] hover:bg-[#dc7b1a] text-white text-xs font-bold shadow-xl transition-all hover:scale-105 cursor-pointer"
        >
          <MessageCircle className="w-5 h-5 shrink-0" />
          <span className="hidden sm:inline">Quick Enquiry</span>
        </button>
      )}
    </div>
  );
}
