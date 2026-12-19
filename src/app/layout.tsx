import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans, Cinzel, Playfair_Display } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/layout/AppShell";
import PwaRegistrar from "@/components/pwa/PwaRegistrar";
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

export const viewport: Viewport = {
  themeColor: "#081224",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: businessName,
  manifest: "/manifest.webmanifest",
  title: `${businessName} | Best in Class Building Materials Integrator`,
  description: `${businessName} — Smart Mart. The Best Brands, Dynamic Discounts. Best in Class Building Materials Integrator.`,
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: businessName,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  keywords: [
    "Shri Sahu Sons",
    "SHRI SAHU SONS",
    "Smart Mart",
    "Best in Class Building Materials Integrator",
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
    description: "Best in Class Building Materials Integrator. The Best Brands, Dynamic Discounts.",
    url: siteUrl,
    siteName: businessName,
    type: "website",
    images: [
      {
        url: "/images/hero-architectural.jpg",
        alt: `${businessName} — Best in Class Building Materials Integrator`,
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
        <PwaRegistrar />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
