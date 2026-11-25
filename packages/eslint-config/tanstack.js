import { createReactInternalConfig } from "./react-internal.js";

/** Config for Planeward apps (TanStack Start on Cloudflare): React rules plus build-output ignores. */
export default createReactInternalConfig({
  ignores: [
    "node_modules/**",
    "dist/**",
    ".output/**",
    ".tanstack/**",
    ".wrangler/**",
    "src/routeTree.gen.ts",
    "*.js",
    "*.mjs",
  ],
});
