import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/layout/AppShell";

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

export const metadata: Metadata = {
  title:
    "THE PRAMOD MAHARAJ ENTERPRISES | Building Materials, Electrical, Plumbing, Iron & Cement",
  description:
    "THE PRAMOD MAHARAJ ENTERPRISES — Your trusted destination for quality building materials, electrical supplies, plumbing solutions, iron & steel, cement, hardware, and construction essentials.",
  keywords: [
    "THE PRAMOD MAHARAJ ENTERPRISES",
    "Building Materials",
    "Construction Supplies",
    "Electrical Products",
    "Plumbing Materials",
    "Iron and Steel",
    "TMT Bars",
    "Cement",
    "Hardware and Tools",
  ],
  openGraph: {
    title: "THE PRAMOD MAHARAJ ENTERPRISES — Building Materials & Construction Supplies",
    description:
      "Quality Materials. Reliable Supply. Strong Foundations. Explore electrical, plumbing, iron & steel, cement, hardware, and building supplies.",
    type: "website",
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
