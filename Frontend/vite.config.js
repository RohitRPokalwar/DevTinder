import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:7777",
        changeOrigin: true,
      },
      // Chat (Socket.io) connects on the same address as the page in development
      "/socket.io": {
        target: "http://localhost:7777",
        changeOrigin: true,
        ws: true,
      },
    },
  },
});