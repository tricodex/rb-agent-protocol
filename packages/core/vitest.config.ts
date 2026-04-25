import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    alias: {
      "@rb-agent-protocol/ontology": new URL("../ontology/src/index.ts", import.meta.url).pathname
    }
  }
});
