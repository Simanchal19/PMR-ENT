import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/layout/AppShell";
import { SITE_CONFIG } from "@/config/siteConfig";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

const siteUrl = SITE_CONFIG.siteUrl.replace(/\/+$/, "");
const businessName = SITE_CONFIG.businessName;

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: `${businessName} | Building Materials, Cement, Steel, Electrical & Plumbing`,
  description: `${businessName} (www.shrisahusons.in) — Trusted supplier of building materials, cement, iron & TMT steel rods, electrical products, plumbing materials, hardware, and construction essentials.`,
  keywords: [
    "Shri Sahu Sons",
    "shrisahusons.in",
    "www.shrisahusons.in",
    businessName,
    "Building Materials",
    "Construction Supplies",
    "Electrical Products",
    "Plumbing Materials",
    "Iron and Steel",
    "TMT Bars",
    "Cement",
    "Hardware and Tools",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
  openGraph: {
    title: `${businessName} — Building Materials & Construction Supplies`,
    description:
      "Quality Materials. Reliable Supply. Strong Foundations. Explore cement, iron & steel, electrical, plumbing, hardware, and building supplies.",
    url: siteUrl,
    siteName: businessName,
    type: "website",
    images: [
      {
        url: "/images/hero-construction.jpg",
        alt: `${businessName} — Building Materials & Construction Supplies`,
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakarta.variable} scroll-smooth`}>
      <body className="min-h-screen bg-[#F5F7FA] text-[#252B33] font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
