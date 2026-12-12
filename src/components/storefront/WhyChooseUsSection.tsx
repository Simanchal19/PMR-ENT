import Image from "next/image";
import {
  Boxes,
  CheckCircle2,
  ClipboardCheck,
  Headphones,
  MessageSquarePlus,
  Truck,
} from "lucide-react";

const WHY_CHOOSE_POINTS = [
  {
    title: "Wide Range of Building Materials",
    desc: "Source electricals, plumbing pipes, iron rods, cement, and construction hardware from one dependable place.",
    icon: Boxes,
  },
  {
    title: "Quality-Focused Product Selection",
    desc: "Every category is curated around practical site durability, consistent grades, and long-term structural confidence.",
    icon: CheckCircle2,
  },
  {
    title: "Solutions for Multiple Construction Needs",
    desc: "Supporting new builds, renovations, electrical fit-outs, plumbing installations, and commercial civil works.",
    icon: ClipboardCheck,
  },
  {
    title: "Helpful Customer Assistance",
    desc: "Direct guidance to help match material categories and quantities with your project stage and trade requirements.",
    icon: Headphones,
  },
  {
    title: "Convenient Product Enquiries",
    desc: "Simple quote and material enquiry workflow via our contact form, direct phone call, or WhatsApp support.",
    icon: MessageSquarePlus,
  },
  {
    title: "Reliable Business Service",
    desc: "Committed to transparent communication, accurate order handling, and steady support for repeat trade partners.",
    icon: Truck,
  },
];

export default function WhyChooseUsSection({ businessName }: { businessName: string }) {
  return (
    <section className="py-16 sm:py-24 bg-[#F5F7FA]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Editorial Construction Photography */}
          <div className="lg:col-span-5">
            <div className="relative rounded-2xl overflow-hidden shadow-xl border border-slate-200 aspect-[4/3] lg:aspect-[4/5] bg-[#14283F]">
              <Image
                src="/images/about-warehouse.jpg"
                alt="Organized building materials warehouse and customer counter"
                fill
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#14283F]/85 via-[#14283F]/20 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6 text-white space-y-1.5">
                <div className="w-10 h-1 bg-[#F28C28] rounded-full" />
                <p className="font-heading text-lg font-bold leading-snug">
                  Dependable Supply Across Structural &amp; Finishing Materials
                </p>
                <p className="text-xs text-slate-200">{businessName}</p>
              </div>
            </div>
          </div>

          {/* Right: 6 Value Pillars */}
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-2.5">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#F28C28]">
                Why Choose Us
              </span>
              <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-[#14283F] tracking-tight">
                A Dependable Supply Partner for Every Build
              </h2>
              <p className="text-sm sm:text-base text-[#77818D] leading-relaxed">
                Whether you are managing a multi-stage construction site or sourcing materials for
                residential work, {businessName} brings essential categories together under one
                service-focused roof.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              {WHY_CHOOSE_POINTS.map((point) => {
                const Icon = point.icon;
                return (
                  <div
                    key={point.title}
                    className="bg-white rounded-xl border border-slate-200 p-5 shadow-2xs hover:shadow-md hover:border-[#F28C28]/40 transition-all space-y-2.5"
                  >
                    <div className="w-9 h-9 rounded-lg bg-[#14283F]/5 text-[#F28C28] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-heading text-sm font-bold text-[#14283F]">
                      {point.title}
                    </h3>
                    <p className="text-xs text-[#77818D] leading-relaxed">{point.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
