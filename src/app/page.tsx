"use client";

import { useState, useEffect } from "react";
import { SITE_CONFIG } from "@/config/siteConfig";
import {
FeaturedProduct,
  StoreCategoryId,
} from "@/data/storefrontCatalog";
import { getClientSession } from "@/lib/auth";
import { AuthUser } from "@/lib/types";
import Navbar from "@/components/storefront/Navbar";
import HeroSection from "@/components/storefront/HeroSection";
import TrustHighlightsSection from "@/components/storefront/TrustHighlightsSection";
import ProductCategoriesSection from "@/components/storefront/ProductCategoriesSection";
import FeaturedProductsSection, {
  ProductFilterValue,
} from "@/components/storefront/FeaturedProductsSection";
import WhyChooseUsSection from "@/components/storefront/WhyChooseUsSection";
import BrandsSection from "@/components/storefront/BrandsSection";
import WhoWeServeSection from "@/components/storefront/WhoWeServeSection";
import CtaBannerSection from "@/components/storefront/CtaBannerSection";
import AboutSection from "@/components/storefront/AboutSection";
import ContactSection from "@/components/storefront/ContactSection";
import StoreFooter from "@/components/storefront/StoreFooter";
import FloatingActions from "@/components/storefront/FloatingActions";

  const CATEGORY_TO_ENQUIRY_LABEL: Record<StoreCategoryId, string> = {
    electrical: "Electrical Products",
    plumbing: "Plumbing Materials",
    steel: "Iron & Steel",
    cement: "Cement & Construction",
    hardware: "Hardware & Tools",
    other: "Other Building Materials",
  };

  export default function HomePage() {
    const [activeUser, setActiveUser] = useState<AuthUser | null>(null);
    const [activeFilter, setActiveFilter] = useState<ProductFilterValue>("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [prefilledCategory, setPrefilledCategory] = useState("Electrical Products");
    const [prefilledProductNote, setPrefilledProductNote] = useState("");

    useEffect(() => {
      const session = getClientSession();
      if (session?.user) {
        setActiveUser(session.user);
      }
    }, []);

    const scrollToSection = (sectionId: string) => {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    };

  const handleSelectCategory = (categoryId: StoreCategoryId) => {
          setActiveFilter(categoryId);
        setSearchQuery("");
        scrollToSection("products");
  };

  const handleEnquireProduct = (product: FeaturedProduct) => {
              setPrefilledCategory(CATEGORY_TO_ENQUIRY_LABEL[product.categoryId]);
            setPrefilledProductNote(
            `I would like to enquire about "${product.name}" (${product.categoryLabel}). Please share current availability and pricing.`
            );
            scrollToSection("contact");
  };

  const handleEnquireBrands = () => {
              setPrefilledCategory("Multiple Categories");
            setPrefilledProductNote(
            "Please share confirmed brand options and availability for my project requirements."
            );
            scrollToSection("contact");
  };

        const workspaceHref = activeUser?.role === "admin" ? "/settings" : "/dashboard";

              return (
              <div className="min-h-screen w-full bg-[#F5F7FA] text-[#252B33] overflow-x-hidden">
                <Navbar
                  config={SITE_CONFIG}
                  activeUser={activeUser}
                  onGetQuoteClick={() => scrollToSection("contact")}
                />

                <main>
                  <HeroSection
                    businessName={SITE_CONFIG.businessName}
                    onExploreProducts={() => scrollToSection("products")}
                    onContactUs={() => scrollToSection("contact")}
                  />

                  <TrustHighlightsSection />

                    <ProductCategoriesSection onSelectCategory={handleSelectCategory} />

                  <FeaturedProductsSection
                    activeFilter={activeFilter}
                    onFilterChange={setActiveFilter}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    onEnquireProduct={handleEnquireProduct}
                  />

              <WhyChooseUsSection businessName={SITE_CONFIG.businessName} />

                  <BrandsSection onEnquireBrands={handleEnquireBrands} />

          <WhoWeServeSection />

            <CtaBannerSection
              config={SITE_CONFIG}
              onRequestQuote={() => scrollToSection("contact")}
              onTalkToUs={() => scrollToSection("contact")}
            />

        <AboutSection
          businessName={SITE_CONFIG.businessName}
          onContactClick={() => scrollToSection("contact")}
        />

        <ContactSection
          config={SITE_CONFIG}
          prefilledCategory={prefilledCategory}
          prefilledProductNote={prefilledProductNote}
        />
      </main>

        <StoreFooter
          config={SITE_CONFIG}
          isSignedIn={Boolean(activeUser)}
          workspaceHref={workspaceHref}
        />

      <FloatingActions
        config={SITE_CONFIG}
        onFallbackContact={() => scrollToSection("contact")}
      />
    </div >
  );
  }
