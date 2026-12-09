import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";

// Jenkins supplies a commit/build identifier; manual Docker builds use their
// own fallback. Public assets retain their existing URLs.
const releaseId = process.env.HRIS_BUILD_ID;
if (releaseId && !/^[A-Za-z0-9_-]{1,100}$/.test(releaseId)) {
  throw new Error("Invalid HRIS_BUILD_ID");
}

// https://vite.dev/config/
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react(), tailwindcss()],

  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.js",
    globals: true,
    include: ["src/**/*.test.jsx"],
    exclude: ["**/node_modules/**", "**/.worktrees/**"],
  },

  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },

  build: {
    manifest: true,
    assetsDir: releaseId ? `assets/releases/${releaseId}` : "assets",
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules")) {
            if (
              id.includes("react/") ||
              id.includes("react-dom/") ||
              id.includes("react-router/") ||
              id.includes("react-router-dom/")
            ) {
              return "vendor-react";
            }
            if (id.includes("framer-motion")) {
              return "vendor-motion";
            }
            if (id.includes("lucide-react")) {
              return "vendor-icons";
            }
            if (
              id.includes("html2canvas") ||
              id.includes("dompurify") ||
              id.includes("canvas-confetti")
            ) {
              return "vendor-heavy";
            }
            if (id.includes("axios")) {
              return "vendor-axios";
            }
          }
        },
      },
    },
  },

  server: {
    watch: {
      // Detect changes reliably on Windows, network drives,
      // Docker volumes, WSL, and some synced folders.
      usePolling: true,
      interval: 100,
    },

    // Keep React Hot Module Replacement enabled.
    hmr: true,
  },
});
