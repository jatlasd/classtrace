import { expect, test, type Locator, type Page } from "@playwright/test";

/** Answers draft sync here, so tests share no drafts and leave none behind. */
async function openCaptureWithoutDrafts(page: Page): Promise<void> {
  let keyId: string | null = null;
  await page.route("**/app/drafts", async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      return route.fulfill({
        json: { keyId, drafts: [], ended: [], photoIds: [] },
      });
    }
    if (request.method() === "POST") {
      keyId = request.postDataJSON().to;
      return route.fulfill({ json: { keyId } });
    }
    if (request.method() === "DELETE") {
      return route.fulfill({ json: { status: "ended", as: "discarded" } });
    }
    const { revision, ageMs } = request.postDataJSON();
    return route.fulfill({
      json: {
        status: "saved",
        revision: revision + 1,
        expiresAt: Date.now() - ageMs + 7 * 24 * 60 * 60_000,
      },
    });
  });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("What happened?")).toBeVisible({
    timeout: 30_000,
  });
}

async function captureDraft(page: Page, text: string): Promise<void> {
  const composer = page.getByLabel("What happened?");
  await composer.fill(text);
  const captureButton = page
    .getByRole("region", { name: "Capture desk" })
    .getByRole("button", { name: /^Save (draft|\d+ drafts)$/ });
  await expect(captureButton).toBeEnabled();
  await captureButton.click();
  await expect(page.getByRole("button", { name: /Drafts to review/ })).toBeVisible();
}

async function expectVisibleFocusInsideDialog(
  dialog: Locator
): Promise<void> {
  // Chromium stops matching :focus while a date input's calendar button has
  // focus, so this reads the active element instead.
  await expect
    .poll(() =>
      dialog.evaluate((dialogElement) => {
        const active = document.activeElement;
        return Boolean(
          active &&
            active !== dialogElement &&
            dialogElement.contains(active) &&
            active.checkVisibility({ visibilityProperty: true }) &&
            !active.closest("[hidden], [aria-hidden='true']")
        );
      })
    )
    .toBe(true);
}

test.describe("capture review queue focus", () => {
  test("keeps native Tab inside visible queue controls", async ({ page }) => {
    test.setTimeout(60_000);
    await openCaptureWithoutDrafts(page);
    await captureDraft(page, "@Mary used a reading strategy independently #reading");
    await captureDraft(page, "@Mary explained the next step clearly #reading");
    await captureDraft(page, "@Mary completed the task independently #practice");

    await page.getByRole("button", { name: /Drafts to review, 3/ }).click();
    const dialog = page.getByRole("dialog", { name: "Drafts to review" });
    await expect(dialog).toBeVisible();
    const closeButton = dialog.getByRole("button", {
      name: "Close drafts to review",
    });
    await expect(closeButton).toBeFocused();

    await page.keyboard.press("Shift+Tab");
    await expectVisibleFocusInsideDialog(dialog);
    await page.keyboard.press("Tab");
    await expectVisibleFocusInsideDialog(dialog);

    await dialog.locator("li > button[aria-expanded]").first().click();
    await expectVisibleFocusInsideDialog(dialog);
    for (let index = 0; index < 20; index += 1) {
      await page.keyboard.press("Tab");
      await expectVisibleFocusInsideDialog(dialog);
    }
  });

  test("settles an unmatched student and corrects a value in the mobile sheet", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await openCaptureWithoutDrafts(page);
    await captureDraft(page, "@Marry struggled with fractions #math");

    await page.getByRole("button", { name: "Review", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Drafts to review" });
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Approve and save" })
    ).toHaveCount(0);

    await dialog.getByRole("button", { name: "Choose a student" }).click();
    await expectVisibleFocusInsideDialog(dialog);
    await dialog.getByRole("button", { name: /^Mary/ }).click();
    await expect(dialog.getByRole("heading", { name: "Mary" })).toBeFocused();
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(
      dialog.getByRole("button", { name: "Approve and save" })
    ).toBeInViewport({ ratio: 1 });

    await dialog.getByRole("button", { name: /^Change topic/ }).click();
    const topic = dialog.getByRole("textbox", { name: "Topic" });
    await topic.fill("comparing fractions");
    await topic.press("Escape");
    await expect(dialog).toBeVisible();
    const topicRow = dialog.getByRole("button", {
      name: "Change topic: fractions. From “fractions”",
    });
    await expect(topicRow).toBeFocused();

    await topicRow.click();
    await topic.fill("comparing fractions");
    await topic.press("Enter");
    await expect(
      dialog.getByRole("button", {
        name: "Change topic: comparing fractions. You changed this from fractions",
      })
    ).toBeFocused();
    expect(
      await dialog.evaluate(
        (element) => element.scrollWidth <= element.clientWidth
      )
    ).toBe(true);
  });

  test("withholds approval while a student change is unfinished", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await openCaptureWithoutDrafts(page);
    await captureDraft(page, "@Mary explained the next step clearly #reading");
    await page.getByRole("button", { name: "Review", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Drafts to review" });
    const approve = dialog.getByRole("button", { name: "Approve and save" });
    await expect(approve).toBeVisible();

    await dialog.getByRole("button", { name: "Change student" }).click();
    const search = dialog.getByRole("combobox", { name: "Choose roster student" });
    await expect(search).toBeFocused();
    await search.fill("no one by this name");
    await search.press("Control+Enter");
    await dialog.getByRole("button", { name: "Choose a student" }).click();
    await expect(search).toBeFocused();
    await expect(approve).toHaveCount(0);

    await search.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Change student" })).toBeFocused();
    await expect(approve).toBeVisible();
  });
});
