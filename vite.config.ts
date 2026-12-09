import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

const BASE = "/pomodoro/";

export default defineConfig({
  base: BASE,
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: true,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    strictPort: true,
  },
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      strategies: "generateSW",
      injectRegister: "auto",
      includeAssets: ["favicon.svg", "icons/pwa-192.png", "icons/pwa-512.png", "icons/maskable-192.png", "icons/maskable-512.png"],
      manifest: {
        id: BASE,
        name: "Pomodoro",
        short_name: "Pomodoro",
        description: "A calm Pomodoro timer with a progress ring, session tasks, and a quiet chime.",
        theme_color: "#f3f1ed",
        background_color: "#f3f1ed",
        display: "standalone",
        scope: BASE,
        start_url: BASE,
        lang: "en",
        icons: [
          { src: "icons/pwa-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        inlineWorkboxRuntime: true,
        navigateFallback: `${BASE}index.html`,
        navigateFallbackAllowlist: [/^\/pomodoro\//],
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff,woff2,webmanifest}"],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
