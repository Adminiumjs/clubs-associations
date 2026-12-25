import { adminiumApp } from "@adminiumjs/app-kit/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin, type UserConfig } from "vite";
import type { InlineConfig } from "vitest/node";

import { CARD_MESSAGES, DEMO_CARD } from "./src/demo/card.ts";
import { SURFACE_MESSAGES } from "./src/i18n/messages.ts";
import { APP_KEY, APP_LABEL_KEY, SURFACE_NAV } from "./src/surface-nav.ts";

/** The labels of the tables are Adminium's to show, in all languages. The made-up club reads the tables and shows none of them: 100 KiB nobody loads. */
const withoutLabels: Plugin = { name: "without-labels", apply: "build", load: (id) => (/\/translations\/manifest\/[\w-]+\.json$/.test(id.split("?")[0]!) ? "{}" : null) };

/*
 * The kit's plugin defines every build flag (one that is unset folds away too, so `src/surface.ts` keeps each side's code
 * out of the other's bundle), proxies `/api` to a local Adminium in development, and writes `surface.json` beside a side's
 * index from the same list the pages route by. A build for the website's demo address gets `demo.json`, what its card offers.
 */
const config: UserConfig & { test: InlineConfig } = {
  plugins: [withoutLabels, react(), adminiumApp({ emit: { surface: { appKey: APP_KEY, appLabelKey: APP_LABEL_KEY, nav: SURFACE_NAV, messages: SURFACE_MESSAGES }, demo: { ...DEMO_CARD, messages: CARD_MESSAGES } } })],
  test: { testTimeout: 30_000 },
  build: {
    rollupOptions: {
      // React and the icons change rarely: two files a browser keeps between releases.
      output: { manualChunks: { react: ["react", "react-dom", "react-dom/client"], icons: ["lucide-react"] } },
    },
  },
};

export default defineConfig(config);
