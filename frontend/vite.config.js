import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";
import { apiChatDevPlugin } from "./scripts/vite-api-chat-plugin.mjs";

export default defineConfig({
  plugins: [
    react(),
    apiChatDevPlugin(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicons/favicon.svg", "favicons/apple-touch-icon.svg"],
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{js,css,html,ico,svg,woff2}"],
        globIgnores: ["**/*-{cyrillic,greek,vietnamese}*.woff2"],
        navigateFallback: "/index.html",
        // Never SPA-fallback static docs/assets - an iframe of /resume.pdf was
        // getting index.html (X-Frame-Options: DENY) and showing a blank viewer.
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/resume\.pdf(?:$|\?)/i,
          /^\/resume-latex\.pdf(?:$|\?)/i,
          /^\/research-paper\.pdf(?:$|\?)/i,
          /^\/Images\//i,
          /^\/favicons\//i,
          /^\/videos\//i,
          /^\/assets\//i,
          /\.(?:pdf|xml|txt|json|png|jpe?g|webp|avif|mp4|webm|tex|svg|ico|woff2?)$/i,
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname === "/resume.pdf",
            handler: "NetworkFirst",
            options: {
              cacheName: "resume-pdf",
              expiration: { maxEntries: 1, maxAgeSeconds: 60 * 60 * 24 },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname === "/resume-latex.pdf",
            handler: "NetworkFirst",
            options: {
              cacheName: "resume-latex-pdf",
              expiration: { maxEntries: 1, maxAgeSeconds: 60 * 60 * 24 },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname === "/research-paper.pdf",
            handler: "NetworkFirst",
            options: {
              cacheName: "research-pdf",
              expiration: { maxEntries: 1, maxAgeSeconds: 60 * 60 * 24 },
            },
          },
        ],
      },
    }),
  ],
  base: "/",
  publicDir: "public",
  css: {
    preprocessorOptions: {
      scss: {
        api: "modern-compiler",
      },
    },
    // Enable CSS code splitting
    devSourcemap: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 3000,
    strictPort: false,
    open: true,
    hmr: process.env.VITE_HMR_CLIENT_PORT
      ? { clientPort: Number(process.env.VITE_HMR_CLIENT_PORT) }
      : undefined,
  },
  build: {
    outDir: "dist",
    sourcemap: false, // Disable sourcemaps in production for smaller bundle
    minify: "terser",
    cssCodeSplit: true, // Split CSS into chunks
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
        pure_funcs: ["console.log", "console.info", "console.debug"],
      },
    },
    rollupOptions: {
      output: {
        manualChunks: {
          "vendor-react": ["react", "react-dom", "react-router-dom"],
          "vendor-lenis": ["lenis"],
        },
      },
    },
    chunkSizeWarningLimit: 500, // Lower threshold to encourage smaller chunks
    // Reduce target for better tree-shaking
    target: "esnext",
    // Enable module preload polyfill
    modulePreload: {
      polyfill: true,
    },
    // Speed up builds by skipping compressed size reporting
    reportCompressedSize: false,
  },
  // Optimize deps
  optimizeDeps: {
    include: ["react", "react-dom", "react-router-dom", "framer-motion", "lenis"],
  },
});
