import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import DataDeletionPage from "@/app/data-deletion/page";
import PrivacyPage from "@/app/privacy/page";
import SupportPage from "@/app/support/page";
import TermsPage from "@/app/terms/page";
import { CURRENT_BETA_AGREEMENT } from "@/lib/beta-agreement/beta-agreement-versions";
import { routes } from "@/lib/routes";

const session = vi.hoisted(() => vi.fn().mockResolvedValue({ userId: null }));
vi.mock("@clerk/nextjs/server", () => ({ auth: session }));
vi.mock("server-only", () => ({}));

describe("public trust and support pages", () => {
  it.each([PrivacyPage, SupportPage, TermsPage, DataDeletionPage])(
    "links back to the dashboard from the header and footer of %s",
    async (page) => {
      session.mockResolvedValueOnce({ userId: "teacher" });
      const markup = renderToStaticMarkup(await page());
      expect(markup.match(/href="\/app"/g)).toHaveLength(2);
      expect(markup).toContain("Dashboard");
      expect(markup).not.toContain('href="/sign-in"');
    }
  );

  it.each([
    ["privacy", PrivacyPage, CURRENT_BETA_AGREEMENT.privacyVersion],
    ["terms", TermsPage, CURRENT_BETA_AGREEMENT.termsVersion],
  ])(
    "states the fictional-only beta rule on the %s page and dates it to the accepted version",
    async (_name, page, version) => {
      const markup = renderToStaticMarkup(await page());

      expect(markup).toMatch(/made-up students and\s+made-up information/);
      expect(markup).toContain(
        new Date(`${version}T12:00:00Z`).toLocaleDateString("en-US", {
          dateStyle: "long",
          timeZone: "UTC",
        })
      );
    }
  );

  it("explains the raw-draft boundary and current privacy limits", async () => {
    const markup = renderToStaticMarkup(await PrivacyPage());

    expect(markup).toContain("Privacy, in plain language");
    expect(markup.indexOf("The short version")).toBeLessThan(
      markup.indexOf("does not claim FERPA compliance"),
    );
    expect(markup).toContain("note exactly as you typed it");
    expect(markup).toContain("each gets a separate draft with only the lines you");
    expect(markup).toMatch(/a photo only if you choose them for\s+it/);
    expect(markup).toContain("A draft lasts seven days from when you capture it");
    expect(markup).toContain("is not sent to ClassTrace");
    expect(markup).toContain("cannot recover a lost code");
    expect(markup).toContain("has not had an independent security review");
    expect(markup).not.toMatch(/midnight|session storage/i);
    expect(markup).toContain("does not claim FERPA compliance");
    expect(markup).toContain("backup-retention process is still being finalized");
    expect(markup).toContain('href="' + routes.dataDeletion + '"');
  });

  it("sets beta expectations without presenting ClassTrace as a system of record", async () => {
    const markup = renderToStaticMarkup(await TermsPage());

    expect(markup).toContain("ClassTrace beta terms");
    expect(markup).toContain("Teacher review remains required");
    expect(markup).toContain("not a district system of record");
    expect(markup).toContain('href="' + routes.privacy + '"');
  });

  it("routes support through the existing authenticated feedback form", async () => {
    const markup = renderToStaticMarkup(await SupportPage());

    expect(markup).toContain("Support for the ClassTrace beta");
    expect(markup).toContain("Do not include student names");
    expect(markup).toContain("If you can sign in");
    expect(markup).toContain("If you cannot sign in");
    expect(markup).toContain("contact the person who invited you");
    expect(markup).toContain('href="' + routes.settings + '"');
    expect(markup).toContain('href="' + routes.dataDeletion + '"');
    expect(markup).not.toContain("What helps us investigate");
  });

  it("describes full-account deletion and the narrow surviving audit", async () => {
    const markup = renderToStaticMarkup(await DataDeletionPage());

    expect(markup).toContain("Request account deletion");
    expect(markup).toContain("Delete my ClassTrace account");
    expect(markup).toContain("operator audit remains");
    expect(markup).toContain("separate Clerk sign-in account");
    expect(markup).toContain('href="' + routes.settings + '"');
  });

  it("keeps every trust destination reachable from the shared footer", async () => {
    const markup = renderToStaticMarkup(await PrivacyPage());

    for (const href of [
      routes.privacy,
      routes.terms,
      routes.support,
      routes.dataDeletion,
    ]) {
      expect(markup).toContain('href="' + href + '"');
    }
  });
});
