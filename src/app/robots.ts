import type { MetadataRoute } from "next";

const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

// Cada página de aquí abajo se calcula en el momento y gasta CPU del plan
// gratuito de Vercel: los robots no deben recorrerlas (ver
// app/[actividad]/[ciudad]/page.tsx). Los de IA y SEO, que además no traen
// visitas, no deben entrar en ningún sitio (vercel.json los bloquea también).
const EXPENSIVE_PATHS = ["/api/", "/resultado", "/widget/", "/hoy?", "/mapa?", "/mejores-sitios?"];

/** Los que generan la vista previa al compartir un enlace: sí pueden abrir /resultado. */
const LINK_PREVIEW_BOTS = ["Twitterbot", "facebookexternalhit", "LinkedInBot", "WhatsApp", "TelegramBot"];

const BLOCKED_BOTS = [
  "GPTBot",
  "ClaudeBot",
  "anthropic-ai",
  "CCBot",
  "Google-Extended",
  "Applebot-Extended",
  "PerplexityBot",
  "Bytespider",
  "Amazonbot",
  "meta-externalagent",
  "cohere-ai",
  "Diffbot",
  "AhrefsBot",
  "SemrushBot",
  "MJ12bot",
  "DotBot",
  "PetalBot",
  "DataForSeoBot",
  "BLEXBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: EXPENSIVE_PATHS },
      { userAgent: LINK_PREVIEW_BOTS, allow: "/", disallow: "/api/" },
      { userAgent: BLOCKED_BOTS, disallow: "/" },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
