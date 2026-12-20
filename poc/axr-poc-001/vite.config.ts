/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      allow: ["../.."]
    }
  },
  test: {
    environment: "jsdom",
    globals: true,
    testTimeout: 25000,
    setupFiles: ["./src/test/setup.ts"]
  }
});
