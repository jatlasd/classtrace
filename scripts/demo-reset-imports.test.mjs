import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// These commands run in plain Node, which does not resolve the "@/" alias that
// Next.js and Vitest provide. Importing a script does not start its reset.
describe("demo reset scripts", () => {
  it.each(["reset-demo-workspace.mjs", "reset-local-demo-workspace.mjs"])(
    "loads %s without a bundler",
    (script) => {
      const url = new URL(`./${script}`, import.meta.url).href;

      expect(() =>
        execFileSync(
          process.execPath,
          [
            "--conditions=react-server",
            "--input-type=module",
            "--eval",
            `await import(${JSON.stringify(url)})`,
          ],
          { stdio: "pipe" }
        )
      ).not.toThrow();
    }
  );
});
