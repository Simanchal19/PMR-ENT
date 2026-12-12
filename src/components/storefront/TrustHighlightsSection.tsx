import { ShieldCheck, Layers, Truck, Headset } from "lucide-react";

const TRUST_HIGHLIGHTS = [
  {
    title: "Quality Products",
    description:
      "Carefully sourced materials suited for dependable structural integrity, electrical safety, and everyday site performance.",
    icon: ShieldCheck,
  },
  {
    title: "Wide Product Range",
    description:
      "Comprehensive inventory spanning electricals, plumbing systems, iron & steel, cement, hardware, and allied essentials.",
    icon: Layers,
  },
  {
    title: "Reliable Supply",
    description:
      "Consistent material availability and coordinated order handling to help keep residential and commercial builds on schedule.",
    icon: Truck,
  },
  {
    title: "Customer-Focused Service",
    description:
      "Responsive assistance for homeowners, contractors, and site teams from initial product enquiry through dispatch.",
    icon: Headset,
  },
];

export default function TrustHighlightsSection() {
  return (
    <section aria-label="Key Service Highlights" className="relative z-20 -mt-8 sm:-mt-10 pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {TRUST_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white rounded-xl border border-slate-200/90 p-6 shadow-md hover:shadow-lg hover:border-[#F28C28]/40 transition-all duration-200 flex flex-col gap-3"
              >
                <div className="w-11 h-11 rounded-lg bg-[#14283F] text-[#F28C28] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <h2 className="font-heading text-base font-bold text-[#14283F]">
                  {item.title}
                </h2>
                <p className="text-sm text-[#77818D] leading-relaxed">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
