"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Menu, X, Phone, ArrowRight, Lock } from "lucide-react";
import { SiteContactConfig, formatTelHref } from "@/config/siteConfig";
import { AuthUser } from "@/lib/types";

interface NavbarProps {
  config: SiteContactConfig;
  activeUser: AuthUser | null;
  onGetQuoteClick: () => void;
}

const NAV_LINKS = [
  { label: "Home", href: "#home" },
  { label: "About Us", href: "#about" },
  { label: "Products", href: "#products" },
  { label: "Categories", href: "#categories" },
  { label: "Our Brands", href: "#brands" },
  { label: "Contact Us", href: "#contact" },
];

export default function Navbar({ config, activeUser, onGetQuoteClick }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const telHref = formatTelHref(config.phoneNumber);
  const portalHref = activeUser
    ? activeUser.role === "admin"
      ? "/settings"
      : "/dashboard"
    : "/login";

  return (
    <header
      className={`sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md border-b transition-all duration-200 ${
        scrolled ? "border-slate-200 shadow-md" : "border-slate-100 shadow-xs"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
        {/* Brand Logo & Name */}
        <a href="#home" className="flex items-center gap-3 min-w-0 group">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-[#14283F] text-white font-extrabold text-sm flex items-center justify-center shrink-0 border-b-2 border-[#F28C28] shadow-xs group-hover:bg-[#1b3654] transition-colors">
            {config.shortName || "TPM"}
          </div>
          <div className="min-w-0">
            <div className="font-heading font-extrabold text-xs sm:text-sm lg:text-base tracking-tight text-[#14283F] uppercase truncate">
              {config.businessName}
            </div>
            <div className="text-[11px] text-[#77818D] font-medium hidden sm:block truncate">
              Building Materials &amp; Construction Supplies
            </div>
          </div>
        </a>

        {/* Desktop Nav Links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden xl:flex items-center gap-6 text-[13px] font-semibold text-[#252B33]"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="hover:text-[#F28C28] transition-colors whitespace-nowrap py-1"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          {telHref && (
            <a
              href={telHref}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#14283F] hover:bg-[#F5F7FA] transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-[#F28C28]" />
              <span>{config.phoneNumber}</span>
            </a>
          )}

          <Link
            href={portalHref}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#14283F] hover:border-[#14283F] hover:bg-[#F5F7FA] transition-colors"
            title={activeUser ? "Open ERP Workspace" : "Staff Portal Login"}
          >
            <Lock className="w-3.5 h-3.5 text-[#77818D]" />
            <span>{activeUser ? "ERP Workspace" : "Portal Login"}</span>
          </Link>

          <button
            type="button"
            onClick={onGetQuoteClick}
            className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-lg bg-[#F28C28] hover:bg-[#dc7b1a] text-white text-xs sm:text-sm font-bold shadow-sm transition-all cursor-pointer"
          >
            <span>Get a Quote</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            className="xl:hidden w-10 h-10 rounded-lg border border-slate-200 bg-white hover:bg-[#F5F7FA] text-[#14283F] flex items-center justify-center transition-colors"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Navigation Drawer */}
      {mobileOpen && (
        <div className="xl:hidden border-t border-slate-200 bg-white shadow-lg">
          <nav
            aria-label="Mobile Navigation"
            className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col gap-1"
          >
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2.5 rounded-lg text-sm font-semibold text-[#252B33] hover:bg-[#F5F7FA] hover:text-[#F28C28] transition-colors"
              >
                {item.label}
              </a>
            ))}

            <div className="pt-3 mt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
              {telHref && (
                <a
                  href={telHref}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-[#14283F]"
                >
                  <Phone className="w-3.5 h-3.5 text-[#F28C28]" />
                  <span>Call {config.phoneNumber}</span>
                </a>
              )}
              <Link
                href={portalHref}
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 text-xs font-bold text-[#14283F] hover:bg-[#F5F7FA]"
              >
                <Lock className="w-3.5 h-3.5 text-[#77818D]" />
                <span>{activeUser ? "Open ERP Workspace" : "Staff Portal Login"}</span>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
