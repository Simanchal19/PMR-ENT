import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/config/siteConfig";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = SITE_CONFIG.siteUrl.replace(/\/+$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/images/"],
        disallow: [
          "/admin",
          "/dashboard",
          "/login",
          "/owner-login",
          "/manager-login",
          "/admin-login",
          "/settings",
          "/sales",
          "/purchases",
          "/customers",
          "/suppliers",
          "/payments",
          "/supplier-payments",
          "/returns",
          "/purchase-returns",
          "/inventory",
          "/cash-flow",
          "/reports",
          "/daily-records",
          "/sales-summary",
          "/purchase-summary",
          "/estimate",
          "/import",
          "/information",
          "/api/",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
