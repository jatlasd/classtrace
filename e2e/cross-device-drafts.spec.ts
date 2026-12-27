import { expect, test, type Page } from "@playwright/test";

async function openCapture(page: Page): Promise<void> {
  await page.goto("/app/feed", { waitUntil: "domcontentloaded" });
  await expect(page.getByLabel("What happened?")).toBeEnabled({
    timeout: 30_000,
  });
}

/** Switching back to a page is what makes it look for newer drafts. */
async function returnTo(page: Page): Promise<void> {
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

test("resumes a phone draft on a laptop and ends it on both", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  // Uses the real server, so it finds its own draft and deletes it at the end.
  const topic = `retelling ${Date.now()}`;
  const phoneContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const laptopContext = await browser.newContext();
  const phone = await phoneContext.newPage();
  const laptop = await laptopContext.newPage();
  await Promise.all([openCapture(phone), openCapture(laptop)]);

  await phone
    .getByLabel("What happened?")
    .fill("@Mary explained the next step clearly #reading");
  await phone
    .getByRole("region", { name: "Capture desk" })
    .getByRole("button", { name: /Capture/ })
    .click();
  await phone.getByRole("button", { name: "Review", exact: true }).click();
  const phoneReview = phone.getByRole("dialog", { name: "Drafts to review" });
  await phoneReview.getByRole("button", { name: /^(Add|Change) topic/ }).click();
  await phoneReview.getByRole("textbox", { name: "Topic" }).fill(topic);
  const corrected = phone.waitForResponse(
    (response) =>
      response.url().endsWith("/app/drafts") &&
      Boolean(response.request().postData()?.includes(topic)) &&
      response.ok()
  );
  await phoneReview.getByRole("textbox", { name: "Topic" }).press("Enter");
  await corrected;

  await returnTo(laptop);
  await laptop
    .getByRole("region", { name: "Capture desk" })
    .getByRole("button", { name: new RegExp(topic) })
    .click();
  const laptopReview = laptop.getByRole("dialog", { name: "Drafts to review" });
  await expect(
    laptopReview.getByRole("button", { name: new RegExp(`topic: ${topic}`) })
  ).toBeVisible();

  await laptopReview.getByRole("button", { name: "Delete draft" }).click();
  await laptopReview
    .getByRole("button", { name: "Delete this draft" })
    .click();
  await expect(laptop.getByText(topic)).toHaveCount(0);

  await returnTo(phone);
  await expect(
    phone.getByText("That draft was deleted on another device.")
  ).toBeVisible();

  await Promise.all([phoneContext.close(), laptopContext.close()]);
});
