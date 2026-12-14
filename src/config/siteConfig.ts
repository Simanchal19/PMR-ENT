export interface ConfirmedBrand {
  id: string;
  name: string;
  category: string;
  logoUrl?: string;
}

export interface SocialLinksConfig {
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  youtube?: string;
}

export interface SiteContactConfig {
  siteUrl: string;
  businessName: string;
  shortName: string;
  tagline: string;
  phoneNumber: string;
  whatsappNumber: string;
  emailAddress: string;
  businessAddress: string;
  googleMapsUrl: string;
  googleMapsEmbedUrl: string;
  businessHours: string;
  socialLinks: SocialLinksConfig;
  enquiryEndpointConfigured: boolean;
}

/**
 * Central configurable business & storefront settings.
 * Configure via environment variables (NEXT_PUBLIC_*) in .env.local / Vercel,
 * or update these fields directly before production launch.
 * Unconfigured fields remain empty rather than inventing placeholder contact info.
 */
export const SITE_CONFIG: SiteContactConfig = {
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://www.shrisahusons.in",
  businessName:
    process.env.NEXT_PUBLIC_BUSINESS_NAME || "SHRI SAHU SONS",
  shortName: process.env.NEXT_PUBLIC_BUSINESS_SHORT_NAME || "SSS",
  tagline:
    process.env.NEXT_PUBLIC_BUSINESS_TAGLINE ||
    "Quality Materials. Reliable Supply. Strong Foundations.",
  phoneNumber: process.env.NEXT_PUBLIC_CONTACT_PHONE || "",
  whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "",
  emailAddress: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "",
  businessAddress: process.env.NEXT_PUBLIC_BUSINESS_ADDRESS || "",
  googleMapsUrl: process.env.NEXT_PUBLIC_GOOGLE_MAPS_URL || "",
  googleMapsEmbedUrl: process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_URL || "",
  businessHours: process.env.NEXT_PUBLIC_BUSINESS_HOURS || "",
  socialLinks: {
    facebook: process.env.NEXT_PUBLIC_SOCIAL_FACEBOOK || "",
    instagram: process.env.NEXT_PUBLIC_SOCIAL_INSTAGRAM || "",
    linkedin: process.env.NEXT_PUBLIC_SOCIAL_LINKEDIN || "",
    youtube: process.env.NEXT_PUBLIC_SOCIAL_YOUTUBE || "",
  },
  enquiryEndpointConfigured:
    process.env.NEXT_PUBLIC_ENQUIRY_BACKEND_ENABLED === "true",
};

/**
 * Add verified brand partners here once confirmed by the business.
 * Keep empty until brand authorizations and logos are officially verified.
 */
export const CONFIRMED_BRANDS: ConfirmedBrand[] = [];

export function formatWhatsAppUrl(rawNumber: string, message?: string): string | null {
  const digits = rawNumber.replace(/[^\d]/g, "");
  if (!digits) return null;
  const base = `https://wa.me/${digits}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

export function formatTelHref(rawNumber: string): string | null {
  const cleaned = rawNumber.replace(/[^\d+]/g, "");
  return cleaned ? `tel:${cleaned}` : null;
}
