import { defineConfig } from "vitest/config";

export default defineConfig({
  // JSX is transformed by esbuild using the "jsx" setting in tsconfig.json,
  // and the "@/*" alias is resolved from tsconfig paths, so no plugins are needed.
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    typecheck: {
      checker: "tsc",
      include: ["src/**/*.test-d.ts"],
    },
  },
});
