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
    fileParallelism: false,
    testTimeout: 60000,
    setupFiles: ["./src/test/setup.ts"]
  }
});
