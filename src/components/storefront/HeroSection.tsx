"use client";

import Image from "next/image";
import { ArrowRight, PhoneCall, ShieldCheck } from "lucide-react";

interface HeroSectionProps {
  businessName: string;
  onExploreProducts: () => void;
  onContactUs: () => void;
}

export default function HeroSection({
  businessName,
  onExploreProducts,
  onContactUs,
}: HeroSectionProps) {
  return (
    <section
      id="home"
      className="relative w-full min-h-[560px] sm:min-h-[620px] lg:min-h-[680px] flex items-center bg-[#14283F] overflow-hidden"
    >
      {/* Full-Width Architectural Construction Materials Backdrop */}
      <Image
        src="/images/hero-construction.jpg"
        alt="Modern construction materials including steel rods, cement bags, electrical supplies, and plumbing pipes"
        fill
        priority
        sizes="100vw"
        className="object-cover object-center"
      />

      {/* Deep Navy Gradient Overlay for Strong Readability */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#14283F]/95 via-[#14283F]/85 to-[#14283F]/55" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#14283F]/80 via-transparent to-[#14283F]/30" />

      {/* Accent Bar */}
      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#F28C28] hidden sm:block" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 w-full">
        <div className="max-w-3xl space-y-6">
          {/* Trust Tagline Pill */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-md bg-white/10 backdrop-blur-md border border-white/15 text-xs sm:text-sm font-semibold text-white">
            <ShieldCheck className="w-4 h-4 text-[#F28C28] shrink-0" />
            <span>Quality Materials. Reliable Supply. Strong Foundations.</span>
          </div>

          {/* Company Eyebrow */}
          <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-[#F28C28]">
            {businessName}
          </p>

          {/* Main Headline */}
          <h1 className="font-heading text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-[1.08]">
            EVERYTHING YOU NEED TO BUILD WITH CONFIDENCE.
          </h1>

          {/* Supporting Text */}
          <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-2xl">
            Your Trusted Destination for Quality Building Materials, Electrical Supplies, Plumbing
            Solutions, Iron &amp; Steel, Cement, and More.
          </p>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
            <button
              type="button"
              onClick={onExploreProducts}
              className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-lg bg-[#F28C28] hover:bg-[#dc7b1a] text-white font-bold text-sm tracking-wide shadow-lg shadow-black/25 transition-all cursor-pointer"
            >
              <span>EXPLORE OUR PRODUCTS</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onContactUs}
              className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-lg bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/30 text-white font-bold text-sm tracking-wide transition-all cursor-pointer"
            >
              <PhoneCall className="w-4 h-4 text-[#F28C28]" />
              <span>CONTACT US</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
