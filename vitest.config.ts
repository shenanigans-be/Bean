import { defineConfig } from "vitest/config";

// One Vitest run covers every workspace: each folder in packages/* and apps/* is its
// own test project. The "source" condition makes workspace packages resolve to their
// TypeScript sources, so tests never need a build first. The Expo app will use Jest
// (jest-expo) for its components instead; see docs/TECHNICAL.md.
export default defineConfig({
  resolve: { conditions: ["source"] },
  ssr: { resolve: { conditions: ["source"] } },
  test: {
    projects: [
      {
        extends: true,
        test: { name: "shared", root: "packages/shared" },
      },
      {
        extends: true,
        test: { name: "backend", root: "apps/backend" },
      },
      "apps/frontend",
    ],
    coverage: {
      provider: "v8",
      include: ["apps/*/src/**", "packages/*/src/**"],
    },
  },
});
