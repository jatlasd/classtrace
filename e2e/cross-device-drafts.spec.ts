import path from "node:path";
import {
  expect,
  test,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import { readIsolatedRun } from "../scripts/isolated-e2e-guard.mjs";

// Refuses to load anywhere but in the runner, whichever config found it.
test.use({ baseURL: readIsolatedRun(process.env).baseURL });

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

/** Uses the real server and a database that `npm run test:e2e:drafts` made. */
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
  // Stops here, before writing anything, if the account has drafts or a code.
  await expect(phone.getByText("No drafts to review")).toBeVisible();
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

  // Three students in one capture, starting the way a phone keyboard invites.
  const group = {
    Mary: "accordion",
    Jeff: "tambourine",
    Nina: "xylophone",
  };
  const note = phone.getByLabel("What happened?");
  await phoneReview.waitFor({ state: "hidden" });
  await note.fill(
    `@Mary played the ${group.Mary}, @Jeff held the ${group.Jeff}`
  );
  await expect(capture).toBeDisabled();
  await phone.getByRole("button", { name: "Start a line at each name" }).click();
  await expect(note).toBeFocused();
  await phone.keyboard.type(`\n@Nina tuned the ${group.Nina}\n#music`);
  await expect(note).toHaveValue(
    [
      `@Mary played the ${group.Mary}`,
      `@Jeff held the ${group.Jeff}`,
      `@Nina tuned the ${group.Nina}`,
      "#music",
    ].join("\n")
  );
  await phone.locator('input[type="file"]').first().setInputFiles(PHOTO);
  await phone
    .getByRole("group", { name: "Who is this photo for?" })
    .getByRole("button", { name: "Nina" })
    .click();
  const ninasPhotoSaved = phone.waitForResponse(
    (response) =>
      response.url().includes("/app/drafts/photo") && response.ok()
  );
  await capture.click();
  await expect(phone.getByText("3 drafts added.")).toBeVisible();
  await ninasPhotoSaved;

  // The laptop has three separate drafts, each about one student.
  await openCapture(laptop);
  await laptop
    .getByRole("region", { name: "Capture desk" })
    .getByRole("button", { name: new RegExp(Object.values(group).join("|")) })
    .first()
    .click();
  const rows = laptopReview.locator("li > button[aria-expanded]");
  await expect(rows).toHaveText([/Mary/, /Jeff/, /Nina/]);
  for (const [student, word] of Object.entries(group)) {
    const row = rows.filter({ hasText: student });
    await expect(row).toContainText(word);
    for (const other of Object.values(group).filter((text) => text !== word)) {
      await expect(row).not.toContainText(other);
    }
    await expect(row.getByLabel("Photo included")).toHaveCount(
      student === "Nina" ? 1 : 0
    );
  }

  // Deleting one leaves the others alone.
  await rows.filter({ hasText: "Jeff" }).click();
  await laptopReview.getByRole("button", { name: "Delete draft" }).click();
  const jeffDeleted = draftAnswer(laptop, "DELETE");
  await laptopReview.getByRole("button", { name: "Delete this draft" }).click();
  await jeffDeleted;
  await expect(rows).toHaveCount(2);

  // Nothing either browser sent, to any host, gave any of it away.
  const sent = sentByPhone() + sentByLaptop();
  expect(sent).toContain("/app/drafts/photo");
  const hidden = [
    ...Object.values(secrets),
    ...Object.values(group),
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

  // Approving one sends that one, and only that one.
  const sentBefore = sentByLaptop().length;
  await rows.filter({ hasText: "Mary" }).click();
  await expect(async () => {
    // A record that has only just opened ignores the first taps.
    await laptopReview.getByRole("button", { name: "Approve and save" }).click();
    await expect(rows).toHaveCount(1, { timeout: 3_000 });
  }).toPass();
  await expect(laptop.getByText(/saved to Mary’s trace/i)).toBeVisible();
  const approval = sentByLaptop().slice(sentBefore);
  expect(approval).toContain(group.Mary);
  expect(approval).not.toContain(group.Jeff);
  expect(approval).not.toContain(group.Nina);

  await Promise.all([phoneContext.close(), laptopContext.close()]);
});
