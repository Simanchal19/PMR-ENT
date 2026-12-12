import Image from "next/image";
import { BadgeCheck, ArrowRight } from "lucide-react";
import { CONFIRMED_BRANDS } from "@/config/siteConfig";

export default function BrandsSection({ onEnquireBrands }: { onEnquireBrands: () => void }) {
  return (
    <section id="brands" className="py-16 sm:py-20 bg-white border-y border-slate-200 scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#F28C28]">
              Brands We Deal In
            </span>
            <h2 className="font-heading text-2xl sm:text-3xl font-extrabold text-[#14283F] tracking-tight">
              Verified Manufacturer &amp; Supply Lineup
            </h2>
          </div>
          <p className="text-sm text-[#77818D] max-w-md leading-relaxed">
            We only list confirmed manufacturer logos and active brand authorizations.
          </p>
        </div>

        {CONFIRMED_BRANDS.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {CONFIRMED_BRANDS.map((brand) => (
              <div
                key={brand.id}
                className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-5 flex flex-col items-center justify-center text-center gap-2 hover:border-[#F28C28]/50 transition-colors"
              >
                {brand.logoUrl ? (
                  <div className="relative h-12 w-full">
                    <Image
                      src={brand.logoUrl}
                      alt={`${brand.name} logo`}
                      fill
                      className="object-contain"
                    />
                  </div>
                ) : (
                  <span className="font-heading font-extrabold text-sm text-[#14283F]">
                    {brand.name}
                  </span>
                )}
                <span className="text-[11px] font-medium text-[#77818D]">{brand.category}</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4 max-w-3xl">
              <div className="w-11 h-11 rounded-lg bg-[#14283F] text-[#F28C28] flex items-center justify-center shrink-0">
                <BadgeCheck className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-heading text-base sm:text-lg font-bold text-[#14283F]">
                  Brand Availability Confirmed Upon Product Enquiry
                </h3>
                <p className="text-sm text-[#77818D] leading-relaxed">
                  Specific brand options across Electrical, Plumbing, Iron &amp; Steel, Cement, and
                  Hardware vary by specification and project requirement. Contact our desk to verify
                  available brands for your order, or configure confirmed brand logos in{" "}
                  <code className="text-xs font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 text-[#14283F]">
                    src/config/siteConfig.ts
                  </code>
                  .
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onEnquireBrands}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#14283F] hover:bg-[#1b3654] text-white text-xs sm:text-sm font-bold shrink-0 transition-colors cursor-pointer"
            >
              <span>Check Brand Availability</span>
              <ArrowRight className="w-4 h-4 text-[#F28C28]" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
