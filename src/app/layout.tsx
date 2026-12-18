import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans, Cinzel, Playfair_Display } from "next/font/google";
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

const cinzel = Cinzel({
  subsets: ["latin"],
  variable: "--font-cinzel",
  weight: ["600", "700", "800", "900"],
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  weight: ["500", "600", "700", "800"],
  style: ["normal", "italic"],
  display: "swap",
});

const siteUrl = SITE_CONFIG.siteUrl.replace(/\/+$/, "");
const businessName = "SHRI SAHU SONS";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: `${businessName} | Best in Class Building Materials Integration`,
  description: `${businessName} — Smart Mart. The Best Brands, Dynamic Discounts. Best in Class Building Materials Integration.`,
  keywords: [
    "Shri Sahu Sons",
    "SHRI SAHU SONS",
    "Smart Mart",
    "Best in Class Building Materials Integration",
    "shrisahusons.in",
    "www.shrisahusons.in",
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
    title: `${businessName} — Smart Mart`,
    description: "Best in Class Building Materials Integration. The Best Brands, Dynamic Discounts.",
    url: siteUrl,
    siteName: businessName,
    type: "website",
    images: [
      {
        url: "/images/hero-architectural.jpg",
        alt: `${businessName} — Best in Class Building Materials Integration`,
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
    <html
      lang="en"
      className={`${inter.variable} ${plusJakarta.variable} ${cinzel.variable} ${playfair.variable} scroll-smooth`}
    >
      <body className="min-h-screen bg-[#081224] text-[#252B33] font-sans antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
