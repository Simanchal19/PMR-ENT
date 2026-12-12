import Image from "next/image";
import { CUSTOMER_SEGMENTS } from "@/data/storefrontCatalog";

export default function WhoWeServeSection() {
  return (
    <section className="py-16 sm:py-24 bg-[#F5F7FA]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="max-w-2xl space-y-2">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#F28C28]">
            Applications &amp; Customers
          </span>
          <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-[#14283F] tracking-tight">
            Who We Serve Across the Construction Ecosystem
          </h2>
          <p className="text-sm text-[#77818D] leading-relaxed">
            Tailored material support for individual homeowners, specialized trades, and large
            building teams.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {CUSTOMER_SEGMENTS.map((segment) => (
            <article
              key={segment.id}
              className="group bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                <Image
                  src={segment.image}
                  alt={segment.imageAlt}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover object-center group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#14283F]/75 via-[#14283F]/15 to-transparent" />
                <h3 className="font-heading absolute bottom-3 left-4 right-4 text-base font-bold text-white">
                  {segment.title}
                </h3>
              </div>
              <div className="p-4 flex-1">
                <p className="text-xs sm:text-sm text-[#77818D] leading-relaxed">
                  {segment.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
