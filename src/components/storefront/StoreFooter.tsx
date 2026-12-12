import Link from "next/link";
import {
  Phone,
  Mail,
  MapPin,
  MessageCircle,
  ExternalLink,
  Lock,
} from "lucide-react";
import {
  SiteContactConfig,
  formatTelHref,
  formatWhatsAppUrl,
} from "@/config/siteConfig";
import { PRODUCT_CATEGORIES } from "@/data/storefrontCatalog";

interface StoreFooterProps {
  config: SiteContactConfig;
  isSignedIn: boolean;
  workspaceHref: string;
}

export default function StoreFooter({
  config,
  isSignedIn,
  workspaceHref,
}: StoreFooterProps) {
  const telHref = formatTelHref(config.phoneNumber);
  const waHref = formatWhatsAppUrl(
    config.whatsappNumber,
    `Hello ${config.businessName}, I have a product enquiry.`
  );

  const activeSocials = [
    { label: "Facebook", url: config.socialLinks.facebook },
    { label: "Instagram", url: config.socialLinks.instagram },
    { label: "LinkedIn", url: config.socialLinks.linkedin },
    { label: "YouTube", url: config.socialLinks.youtube },
  ].filter((s) => Boolean(s.url));

  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[#14283F] text-slate-300 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
        {/* Brand Column */}
        <div className="lg:col-span-4 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white text-[#14283F] font-extrabold text-sm flex items-center justify-center border-b-2 border-[#F28C28] shrink-0">
              {config.shortName || "TPM"}
            </div>
            <div>
              <div className="font-heading font-extrabold text-sm text-white uppercase tracking-tight">
                {config.businessName}
              </div>
              <div className="text-[11px] text-[#F28C28] font-semibold">
                Building Materials &amp; Construction Supplies
              </div>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-sm">
            Supplying essential electrical products, plumbing materials, iron &amp; steel, cement,
            hardware, and general building materials for residential and commercial projects.
          </p>

          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat on WhatsApp</span>
            </a>
          )}
        </div>

        {/* Quick Navigation */}
        <div className="lg:col-span-2 space-y-3">
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-white">
            Quick Links
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm">
            <li>
              <a href="#home" className="hover:text-[#F28C28] transition-colors">
                Home
              </a>
            </li>
            <li>
              <a href="#about" className="hover:text-[#F28C28] transition-colors">
                About Us
              </a>
            </li>
            <li>
              <a href="#products" className="hover:text-[#F28C28] transition-colors">
                Products
              </a>
            </li>
            <li>
              <a href="#categories" className="hover:text-[#F28C28] transition-colors">
                Categories
              </a>
            </li>
            <li>
              <a href="#brands" className="hover:text-[#F28C28] transition-colors">
                Our Brands
              </a>
            </li>
            <li>
              <a href="#contact" className="hover:text-[#F28C28] transition-colors">
                Contact Us
              </a>
            </li>
          </ul>
        </div>

        {/* Product Categories */}
        <div className="lg:col-span-3 space-y-3">
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-white">
            Product Categories
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm">
            {PRODUCT_CATEGORIES.map((cat) => (
              <li key={cat.id}>
                <a href="#categories" className="hover:text-[#F28C28] transition-colors">
                  {cat.title}
                </a>
              </li>
            ))}
          </ul>
        </div>

        {/* Contact & Portal */}
        <div className="lg:col-span-3 space-y-3">
          <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-white">
            Contact Details
          </h3>
          <ul className="space-y-2.5 text-xs sm:text-sm">
            {telHref && (
              <li className="flex items-start gap-2">
                <Phone className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
                <a href={telHref} className="hover:text-white transition-colors">
                  {config.phoneNumber}
                </a>
              </li>
            )}
            {config.emailAddress && (
              <li className="flex items-start gap-2">
                <Mail className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
                <a
                  href={`mailto:${config.emailAddress}`}
                  className="hover:text-white transition-colors break-all"
                >
                  {config.emailAddress}
                </a>
              </li>
            )}
            {config.businessAddress && (
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
                <span>{config.businessAddress}</span>
              </li>
            )}
            {!telHref && !config.emailAddress && !config.businessAddress && (
              <li className="text-xs text-slate-400 italic">
                Configure contact details in <code className="font-mono">src/config/siteConfig.ts</code>
              </li>
            )}
          </ul>

          {activeSocials.length > 0 && (
            <div className="pt-2 flex flex-wrap gap-2">
              {activeSocials.map((social) => (
                <a
                  key={social.label}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-xs text-white transition-colors"
                >
                  <span>{social.label}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          )}

          <div className="pt-3">
            <Link
              href={isSignedIn ? workspaceHref : "/login"}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
            >
              <Lock className="w-3.5 h-3.5 text-[#F28C28]" />
              <span>{isSignedIn ? "Open ERP Workspace" : "Staff ERP Portal Sign In"}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Bar */}
      <div className="border-t border-white/10 bg-[#0f1f31]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <p>
            &copy; {currentYear} {config.businessName}. All rights reserved.
          </p>
          <p>Quality Materials. Reliable Supply. Strong Foundations.</p>
        </div>
      </div>
    </footer>
  );
}
