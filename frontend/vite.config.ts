// this file in frontend/ allow us to use the hot reload of Vite and docker
/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const proxy = {
  "/auth": { target: "http://backend:3000", changeOrigin: true },
  "/users": { target: "http://backend:3000", changeOrigin: true },
  "/friends": { target: "http://backend:3000", changeOrigin: true },
  "/chat": { target: "http://backend:3000", changeOrigin: true },
  "/replay": { target: "http://backend:3000", changeOrigin: true },
  "/socket.io": { target: "http://backend:3000", ws: true },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    watch: {
      usePolling: true,
    },
    proxy,
  },
  preview: {
    host: "0.0.0.0",
    port: 5173,
    proxy,
  },
  test: {
    exclude: ["**/node_modules/**", "**/dist/**", "**/tests/**"],
  },
});
