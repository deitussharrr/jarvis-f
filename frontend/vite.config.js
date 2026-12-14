import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  preview: {
    allowedHosts: [
      "jarvis.luxera.digital",
      "localhost",
    ],
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
