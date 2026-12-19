"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Phone, User, Lock, ExternalLink, Copy, Check, X, LayoutDashboard } from "lucide-react";
import {
  DEFAULT_HERO_BACKGROUND_URL,
  HomepageConfig,
  formatPhoneTelHref,
  formatWhatsAppHref,
} from "@/lib/homepageConfig";
import { getClientSession } from "@/lib/auth";
import { AuthUser } from "@/lib/types";

interface CorporateHomepageProps {
  config: HomepageConfig;
  isPreview?: boolean;
}

type SocialPlatformKey = "facebook" | "instagram" | "youtube";

function IntegratedBrandLockup({
  businessName,
  tagline,
}: {
  businessName: string;
  tagline: string;
}) {
  return (
    <div className="inline-flex flex-col items-center min-w-0 max-w-full">
      {/* Upper Lockup: Architectural Roof + Left Wall + Horizontal Rule + Business Name */}
      <div className="relative inline-flex items-end pl-[10px] sm:pl-[14px] lg:pl-[15px] pt-[27px] sm:pt-[39px] lg:pt-[42px] pb-[2px] min-w-0 max-w-full">
        <svg
          viewBox="0 0 120 68"
          className="pointer-events-none absolute left-0 top-0 w-[76px] h-[44px] sm:w-[112px] sm:h-[64px] lg:w-[120px] lg:h-[68px] drop-shadow-[0_2px_8px_rgba(212,175,55,0.28)]"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="sssLogoGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FCE9A6" />
              <stop offset="50%" stopColor="#D9AF43" />
              <stop offset="100%" stopColor="#A9781B" />
            </linearGradient>
          </defs>
          {/* Solid Chimney on Right Roof Slope */}
          <path d="M72 8H80V21L72 17V8Z" fill="url(#sssLogoGold)" />
          {/* Left Vertical Wall + Pitched Roof */}
          <path
            d="M4 66V33L50 4L104 33"
            stroke="url(#sssLogoGold)"
            strokeWidth="3.2"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          {/* 2x2 Window Tucked Under Roof Peak */}
          <rect x="43" y="15" width="5.5" height="5.5" fill="url(#sssLogoGold)" />
          <rect x="51.5" y="15" width="5.5" height="5.5" fill="url(#sssLogoGold)" />
          <rect x="43" y="23" width="5.5" height="5.5" fill="url(#sssLogoGold)" />
          <rect x="51.5" y="23" width="5.5" height="5.5" fill="url(#sssLogoGold)" />
        </svg>

        {/* Extending Horizontal Gold Rule from Right Roof Tip across Business Name */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[65px] sm:left-[96px] lg:left-[103px] right-0 top-[20px] sm:top-[30px] lg:top-[32px] h-[1px] sm:h-[1.5px] bg-gradient-to-r from-[#D9AF43] via-[#E8C466] to-[#C9982F]"
        />

        <span
          className="relative z-10 font-bold text-[15px] sm:text-[22px] lg:text-[25px] tracking-[0.05em] sm:tracking-[0.06em] uppercase leading-none truncate bg-gradient-to-b from-[#FCE9A6] via-[#E2B74B] to-[#B68324] bg-clip-text text-transparent"
          style={{ fontFamily: "var(--font-cinzel), serif" }}
        >
          {businessName}
        </span>
      </div>

      {/* Tagline with Flanking Gold Lines */}
      <div className="flex items-center justify-center gap-2 sm:gap-3 mt-1 sm:mt-1.5 max-w-full">
        <span className="hidden sm:block h-[1px] w-8 lg:w-12 bg-gradient-to-r from-transparent to-[#D9AF43] shrink-0" />
        <p
          className="text-[10px] sm:text-[13px] lg:text-[14px] text-[#F3EDE0] tracking-[0.02em] font-normal truncate"
          style={{ fontFamily: "var(--font-playfair), serif" }}
        >
          {tagline}
        </p>
        <span className="hidden sm:block h-[1px] w-8 lg:w-12 bg-gradient-to-l from-transparent to-[#D9AF43] shrink-0" />
      </div>
    </div>
  );
}

function CornerHouseEmblem() {
  return (
    <svg
      viewBox="0 0 36 36"
      className="w-4 h-4 sm:w-5 sm:h-5 text-[#E5BE5B]"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M5 17L18 6L31 17"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9 15.5V29H27V15.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15 29V21.5H21V29"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HighlightIcon({ id }: { id: "brands" | "discounts" | "service" }) {
  if (id === "brands") {
    return (
      <svg viewBox="0 0 48 48" className="w-6 h-6 sm:w-8 sm:h-8 xl:w-9 xl:h-9" fill="none" aria-hidden="true">
        <circle cx="24" cy="19" r="10.5" stroke="#E5BE5B" strokeWidth="2.4" />
        <path
          d="M24 12.8L25.9 16.7L30.2 17.3L27.1 20.3L27.8 24.6L24 22.6L20.2 24.6L20.9 20.3L17.8 17.3L22.1 16.7L24 12.8Z"
          fill="#E5BE5B"
        />
        <path
          d="M17.5 27.5L15 39L21 35.5L24 38.5L27 35.5L33 39L30.5 27.5"
          stroke="#E5BE5B"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (id === "discounts") {
    return (
      <svg viewBox="0 0 48 48" className="w-6 h-6 sm:w-8 sm:h-8 xl:w-9 xl:h-9" fill="none" aria-hidden="true">
        <path
          d="M24 7L27.8 9.6L32.4 9.2L34.4 13.4L38.6 15.4L38.2 20L40.8 23.8L38.2 27.6L38.6 32.2L34.4 34.2L32.4 38.4L27.8 38L24 40.6L20.2 38L15.6 38.4L13.6 34.2L9.4 32.2L9.8 27.6L7.2 23.8L9.8 20L9.4 15.4L13.6 13.4L15.6 9.2L20.2 9.6L24 7Z"
          fill="#E5BE5B"
        />
        <circle cx="19.5" cy="19.5" r="2.2" fill="#0B1526" />
        <circle cx="28.5" cy="28.5" r="2.2" fill="#0B1526" />
        <path d="M29 18L19 30" stroke="#0B1526" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 48 48" className="w-6 h-6 sm:w-8 sm:h-8 xl:w-9 xl:h-9" fill="none" aria-hidden="true">
      <path
        d="M36.5 18.5C34.2 12.9 28.7 9.5 22.6 10.1C15.5 10.8 10 16.9 10 24C10 31.7 16.3 38 24 38C30.4 38 35.8 33.6 37.4 27.7"
        stroke="#E5BE5B"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M38.5 12V19.5H31"
        stroke="#E5BE5B"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24 16.5V24.5L29.5 27.5"
        stroke="#E5BE5B"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 sm:w-[18px] sm:h-[18px] fill-current" aria-hidden="true">
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.26-1.38c1.45.79 3.08 1.21 4.78 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.08c-.24.68-1.41 1.31-1.95 1.39-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.91-1.25-4.81-4.18-4.96-4.38-.15-.19-1.18-1.57-1.18-3s.75-2.13 1.01-2.42c.26-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.51.24.59.82 2.02.89 2.17.07.15.12.32.02.51-.1.19-.15.32-.29.49-.15.17-.3.38-.43.51-.14.15-.29.31-.12.61.17.3.76 1.25 1.63 2.03 1.12 1 2.07 1.31 2.37 1.46.3.15.47.12.65-.07.17-.2.74-.86.94-1.16.2-.29.4-.24.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.34.07.12.07.7-.17 1.38z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#1877F2] text-white inline-flex items-center justify-center shrink-0 shadow-xs">
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" aria-hidden="true">
        <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.1v2.1H7.6v3h2.6V21h3.3z" />
      </svg>
    </span>
  );
}

function InstagramIcon() {
  return (
    <span
      className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg text-white inline-flex items-center justify-center shrink-0 shadow-xs"
      style={{
        background:
          "radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)",
      }}
    >
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" rx="4.5" stroke="white" strokeWidth="2" />
        <circle cx="12" cy="12" r="3.6" stroke="white" strokeWidth="2" />
        <circle cx="16.8" cy="7.2" r="1.1" fill="white" />
      </svg>
    </span>
  );
}

function YouTubeIcon() {
  return (
    <span className="w-7 h-5 sm:w-8 sm:h-6 rounded-md bg-[#FF0000] text-white inline-flex items-center justify-center shrink-0 shadow-xs">
      <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" aria-hidden="true">
        <path d="M9.5 7.5v9l7-4.5-7-4.5z" />
      </svg>
    </span>
  );
}

function getPlatformSearchUrl(platform: SocialPlatformKey, label: string): string {
  const q = encodeURIComponent(label.trim());
  if (platform === "facebook") {
    return `https://www.facebook.com/search/top?q=${q}`;
  }
  if (platform === "youtube") {
    return `https://www.youtube.com/results?search_query=${q}`;
  }
  return `https://www.instagram.com/`;
}

export default function CorporateHomepage({ config, isPreview = false }: CorporateHomepageProps) {
  const telHref = formatPhoneTelHref(config.contactPhone);
  const whatsappNumber = config.whatsappPhone || "7064511922";
  const waHref = formatWhatsAppHref(
    whatsappNumber,
    `Hello ${config.businessName}, I would like to enquire about building materials.`
  );
  const bgSrc = config.backgroundImageUrl || DEFAULT_HERO_BACKGROUND_URL;

  const [activeUser, setActiveUser] = useState<AuthUser | null>(null);
  const [activeSocialInfo, setActiveSocialInfo] = useState<{
    key: SocialPlatformKey;
    platformName: string;
    label: string;
    searchUrl: string;
  } | null>(null);
  const [copiedHandle, setCopiedHandle] = useState(false);
  const footerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isPreview) return;
    const session = getClientSession();
    if (session?.user) {
      setActiveUser(session.user);
    }
  }, [isPreview]);

  useEffect(() => {
    if (!activeSocialInfo) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (footerRef.current && !footerRef.current.contains(e.target as Node)) {
        setActiveSocialInfo(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [activeSocialInfo]);

  const viewportClasses = isPreview
    ? "min-h-[900px] h-[900px] overflow-hidden"
    : "min-h-screen lg:min-h-dvh lg:[@media(min-height:760px)]:h-dvh lg:[@media(min-height:760px)]:overflow-hidden";

  const portalHref = activeUser
    ? activeUser.role === "owner" || activeUser.role === "admin"
      ? "/admin"
      : "/dashboard"
    : "/login";

  const portalLabel = activeUser
    ? activeUser.role === "owner" || activeUser.role === "admin"
      ? "Admin Panel"
      : "Workspace"
    : "Login";

  const socialItems: {
    key: SocialPlatformKey;
    platformName: string;
    label: string;
    url: string;
    icon: React.ReactNode;
  }[] = [
    {
      key: "facebook",
      platformName: "Facebook",
      label: config.social.facebookLabel,
      url: config.social.facebookUrl,
      icon: <FacebookIcon />,
    },
    {
      key: "instagram",
      platformName: "Instagram",
      label: config.social.instagramLabel,
      url: config.social.instagramUrl,
      icon: <InstagramIcon />,
    },
    {
      key: "youtube",
      platformName: "YouTube",
      label: config.social.youtubeLabel,
      url: config.social.youtubeUrl,
      icon: <YouTubeIcon />,
    },
  ];

  const handleCopySocialHandle = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedHandle(true);
      setTimeout(() => setCopiedHandle(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      id="top"
      className={`relative w-full ${viewportClasses} bg-[#081224] text-white flex flex-col justify-between overflow-x-hidden select-none`}
    >
      {/* Background Architectural Image + Navy/Charcoal Readability Layers */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={bgSrc}
          alt={`${config.businessName} Architectural Backdrop`}
          className="w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(90deg, rgba(7, 16, 33, 0.90) 0%, rgba(8, 18, 36, 0.72) 48%, rgba(8, 17, 32, 0.45) 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(7, 14, 28, 0.74) 0%, rgba(7, 14, 28, 0.14) 35%, rgba(7, 12, 22, 0.35) 75%, rgba(6, 10, 18, 0.90) 100%)",
          }}
        />
      </div>

      {/* Subtle Corner Metallic Gold Ribbon Accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-20 h-20 sm:w-32 sm:h-32 z-10 opacity-90"
        style={{
          background:
            "linear-gradient(135deg, #F6E096 0%, #C9982F 24%, rgba(201,152,47,0) 24.5%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-28 h-28 sm:w-44 sm:h-44 z-10 opacity-45"
        style={{
          background:
            "linear-gradient(135deg, transparent 22%, #D4AF37 22.4%, #D4AF37 25%, transparent 25.4%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 w-24 h-24 sm:w-36 sm:h-36 z-10 opacity-85"
        style={{
          background:
            "linear-gradient(315deg, #E8C466 0%, #B38122 20%, rgba(179,129,34,0) 20.5%)",
        }}
      />

      {/* ================================================================= */}
      {/* SECTION 1: HEADER                                                 */}
      {/* ================================================================= */}
      <header className="relative z-20 w-full max-w-[1380px] mx-auto px-4 sm:px-8 lg:px-12 pt-3.5 sm:pt-5 pb-2 shrink-0">
        <div className="flex items-center justify-between gap-2.5 sm:gap-4 border-b border-[#C9A23F]/30 pb-3">
          {/* Left: Business Logo & Identity */}
          <Link
            href={isPreview ? "#top" : "/"}
            onClick={(e) => {
              if (isPreview) e.preventDefault();
            }}
            className="flex items-center gap-2.5 sm:gap-4 min-w-0 max-w-full group"
          >
            {config.logoUrl ? (
              <>
                <div className="h-9 sm:h-12 max-w-[100px] sm:max-w-[140px] flex items-center justify-center shrink-0 rounded-lg bg-[#0D1A30]/75 border border-[#D4AF37]/40 px-1.5 sm:px-2 py-1 shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={config.logoUrl}
                    alt={`${config.businessName} Logo`}
                    className="max-h-7 sm:max-h-10 w-auto object-contain"
                  />
                </div>
                <div className="inline-flex flex-col items-center text-center min-w-0 max-w-full">
                  <div
                    className="w-full font-bold text-sm sm:text-xl lg:text-[22px] tracking-[0.08em] sm:tracking-[0.14em] uppercase leading-tight truncate bg-gradient-to-b from-[#FCE9A6] via-[#E2B74B] to-[#B68324] bg-clip-text text-transparent text-center"
                    style={{ fontFamily: "var(--font-cinzel), serif" }}
                  >
                    {config.businessName}
                  </div>
                  <div className="flex items-center justify-center gap-2 mt-0.5 max-w-full">
                    <span className="hidden sm:block h-[1px] w-6 bg-gradient-to-r from-transparent to-[#C9A23F]/80 shrink-0" />
                    <p
                      className="text-[10px] sm:text-xs text-[#F3EDE0] tracking-[0.02em] font-normal truncate"
                      style={{ fontFamily: "var(--font-playfair), serif" }}
                    >
                      {config.tagline}
                    </p>
                    <span className="hidden sm:block h-[1px] w-6 bg-gradient-to-l from-transparent to-[#C9A23F]/80 shrink-0" />
                  </div>
                </div>
              </>
            ) : (
              <IntegratedBrandLockup
                businessName={config.businessName}
                tagline={config.tagline}
              />
            )}
          </Link>

          {/* Right: Responsive Home Button & Login Button */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <Link
              href={isPreview ? "#top" : "/"}
              onClick={(e) => {
                if (isPreview) {
                  e.preventDefault();
                } else if (typeof window !== "undefined") {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              aria-label="Home"
              title="Home"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl bg-[#0D1A30]/85 hover:bg-[#16294B] border border-[#D4AF37]/45 hover:border-[#F3D37A] text-[#F7F1E3] hover:text-[#FCE79C] text-xs font-semibold transition-all shadow-xs active:scale-95"
            >
              <CornerHouseEmblem />
              <span className="hidden md:inline">Home</span>
            </Link>

            <Link
              href={isPreview ? "#top" : portalHref}
              onClick={(e) => {
                if (isPreview) e.preventDefault();
              }}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 sm:px-4 rounded-xl bg-gradient-to-r from-[#D4AF37]/20 to-[#B68324]/25 hover:from-[#D4AF37]/35 hover:to-[#B68324]/40 border border-[#D4AF37]/65 hover:border-[#FCE79C] text-[#FCE79C] text-xs font-bold tracking-wide transition-all shadow-sm active:scale-95"
            >
              {activeUser ? (
                <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{portalLabel}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/* SECTIONS 2, 3, 4: TWO-COLUMN MAIN CONTENT                         */}
      {/* ================================================================= */}
      <main className="relative z-20 flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-8 lg:px-12 py-4 sm:py-6 lg:py-3 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-10 items-center">
          {/* LEFT COLUMN: MAIN HERO + THREE HIGHLIGHTS */}
          <div className="lg:col-span-7 flex flex-col items-center lg:items-start justify-center">
            <div className="w-full max-w-[660px] flex flex-col items-center text-center space-y-5 sm:space-y-6 lg:space-y-5">
              {/* SECTION 2: MAIN HERO AREA */}
              <section
                aria-label="Main Hero"
                className="w-full space-y-3 sm:space-y-4 lg:space-y-3.5 flex flex-col items-center text-center"
              >
                <h1
                  className="w-full font-extrabold uppercase tracking-[0.05em] sm:tracking-[0.06em] leading-[1.06] text-[28px] sm:text-5xl lg:text-[48px] xl:text-[58px] bg-gradient-to-b from-[#FFF0B8] via-[#E5B84B] to-[#AD791C] bg-clip-text text-transparent drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)]"
                  style={{ fontFamily: "var(--font-cinzel), serif" }}
                >
                  {config.heroTitle}
                </h1>

                {/* Proposition: Smart Mart */}
                <div className="w-full flex items-center justify-center gap-3 sm:gap-5">
                  <span className="h-[2px] w-10 sm:w-20 bg-gradient-to-r from-transparent via-[#D4AF37] to-[#F3D37A] rounded-full" />
                  <p
                    className="text-2xl sm:text-4xl lg:text-[40px] xl:text-[46px] font-semibold italic text-white tracking-wide leading-none drop-shadow-[0_3px_14px_rgba(0,0,0,0.7)]"
                    style={{ fontFamily: "var(--font-playfair), serif" }}
                  >
                    {config.proposition}
                  </p>
                  <span className="h-[2px] w-10 sm:w-20 bg-gradient-to-l from-transparent via-[#D4AF37] to-[#F3D37A] rounded-full" />
                </div>

                {/* USP Ribbon Banner (hidden on mobile) */}
                <div className="hidden sm:flex pt-1 w-full justify-center">
                  <div
                    className="relative inline-flex items-center justify-center w-full max-w-[580px] px-5 sm:px-10 py-2.5 sm:py-3 rounded-sm shadow-[0_12px_32px_rgba(0,0,0,0.5)] border border-[#F8E49D]/60"
                    style={{
                      background:
                        "linear-gradient(90deg, #B98722 0%, #E7C25D 25%, #F4D87F 50%, #E7C25D 75%, #B98722 100%)",
                    }}
                  >
                    <span
                      className="text-sm sm:text-xl lg:text-[21px] xl:text-[24px] font-bold italic text-[#0F172A] tracking-wide text-center"
                      style={{ fontFamily: "var(--font-playfair), serif" }}
                    >
                      {config.usp}
                    </span>
                  </div>
                </div>
              </section>

              {/* SECTION 3: BUSINESS HIGHLIGHTS (3 HORIZONTAL HIGHLIGHTS) */}
              <section aria-label="Business Highlights" className="w-full pt-1 sm:pt-2 lg:pt-3">
                <div className="grid grid-cols-3 gap-2 sm:gap-0 w-full max-w-[600px] mx-auto">
                  {config.highlights.map((item, idx) => (
                    <div
                      key={item.id}
                      className={`flex flex-col items-center justify-start text-center px-1.5 sm:px-3 py-1.5 sm:py-2 transition-transform duration-300 hover:-translate-y-0.5 ${
                        idx > 0 ? "border-l border-[#D4AF37]/35 sm:border-[#D4AF37]/45" : ""
                      }`}
                    >
                      <div className="hidden sm:flex w-12 h-12 sm:w-16 sm:h-16 xl:w-[70px] xl:h-[70px] rounded-full bg-[#091426]/90 border-2 border-[#D4AF37] shadow-[0_0_24px_rgba(212,175,55,0.22)] items-center justify-center mb-2">
                        <HighlightIcon id={item.id} />
                      </div>
                      <span
                        className="text-xs sm:text-[15px] xl:text-base font-semibold text-[#F7F1E3] tracking-wide leading-snug"
                        style={{ fontFamily: "var(--font-playfair), serif" }}
                      >
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>

          {/* RIGHT COLUMN: SECTION 4 - PRINCIPAL PROPRIETOR PROFILE CARD */}
          <div className="lg:col-span-5 flex justify-center">
            <aside
              aria-label="Principal Proprietor Profile"
              className="w-full max-w-[320px] sm:max-w-[390px] lg:max-w-[385px] xl:max-w-[440px] rounded-[20px] p-[3px] shadow-[0_26px_64px_rgba(0,0,0,0.72)] transition-transform duration-300 hover:-translate-y-0.5"
              style={{
                background:
                  "linear-gradient(155deg, #FCE79C 0%, #C6952D 45%, #8D6517 75%, #E7C35F 100%)",
              }}
            >
              <div className="rounded-[17px] overflow-hidden bg-gradient-to-b from-[#FAF5E9] via-[#F5EEDB] to-[#EDE2C9] border border-[#8E6718]/30 flex flex-col items-center text-center">
                {/* 4:3 Portrait Frame (keeps full photo & text visible with seamless ambient fill) */}
                <div className="w-full aspect-[4/3] overflow-hidden bg-[#D9F0FF] flex items-center justify-center relative">
                  {config.proprietorPhotoUrl ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={config.proprietorPhotoUrl}
                        alt=""
                        aria-hidden="true"
                        className="absolute inset-0 w-full h-full object-cover scale-110 blur-lg opacity-85 pointer-events-none"
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={config.proprietorPhotoUrl}
                        alt={config.proprietorName || "Principal Proprietor"}
                        className="relative z-10 w-full h-full object-contain"
                      />
                    </>
                  ) : (
                    <div className="flex flex-col items-center justify-center text-[#7A6642]/75 px-4 bg-[#FAF5E9] w-full h-full">
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#C9A23F]/18 border border-[#C9A23F]/40 flex items-center justify-center mb-2">
                        <User className="w-8 h-8 sm:w-10 sm:h-10 text-[#8F6D29]/75" />
                      </div>
                      <span className="text-[10px] sm:text-[11px] uppercase tracking-[0.16em] font-semibold text-[#7A6642]/80">
                        Principal Proprietor
                      </span>
                    </div>
                  )}
                </div>

                {/* Proprietor Name (only displayed when entered by owner) & Credentials */}
                <div className="w-full py-3 sm:py-3.5 px-4 space-y-1.5 border-t border-[#8E6718]/25">
                  {config.proprietorName && (
                    <div
                      className="text-base sm:text-lg font-bold text-[#111827] tracking-tight leading-snug"
                      style={{ fontFamily: "var(--font-playfair), serif" }}
                    >
                      {config.proprietorName}
                    </div>
                  )}

                  {config.proprietorCredentialsHeading && (
                    <div
                      className="text-xs sm:text-[13px] font-bold uppercase tracking-[0.12em] text-[#8D6517]"
                      style={{ fontFamily: "var(--font-playfair), serif" }}
                    >
                      {config.proprietorCredentialsHeading}
                    </div>
                  )}

                  <div className="w-4/5 mx-auto h-[1.5px] bg-gradient-to-r from-transparent via-[#C6952D] to-transparent" />

                  <div
                    className="text-sm sm:text-base font-bold text-[#141A24] tracking-[0.04em]"
                    style={{ fontFamily: "var(--font-playfair), serif" }}
                  >
                    {config.proprietorCredentials}
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </main>

      {/* ================================================================= */}
      {/* SECTION 5: CONTACT & SOCIAL MEDIA FOOTER STRIP                    */}
      {/* ================================================================= */}
      <footer
        ref={footerRef}
        className="relative z-30 w-full max-w-[1380px] mx-auto px-4 sm:px-8 lg:px-12 pb-4 sm:pb-5 pt-2 shrink-0"
      >
        {/* Popover when clicking a social handle whose exact URL has not been set yet */}
        {activeSocialInfo && (
          <div className="mb-2.5 flex justify-center md:justify-end">
            <div className="bg-[#0B1526]/95 backdrop-blur-lg border border-[#D4AF37]/60 rounded-2xl px-4 py-3 shadow-2xl max-w-sm w-full flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider font-bold text-[#E5C15C]">
                  {activeSocialInfo.platformName}
                </div>
                <div className="font-bold text-white text-sm truncate">
                  {activeSocialInfo.label}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopySocialHandle(activeSocialInfo.label)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#F7F1E3] font-semibold transition-colors"
                >
                  {copiedHandle ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <a
                  href={activeSocialInfo.searchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5BE5B] text-[#081224] font-bold transition-colors"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setActiveSocialInfo(null)}
                  aria-label="Close"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="w-full rounded-2xl lg:rounded-full bg-[#090F1A]/92 backdrop-blur-md border border-[#C9A23F]/60 shadow-[0_14px_40px_rgba(0,0,0,0.65)] px-4 sm:px-7 py-2.5 sm:py-3 flex flex-col md:flex-row items-center justify-between gap-2.5 md:gap-4">
          {/* WhatsApp & Phone Number */}
          <div className="flex items-center justify-center gap-2.5 sm:gap-3 shrink-0">
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (isPreview) e.preventDefault();
                }}
                aria-label={`Chat on WhatsApp (${whatsappNumber})`}
                title={`WhatsApp ${whatsappNumber}`}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white flex items-center justify-center shadow-sm hover:scale-105 transition-all"
              >
                <WhatsAppIcon />
              </a>
            )}
            {telHref ? (
              <a
                href={telHref}
                className="inline-flex items-center gap-2.5 group text-[#F7F1E3] hover:text-[#FCE79C] transition-colors py-0.5"
                aria-label={`Call ${config.contactPhone}`}
              >
                <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-[#F3D37A] to-[#B68324] text-[#0B1424] flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                  <Phone className="w-4 h-4 fill-current" />
                </span>
                <span className="text-base sm:text-xl font-bold tracking-[0.06em] tabular-nums">
                  {config.contactPhone}
                </span>
              </a>
            ) : (
              <div className="inline-flex items-center gap-2.5 text-[#F7F1E3]">
                <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-[#F3D37A] to-[#B68324] text-[#0B1424] flex items-center justify-center shadow-sm">
                  <Phone className="w-4 h-4 fill-current" />
                </span>
                <span className="text-base sm:text-xl font-bold tracking-[0.06em] tabular-nums">
                  {config.contactPhone}
                </span>
              </div>
            )}
          </div>

          {/* Clickable Social Media Items */}
          <div className="flex flex-wrap items-center justify-center md:justify-end gap-x-4 gap-y-1.5 sm:gap-x-6 lg:gap-x-7">
            {socialItems.map((item) => {
              const content = (
                <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#EFE9DA] group-hover:text-[#FCE79C] transition-colors">
                  {item.icon}
                  <span className="group-hover:underline underline-offset-4">{item.label}</span>
                </span>
              );

              return (
                <div
                  key={item.key}
                  className="flex items-center md:pl-6 lg:pl-7 md:border-l md:border-[#C9A23F]/40"
                >
                  {item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex items-center py-1 cursor-pointer"
                    >
                      {content}
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (isPreview) return;
                        setCopiedHandle(false);
                        setActiveSocialInfo((prev) =>
                          prev?.key === item.key
                            ? null
                            : {
                                key: item.key,
                                platformName: item.platformName,
                                label: item.label,
                                searchUrl: getPlatformSearchUrl(item.key, item.label),
                              }
                        );
                      }}
                      className="group inline-flex items-center py-1 cursor-pointer"
                      aria-label={`${item.platformName}: ${item.label}`}
                    >
                      {content}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </footer>
    </div>
  );
}
