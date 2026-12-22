import { defineConfig } from "vite";
import path from "path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
// Vite config for the TasksCare Consultant Desk.
// This is a standalone SPA (separate origin) — it does not import any
// React code from ../../src of the main TasksCare app.
export default defineConfig({
    base: process.env.VITE_BASE_PATH || "/",
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
    server: {
        host: "0.0.0.0",
        port: 5182,
        strictPort: true,
        allowedHosts: ["localhost", "127.0.0.1"],
    },
    build: {
        outDir: "dist",
        sourcemap: false,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (!id.includes("node_modules"))
                        return undefined;
                    if (id.includes("@supabase"))
                        return "vendor-supabase";
                    if (id.includes("@radix-ui"))
                        return "vendor-radix";
                    if (id.includes("react") || id.includes("scheduler"))
                        return "vendor-react";
                    return undefined;
                },
            },
        },
    },
});
