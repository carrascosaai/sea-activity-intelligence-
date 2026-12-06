import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // En Netlify, `URL` solo existe al construir; se copia aquí para que el
  // código de servidor (lib/siteUrl.ts) la conozca también en ejecución.
  env: { BUILD_SITE_URL: process.env.URL ?? "" },
};

export default nextConfig;
