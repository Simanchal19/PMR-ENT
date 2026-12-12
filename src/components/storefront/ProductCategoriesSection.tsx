"use client";

import Image from "next/image";
import { ArrowRight, Check } from "lucide-react";
import { PRODUCT_CATEGORIES, StoreCategoryId } from "@/data/storefrontCatalog";

interface ProductCategoriesSectionProps {
  onSelectCategory: (categoryId: StoreCategoryId) => void;
}

export default function ProductCategoriesSection({
  onSelectCategory,
}: ProductCategoriesSectionProps) {
  return (
    <section id="categories" className="py-16 sm:py-24 bg-[#F5F7FA] scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-200 pb-6">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#F28C28]">
              Core Material Divisions
            </span>
            <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-[#14283F] tracking-tight">
              Product Categories Built for Every Stage of Construction
            </h2>
          </div>
          <p className="text-sm text-[#77818D] max-w-md leading-relaxed">
            Browse our six major supply divisions—from foundation iron, steel, and cement to
            finishing electricals, plumbing, and hardware.
          </p>
        </div>

        {/* Category Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
          {PRODUCT_CATEGORIES.map((category) => (
            <article
              key={category.id}
              className="group bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col"
            >
              {/* Consistent 4:3 Image Container */}
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                <Image
                  src={category.image}
                  alt={category.imageAlt}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover object-center group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#14283F]/75 via-[#14283F]/10 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5">
                  <h3 className="font-heading text-lg font-extrabold text-white tracking-wide">
                    {category.title}
                  </h3>
                </div>
              </div>

              {/* Card Content */}
              <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <p className="text-sm text-[#77818D] leading-relaxed">{category.shortDesc}</p>

                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2 pt-1">
                    {category.subItems.map((sub) => (
                      <li
                        key={sub}
                        className="flex items-start gap-2 text-xs font-semibold text-[#252B33]"
                      >
                        <Check className="w-3.5 h-3.5 text-[#F28C28] shrink-0 mt-0.5" />
                        <span>{sub}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onSelectCategory(category.id)}
                    className="inline-flex items-center gap-2 text-sm font-bold text-[#14283F] group-hover:text-[#F28C28] transition-colors cursor-pointer"
                  >
                    <span>Explore Products</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
