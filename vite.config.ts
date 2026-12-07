import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    // The library holds big PDFs and is watched by our own server instead.
    watch: { ignored: ["**/library/**", "**/.cache/**"] },
  },
});
