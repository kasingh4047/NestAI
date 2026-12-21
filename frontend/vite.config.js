import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: Number(env.VITE_DEV_PORT || 5175),
      strictPort: true,
      // Forwards /api calls to the Spring Boot backend once it exists (Phase 2+).
      proxy: {
        "/api": env.VITE_BACKEND_URL || "http://localhost:8080",
      },
    },
  };
});
