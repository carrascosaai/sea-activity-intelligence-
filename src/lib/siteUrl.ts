/**
 * URL pública estable del sitio (sin barra final), para la vista previa social,
 * el sitemap, robots.txt y los enlaces de los widgets. Nunca la de un deploy
 * concreto con hash aleatorio.
 *
 * Orden: SITE_URL (a mano) → dominio de producción de Vercel → BUILD_SITE_URL
 * (la `URL` que Netlify da al construir, copiada en next.config.ts porque en
 * ejecución puede no existir) → localhost.
 */
export const SITE_URL: string = (
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
  process.env.BUILD_SITE_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");
