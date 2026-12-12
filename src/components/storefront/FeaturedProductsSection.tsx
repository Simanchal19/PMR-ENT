"use client";

import Image from "next/image";
import { Search, ArrowRight, X, Tag } from "lucide-react";
import {
  FEATURED_PRODUCTS,
  FeaturedProduct,
  PRODUCT_CATEGORIES,
  StoreCategoryId,
} from "@/data/storefrontCatalog";

export type ProductFilterValue = "all" | StoreCategoryId;

interface FeaturedProductsSectionProps {
  activeFilter: ProductFilterValue;
  onFilterChange: (filter: ProductFilterValue) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onEnquireProduct: (product: FeaturedProduct) => void;
}

const FILTER_TABS: { id: ProductFilterValue; label: string }[] = [
  { id: "all", label: "All" },
  { id: "electrical", label: "Electrical" },
  { id: "plumbing", label: "Plumbing" },
  { id: "steel", label: "Iron & Steel" },
  { id: "cement", label: "Cement" },
  { id: "hardware", label: "Hardware" },
  { id: "other", label: "Other Materials" },
];

export default function FeaturedProductsSection({
  activeFilter,
  onFilterChange,
  searchQuery,
  onSearchChange,
  onEnquireProduct,
}: FeaturedProductsSectionProps) {
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredProducts = FEATURED_PRODUCTS.filter((product) => {
    const matchesCategory = activeFilter === "all" || product.categoryId === activeFilter;
    if (!matchesCategory) return false;
    if (!normalizedQuery) return true;
    return (
      product.name.toLowerCase().includes(normalizedQuery) ||
      product.categoryLabel.toLowerCase().includes(normalizedQuery) ||
      product.description.toLowerCase().includes(normalizedQuery) ||
      (product.verifiedBrand || "").toLowerCase().includes(normalizedQuery)
    );
  });

  const activeCategoryObj =
    activeFilter !== "all"
      ? PRODUCT_CATEGORIES.find((c) => c.id === activeFilter)
      : undefined;

  return (
    <section id="products" className="py-16 sm:py-24 bg-white scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#F28C28]">
              Featured Catalogue
            </span>
            <h2 className="font-heading text-2xl sm:text-4xl font-extrabold text-[#14283F] tracking-tight">
              Featured Building &amp; Construction Supplies
            </h2>
            <p className="text-sm text-[#77818D] leading-relaxed">
              Filter by material category or search directly to submit a product enquiry for
              current availability and project pricing.
            </p>
          </div>

          {/* Search Products Input */}
          <div className="w-full lg:w-80 relative">
            <Search className="w-4 h-4 text-[#77818D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search wires, pipes, TMT, cement..."
              aria-label="Search products"
              className="w-full pl-10 pr-9 py-2.5 rounded-lg border border-slate-300 bg-[#F5F7FA] focus:bg-white text-sm text-[#252B33] placeholder:text-[#77818D] focus:outline-none focus:ring-2 focus:ring-[#F28C28]/30 focus:border-[#F28C28] transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Clear product search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#77818D] hover:text-[#14283F]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Category Filter Bar */}
        <div
          role="tablist"
          aria-label="Filter products by category"
          className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-5"
        >
          {FILTER_TABS.map((tab) => {
            const isActive = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onFilterChange(tab.id)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#14283F] text-white shadow-sm"
                    : "bg-[#F5F7FA] text-[#252B33] hover:bg-slate-200/70 border border-slate-200"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active Filter Context Hint */}
        {activeCategoryObj && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-lg bg-[#F5F7FA] border border-slate-200 text-xs text-[#252B33]">
            <span>
              Showing products in <strong className="text-[#14283F]">{activeCategoryObj.title}</strong>
            </span>
            <button
              type="button"
              onClick={() => onFilterChange("all")}
              className="font-bold text-[#F28C28] hover:underline cursor-pointer"
            >
              Show All Categories
            </button>
          </div>
        )}

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-[#F5F7FA] p-10 text-center space-y-3">
            <p className="text-base font-bold text-[#14283F]">
              No matching products found for &ldquo;{searchQuery}&rdquo;
            </p>
            <p className="text-sm text-[#77818D]">
              Try clearing your search or contact us directly for custom material requirements.
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                onFilterChange("all");
              }}
              className="px-4 py-2 rounded-lg bg-[#14283F] text-white text-xs font-bold cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((product) => (
              <article
                key={product.id}
                className="group bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-lg hover:border-slate-300 transition-all duration-300 flex flex-col"
              >
                {/* Product Image */}
                <div className="relative aspect-[16/10] w-full bg-slate-100 overflow-hidden">
                  <Image
                    src={product.image}
                    alt={product.imageAlt}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover object-center group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute top-3 left-3">
                    <span className="inline-block px-2.5 py-1 rounded-md bg-[#14283F]/90 backdrop-blur-xs text-white text-[11px] font-bold uppercase tracking-wider">
                      {product.categoryLabel}
                    </span>
                  </div>
                </div>

                {/* Product Body */}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <h3 className="font-heading text-lg font-bold text-[#14283F] leading-snug">
                      {product.name}
                    </h3>

                    {product.verifiedBrand && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#77818D]">
                        <Tag className="w-3.5 h-3.5 text-[#F28C28]" />
                        <span>Brand: {product.verifiedBrand}</span>
                      </div>
                    )}

                    <p className="text-sm text-[#77818D] leading-relaxed">
                      {product.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-[#252B33] uppercase tracking-wide">
                      Contact for Price
                    </span>

                    <button
                      type="button"
                      onClick={() => onEnquireProduct(product)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F28C28] hover:bg-[#dc7b1a] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
                    >
                      <span>Enquire Now</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
