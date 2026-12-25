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
      main.getByRole("link", { name: /watch the overview/i }).first(),
    ).toHaveAttribute("href", "/demo");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: testInfo.outputPath(`landing-${name}.png`) });

    await main.getByRole("link", { name: "Tell it something" }).click();
    const feed = page.locator("#how");
    await expect(feed).toBeInViewport();
    const note = feed.getByLabel("What happened?");
    await note.fill("@nina and @mary shared a table");
    await expect(feed.getByRole("status")).toContainText("more than one student");
    await note.fill("@nina put her head down when I handed out the subtraction page");
    const type = feed.getByLabel("Filed as");
    await expect(type).toHaveValue("Behavior observation");
    await type.selectOption("General observation");
    await feed.getByRole("button", { name: "Take off shutdown" }).click();
    await feed.getByRole("button", { name: "Approve and save" }).click();
    await expect(feed.getByRole("status")).toContainText("Saved for Nina");

    await expect(
      page.locator("#trace").getByRole("listitem").first(),
    ).toContainText("put her head down");
    const ask = page.locator("#later");
    const report = ask.getByRole("article", { name: "Printed report" });
    await expect(report.getByText("3 validated entries")).toBeVisible();
    await expect(report.getByText("General observation", { exact: false }).first()).toBeVisible();
    await ask.getByLabel("Student").selectOption("Everyone");
    await expect(ask.getByText("6 of 24 notes")).toBeVisible();
    await ask.getByRole("button", { name: "Print report" }).click();
    await expect(report).toBeInViewport();

    const sample = page.getByRole("link", { name: /sample report/i });
    await expect(sample).toHaveAttribute("target", "_blank");
    const pdf = await page.request.get((await sample.getAttribute("href"))!);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");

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
    await expect(page.getByText("What were you about to write down?")).toBeVisible();
    await expect(page.locator("[data-stand=hero] img")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Pause the elephant" }),
    ).toBeHidden();
    await expect(page.locator("#trace").getByRole("listitem")).toHaveCount(5);
    const report = page.getByRole("article", { name: "Printed report" });
    await report.getByRole("button", { name: "Go back and save it" }).click();
    await expect(report.getByText("3 validated entries")).toBeVisible();
    await expect(page.locator("#trace").getByText("There was a fire drill.")).toBeHidden();
    const items = page.locator("#trace li, #later .board, #later .board li:visible, #later .report-paper, .hide-card li");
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
