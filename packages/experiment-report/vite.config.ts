import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";
import manifest from "./package.json";

const dependencies = [...Object.keys(manifest.peerDependencies), ...Object.keys(manifest.dependencies)];
const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  publicDir: false,
  plugins: [vue()],
  build: {
    minify: false,
    cssMinify: false,
    sourcemap: true,
    lib: {
      entry: { index: source("./src/index.ts"), runtime: source("./src/runtime.ts") },
      formats: ["es"],
      fileName: (_format, name) => `${name}.js`
    },
    rollupOptions: {
      external: id => !id.endsWith(".css") && dependencies.some(name => id === name || id.startsWith(`${name}/`)),
      output: { chunkFileNames: "[name]-[hash].js" }
    }
  }
});
