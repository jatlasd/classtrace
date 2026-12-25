import { expect, test } from "@playwright/test";

const screens = [
  ["desktop", { width: 1440, height: 900 }],
  ["mobile", { width: 390, height: 844 }],
] as const;

for (const [name, viewport] of screens) {
  test(`tells the elephant something and finds it again on ${name}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Elephants never forget. Teachers get interrupted.",
    );
    const banner = page.getByRole("banner");
    await expect(banner.getByText("Sign in")).toBeVisible();
    const home = banner.getByRole("link", { name: "ClassTrace" });
    await expect(home).toHaveAttribute("href", "/");
    const logo = home.getByRole("img");
    await expect(logo).toBeVisible();
    const asset = name === "mobile" ? "mark" : "classtrace";
    await expect(logo).toHaveJSProperty(
      "currentSrc",
      new URL(`/brand/${asset}.svg`, page.url()).href,
    );
    await expect.poll(() =>
      logo.evaluate((image: HTMLImageElement) => image.naturalWidth),
    ).toBeGreaterThan(0);
    const main = page.getByRole("main");
    await expect(
      main.getByRole("link", { name: /watch the overview/i }),
    ).toHaveAttribute("href", "/demo");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: testInfo.outputPath(`landing-${name}.png`) });

    await main.getByRole("link", { name: "Tell it something" }).click();
    const feed = page.locator("#how");
    await expect(feed).toBeInViewport();
    const note = feed.getByLabel("What happened?");
    await note.fill("@nina and @mary shared a table");
    await expect(feed.getByRole("status")).toContainText("more than one student");
    await note.fill("@nina began the decimals quiz on her own");
    await expect(feed.getByText("independent", { exact: true })).toBeVisible();
    await feed.getByRole("button", { name: "Approve and save" }).click();
    await expect(feed.getByRole("status")).toContainText("Saved for Nina");

    const trace = page.locator("#trace");
    const tag = trace.getByRole("button", { name: "#getting-started" });
    await tag.press("Enter");
    await expect(tag).toBeFocused();
    await expect(tag).toHaveAttribute("aria-pressed", "true");
    await expect(trace.getByRole("status")).toHaveText("3 of 5 observations");
    await tag.press("Space");
    await expect(trace.getByRole("status")).toHaveText("5 of 5 observations");
    await expect(trace.getByText(/began the decimals quiz/)).toHaveCount(1);

    const ask = page.locator("#later");
    await ask.getByLabel("Student").selectOption("Everyone");
    await expect(ask.getByRole("status")).toHaveText("6 of 24 observations");

    const app = page.locator("#app");
    const saved = app.locator('[data-station="timeline"]').getByRole("listitem");
    await expect(saved).toHaveCount(5);
    await expect(saved.first()).toContainText("began the decimals quiz on her own");
    await app.getByRole("button", { name: "Report", exact: true }).click();
    const sample = app.getByRole("link", { name: /sample report/i });
    await expect(sample).toBeInViewport();
    await expect(sample).toHaveAttribute("target", "_blank");
    const report = await page.request.get((await sample.getAttribute("href"))!);
    expect(report.headers()["content-type"]).toContain("application/pdf");
    expect((await report.body()).subarray(0, 5).toString()).toBe("%PDF-");

    await page.getByText("Can I save just a photo?", { exact: true }).click();
    await expect(page.getByText(/Save one photo, a note or both/)).toBeVisible();
    await page.getByText("Do my notes go to an AI?", { exact: true }).click();
    await expect(page.getByText(/stay out of language models/)).toBeVisible();
    await expect(page.getByText(/Save one photo, a note or both/)).toBeHidden();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(viewport.width);
  });

  test(`reads as an ordinary page with reduced motion on ${name}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByText("Copier’s jammed again.")).toBeVisible();
    await expect(page.getByText("This is why you tell an elephant.")).toBeVisible();
    await expect(page.locator("[data-stand=hero] img")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Pause the elephant" }),
    ).toBeHidden();
    await expect(page.locator("#trace").getByRole("listitem")).toHaveCount(5);
    const app = page.locator("#app");
    await expect(app.getByText("Saved to Nina’s timeline")).toBeVisible();
    await expect(app.getByRole("button", { name: "Approve and save" })).toBeHidden();
    const items = page.locator("#trace li, #app .board, #app .board li:visible, #app [data-slot=report] .report-page");
    for (const item of await items.all()) {
      const box = (await item.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    }
  });

  test(`shows the full overview poster and seeks to a chapter on ${name}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/demo");
    await expect(
      page.getByRole("heading", { level: 1, name: "Meet ClassTrace." }),
    ).toBeVisible();
    const play = page.getByRole("button", { name: /watch the overview/i });
    await expect(play).toBeVisible();
    const box = await play.boundingBox();
    expect(box && box.y + box.height).toBeLessThanOrEqual(viewport.height);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({
      path: testInfo.outputPath(`overview-${name}.png`),
      fullPage: true,
    });

    await page.getByRole("button", { name: /play from 0:44/i }).click();
    const video = page.getByLabel("ClassTrace overview video");
    await expect(video).toBeInViewport();
    await expect
      .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
      .toBeGreaterThan(44);
    await page.getByText("Read the transcript").click();
    await expect(page.getByText(/Start typing the same tag/)).toBeVisible();
  });
}

test("keeps the player usable on short landscape screens", async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 300 });
  await page.goto("/demo");
  const play = page.getByRole("button", { name: /watch the overview/i });
  expect((await play.boundingBox())?.width).toBeGreaterThanOrEqual(384);
});

test("keeps the whole page when the elephant cannot be drawn", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await expect(page.locator(".landing")).toHaveAttribute("data-flat", /.*/);
  await expect(page.locator("[data-stand=hero] img")).toBeVisible();
  await expect(page.getByText("Copier’s jammed again.")).toBeVisible();
  await expect(page.locator("#trace").getByRole("listitem")).toHaveCount(5);
});
