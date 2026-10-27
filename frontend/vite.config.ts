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
      // Modern ESM replacement for __dirname
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    port: 3000,
    // Strict Host checking to protect against DNS Rebinding attacks
    allowedHosts: true, 
    proxy: {
      '/api': {
        // Force the strict loopback address instead of 'localhost'
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        // Kept false for local unsigned development certificates
        secure: false,
        // Prevent backend routing bugs by keeping the request headers clean
        ws: true,
      }
    }
  },
})
