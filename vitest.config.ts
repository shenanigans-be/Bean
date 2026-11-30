import { defineConfig } from "vitest/config";

// One Vitest run covers every workspace: each folder in apps/* (and packages/* later)
// is its own test project. The Expo app will use Jest (jest-expo) for its components
// instead; see docs/TECHNICAL.md.
export default defineConfig({
  test: {
    projects: ["apps/*"],
    coverage: {
      provider: "v8",
      include: ["apps/*/src/**"],
    },
  },
});
