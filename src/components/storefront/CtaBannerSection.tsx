import { ArrowRight, PhoneCall } from "lucide-react";
import { SiteContactConfig, formatTelHref, formatWhatsAppUrl } from "@/config/siteConfig";

interface CtaBannerSectionProps {
  config: SiteContactConfig;
  onRequestQuote: () => void;
  onTalkToUs: () => void;
}

export default function CtaBannerSection({
  config,
  onRequestQuote,
  onTalkToUs,
}: CtaBannerSectionProps) {
  const telHref = formatTelHref(config.phoneNumber);
  const waHref = formatWhatsAppUrl(
    config.whatsappNumber,
    `Hello ${config.businessName}, I would like to discuss materials for an upcoming project.`
  );

  return (
    <section className="py-16 sm:py-20 bg-[#14283F] text-white relative overflow-hidden">
      {/* Subtle Architectural Accent Strip */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#F28C28] via-[#F28C28]/60 to-transparent" />
      <div className="absolute -right-24 -bottom-24 w-80 h-80 rounded-full bg-[#F28C28]/10 blur-3xl pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
        <div className="max-w-2xl space-y-3">
          <span className="inline-block text-xs font-bold uppercase tracking-[0.18em] text-[#F28C28]">
            Project Supply Desk
          </span>
          <h2 className="font-heading text-2xl sm:text-4xl font-extrabold tracking-tight">
            PLANNING YOUR NEXT PROJECT?
          </h2>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Find the right building materials and construction essentials with{" "}
            <strong className="text-white">{config.businessName}</strong>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full lg:w-auto shrink-0">
          <button
            type="button"
            onClick={onRequestQuote}
            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg bg-[#F28C28] hover:bg-[#dc7b1a] text-white font-bold text-sm tracking-wide shadow-lg transition-all cursor-pointer"
          >
            <span>REQUEST A QUOTE</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {telHref ? (
            <a
              href={telHref}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white font-bold text-sm tracking-wide transition-all"
            >
              <PhoneCall className="w-4 h-4 text-[#F28C28]" />
              <span>TALK TO US</span>
            </a>
          ) : waHref ? (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white font-bold text-sm tracking-wide transition-all"
            >
              <PhoneCall className="w-4 h-4 text-[#F28C28]" />
              <span>TALK TO US</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onTalkToUs}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white font-bold text-sm tracking-wide transition-all cursor-pointer"
            >
              <PhoneCall className="w-4 h-4 text-[#F28C28]" />
              <span>TALK TO US</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
