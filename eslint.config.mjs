import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const NO_OTHER_NETWORK_CALLS =
  "ClassTrace must never receive a readable draft. Send draft data only through lib/drafts/draft-transport.ts, and read the privacy contract in AGENTS.md before adding another network call.";
const NO_FORGED_SEAL =
  "Only lib/drafts/sealed-draft.ts can make a sealed value. Check one with isSealedDraft or isSealedPhoto.";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx}"],
    ignores: [
      "**/*.test.{ts,tsx}",
      "e2e/**",
      "lib/drafts/draft-transport.ts",
    ],
    rules: {
      "no-restricted-globals": [
        "error",
        ...["fetch", "XMLHttpRequest", "WebSocket", "EventSource"].map(
          (name) => ({ name, message: NO_OTHER_NETWORK_CALLS })
        ),
      ],
      "no-restricted-properties": [
        "error",
        ...["window", "globalThis", "self"].map((object) => ({
          object,
          property: "fetch",
          message: NO_OTHER_NETWORK_CALLS,
        })),
        { property: "sendBeacon", message: NO_OTHER_NETWORK_CALLS },
      ],
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}", "lib/drafts/sealed-draft.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "TSAsExpression TSTypeReference > Identifier[name=/^Sealed(Draft|Photo)$/]",
          message: NO_FORGED_SEAL,
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    ".agents/**",
    ".codex/**",
    ".cursor/**",
    ".impeccable/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
