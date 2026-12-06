// @ts-check
import { defineConfig } from "astro/config";
import preact from "@astrojs/preact";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://agentik.co.in",
  trailingSlash: "ignore",
  redirects: { "/work/ai-authoring-agent": "/work/grounded-spec-agent" },
  integrations: [preact({ compat: false }), sitemap()],
  build: { inlineStylesheets: "auto" },
  compressHTML: true,
  prefetch: false,
  vite: {
    build: { cssMinify: true },
  },
});
