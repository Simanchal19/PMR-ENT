import Image from "next/image";
import { ArrowRight, CheckCircle2 } from "lucide-react";

interface AboutSectionProps {
  businessName: string;
  onContactClick: () => void;
}

const CORE_STRENGTHS = [
  "Electrical, Plumbing, Iron & Steel, Cement & Hardware under one roof",
  "Practical product guidance for residential & commercial projects",
  "Clear, responsive product enquiries and order coordination",
];

export default function AboutSection({ businessName, onContactClick }: AboutSectionProps) {
  return (
    <section id="about" className="py-16 sm:py-24 bg-white scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* Left Text Content */}
          <div className="lg:col-span-6 space-y-6">
            <div className="space-y-2.5">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#F28C28]">
                About Us
              </span>
              <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-[#14283F] tracking-tight leading-tight">
                BUILDING TRUST THROUGH QUALITY MATERIALS.
              </h2>
            </div>

            <p className="text-base text-[#252B33] leading-relaxed">
              {businessName} is a building-materials and construction-supplies business offering a
              diverse range of products across electrical, plumbing, iron and steel, cement,
              hardware, and other essential construction categories.
            </p>

            <p className="text-sm text-[#77818D] leading-relaxed">
              Focused on straightforward service, dependable product selection, and timely support
              for builders, tradespeople, and homeowners, we aim to make material sourcing simple
              and reliable from foundation to finishing.
            </p>

            <ul className="space-y-3 pt-1">
              {CORE_STRENGTHS.map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-sm font-medium text-[#252B33]">
                  <CheckCircle2 className="w-4 h-4 text-[#F28C28] shrink-0 mt-1" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2">
              <button
                type="button"
                onClick={onContactClick}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#14283F] hover:bg-[#1b3654] text-white text-sm font-bold transition-colors cursor-pointer"
              >
                <span>Connect With Our Desk</span>
                <ArrowRight className="w-4 h-4 text-[#F28C28]" />
              </button>
            </div>
          </div>

          {/* Right Business Photography */}
          <div className="lg:col-span-6">
            <div className="relative rounded-2xl overflow-hidden shadow-xl border border-slate-200 aspect-[16/11] bg-[#14283F]">
              <Image
                src="/images/hero-construction.jpg"
                alt="Building materials and construction supplies at THE PRAMOD MAHARAJ ENTERPRISES"
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-tr from-[#14283F]/50 via-transparent to-transparent" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
