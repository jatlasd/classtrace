import path from "node:path";
import {
  expect,
  test,
  type BrowserContext,
  type Page,
} from "@playwright/test";

const PHOTO = path.join(__dirname, "../scripts/demo-assets/one-step-equations.webp");

/** Text and files as they would look if something forgot to encrypt them. */
const IMAGE_SIGNATURES = ["WEBPVP8", "JFIF", "\x89PNG"];

/** Keeps every request a browser makes, to any host. */
function recordRequests(context: BrowserContext): () => string {
  const sent: string[] = [];
  context.on("request", (request) => {
    sent.push(
      [
        request.url(),
        JSON.stringify(request.headers()),
        request.postDataBuffer()?.toString("latin1") ?? "",
      ].join("\n")
    );
  });
  return () => sent.join("\n");
}

function draftAnswer(page: Page, method: "PUT" | "DELETE") {
  return page.waitForResponse(
    (response) =>
      response.url().endsWith("/app/drafts") &&
      response.request().method() === method &&
      response.ok()
  );
}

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

/** An earlier run's code went with its browser, so nobody can enter it. */
async function startOverIfAsked(page: Page): Promise<void> {
  const connect = page.getByRole("region", {
    name: "Connect this browser to your drafts",
  });
  const ready = page.getByText("No drafts to review");
  await expect(connect.or(ready).first()).toBeVisible();
  if (!(await connect.isVisible())) return;
  const deletes = connect.getByRole("button", { name: "No device has the code" });
  if (await deletes.isVisible()) {
    await deletes.click();
    await connect
      .getByRole("button", { name: "Delete drafts and start over" })
      .click();
  } else {
    await connect.getByRole("button", { name: "Make a new code" }).click();
  }
  await expect(connect).toHaveCount(0);
}

/**
 * Uses the real server. It starts over with a new draft code, which deletes any
 * open drafts of the test account, and deletes its own draft at the end.
 */
test("a phone draft waits on the laptop, and the server cannot read it", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const secrets = { note: "zigzagging", topic: "periwinkle", edit: "marmalade" };
  const phoneContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const laptopContext = await browser.newContext();
  const sentByPhone = recordRequests(phoneContext);
  const sentByLaptop = recordRequests(laptopContext);
  const phone = await phoneContext.newPage();
  const laptop = await laptopContext.newPage();

  // Capture on the phone, with a photo.
  await openCapture(phone);
  await startOverIfAsked(phone);
  await phone
    .getByLabel("What happened?")
    .fill(`@Mary was ${secrets.note} through the page #reading`);
  await phone.locator('input[type="file"]').first().setInputFiles(PHOTO);
  const capture = phone
    .getByRole("region", { name: "Capture desk" })
    .getByRole("button", { name: /^Capture/ });
  await expect(capture).toBeEnabled();
  const photoSaved = phone.waitForResponse(
    (response) =>
      response.url().includes("/app/drafts/photo") && response.ok()
  );
  await capture.click();
  await photoSaved;

  await phone.getByRole("button", { name: "Review", exact: true }).click();
  const phoneReview = phone.getByRole("dialog", { name: "Drafts to review" });
  await phoneReview.getByRole("button", { name: /^(Add|Change) topic/ }).click();
  const topic = phoneReview.getByRole("textbox", { name: "Topic" });
  await topic.fill(secrets.topic);
  await topic.press("Enter");
  const corrected = draftAnswer(phone, "PUT");
  await phoneReview.getByRole("button", { name: "Save changes" }).click();
  await corrected;

  // Read the code in the phone's settings and type it once on the laptop.
  await phone.goto("/app/settings");
  await phone.getByRole("button", { name: "Show draft code" }).click();
  const code = (await phone.locator("output").innerText()).trim();
  expect(code).toMatch(/^([0-9A-Z]{4}-){3}[0-9A-Z]{4}$/);

  await openCapture(laptop);
  const connect = laptop.getByRole("region", {
    name: "Connect this browser to your drafts",
  });
  await connect.getByRole("textbox", { name: "Draft code" }).fill(code);
  await connect.getByRole("button", { name: "Connect" }).click();
  await expect(connect).toHaveCount(0);

  // It is waiting there, photo included, and still is after a reload.
  await openCapture(laptop);
  await expect(connect).toHaveCount(0);
  await laptop
    .getByRole("region", { name: "Capture desk" })
    .getByRole("button", { name: new RegExp(secrets.topic) })
    .click();
  const laptopReview = laptop.getByRole("dialog", { name: "Drafts to review" });
  await expect(
    laptopReview.getByRole("img", { name: "Temporary photo evidence preview" })
  ).toBeVisible();
  await laptopReview.getByRole("button", { name: "Edit note" }).click();
  await laptopReview
    .getByRole("textbox", { name: "Evidence note" })
    .fill(`Read the page with ${secrets.edit}.`);
  const edited = draftAnswer(laptop, "PUT");
  await laptopReview.getByRole("button", { name: "Save changes" }).click();
  await edited;

  await openCapture(phone);
  await phone
    .getByRole("region", { name: "Capture desk" })
    .getByRole("button", { name: new RegExp(secrets.edit) })
    .click();
  await expect(phoneReview).toBeVisible();

  // Deleting it anywhere ends it everywhere, even where it is open.
  await laptopReview.getByRole("button", { name: "Delete draft" }).click();
  const deleted = draftAnswer(laptop, "DELETE");
  await laptopReview.getByRole("button", { name: "Delete this draft" }).click();
  await deleted;
  await expect(laptop.getByText(secrets.edit)).toHaveCount(0);
  await returnTo(phone);
  await expect(
    phone.getByText("That draft was deleted on another device.")
  ).toBeVisible();

  // Nothing either browser sent, to any host, gave any of it away.
  const sent = sentByPhone() + sentByLaptop();
  expect(sent).toContain("/app/drafts/photo");
  const hidden = [
    ...Object.values(secrets),
    code,
    code.replaceAll("-", ""),
    ...IMAGE_SIGNATURES,
  ];
  expect(
    hidden.filter(
      (text) =>
        sent.includes(text) || sent.includes(encodeURIComponent(text))
    )
  ).toEqual([]);

  await Promise.all([phoneContext.close(), laptopContext.close()]);
});
