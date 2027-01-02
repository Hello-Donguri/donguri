import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // The SVG optimiser's native binding (a .node file per platform) —
  // loaded with Node's own require rather than bundled. See
  // lib/svg-trace.ts.
  serverExternalPackages: ["@neplex/vectorizer"],
  // Off while we track down the router re-requesting the course and daily
  // challenge pages in a loop (hundreds of identical ?_rsc= fetches) —
  // both load through "use cache: private", which partial prefetching
  // prefetches per user. Set back to true to re-enable.
  partialPrefetching: false,
  experimental: {
    serverActions: {
      // Admin forms upload images through Server Actions, validated at up to
      // 5MB (MAX_IMAGE_BYTES in lib/definitions.ts) — the 1MB default
      // rejected them before validation ran. The extra 1MB covers the rest
      // of the form and multipart overhead.
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
