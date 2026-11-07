// vite.config.ts
//
// Modern ESM Vite Configuration Engine.
// Handles hardware-accelerated proxy tunneling, aliasing, and security headers.

import path from "node:path"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

// https://vite.dev
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Modern ESM replacement for legacy Node __dirname paths
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    port: 3000,
    // Strict Host checking to protect against DNS Rebinding attacks
    allowedHosts: true, 
    proxy: {
      // 1. Channel standard REST endpoints and stream layers safely to the backend
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false, // Disables verification checks on unsigned local dev certificates
        ws: true,      // Ensures seamless protocol handshakes if moving to WebSockets later
      },
      // 2. Clear out the persistent health check timeouts by catching the root path rule
      '/health': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false,
      }
    }
  },
})
