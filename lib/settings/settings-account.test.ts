import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ currentUser: vi.fn() }));

import { getSettingsAccount } from "@/lib/settings/settings-account";

describe("getSettingsAccount", () => {
  it("gives the name and email of whoever is signed in", async () => {
    await expect(
      getSettingsAccount(async () => ({
        fullName: " Stacy Teacher ",
        primaryEmailAddress: { emailAddress: "stacy@example.test" },
      }))
    ).resolves.toEqual({ name: "Stacy Teacher", email: "stacy@example.test" });
  });

  it("leaves out what the account does not have", async () => {
    const nothing = { name: "", email: "" };
    await expect(
      getSettingsAccount(async () => ({
        fullName: null,
        primaryEmailAddress: null,
      }))
    ).resolves.toEqual(nothing);
    await expect(getSettingsAccount(async () => null)).resolves.toEqual(nothing);
  });
});
