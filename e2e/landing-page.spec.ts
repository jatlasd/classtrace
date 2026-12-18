import { expect, test } from "@playwright/test";

const screens = [
  ["desktop", { width: 1440, height: 900 }],
  ["mobile", { width: 390, height: 844 }],
] as const;

for (const [name, viewport] of screens) {
  test(`follows an observation from the inline video to a report on ${name}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Small moments. Lasting evidence.",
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
    await expect(
      page.getByRole("link", { name: /Chapters and transcript/ }),
    ).toHaveAttribute("href", "/demo");
    const video = page.getByLabel("ClassTrace overview video");
    await expect(video).toHaveAttribute("preload", "none");
    await expect(video).toHaveJSProperty("paused", true);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath(`landing-${name}.png`),
      fullPage: true,
    });

    await page.getByRole("button", { name: /watch demo/i }).click();
    await expect(video).toBeFocused();
    await expect(video).toBeInViewport();
    await expect
      .poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime))
      .toBeGreaterThan(0);
    await video.evaluate((el: HTMLVideoElement) => {
      el.pause();
      el.textTracks[0].mode = "showing";
    });
    await expect
      .poll(() =>
        video.evaluate((el: HTMLVideoElement) => el.textTracks[0].cues?.length),
      )
      .toBeGreaterThan(0);

    const main = page.getByRole("main");
    await main.getByRole("link", { name: "How it works" }).click();
    await expect(page.locator("#how")).toBeInViewport();
    for (const label of [
      /teacher writes/i,
      /Nina’s draft/,
      /Explore filtered/,
    ]) {
      const image = main.getByRole("img", { name: label });
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
        .toBeGreaterThan(0);
    }
    const tag = main.getByRole("button", { name: "#getting-started" });
    await tag.press("Enter");
    await expect(tag).toBeFocused();
    await expect(tag).toHaveAttribute("aria-pressed", "true");
    await expect(main.getByRole("status")).toHaveText("3 of 5 observations");
    await expect(main.getByText(/Drew a number line/)).toHaveCount(0);
    await tag.press("Space");
    await expect(main.getByText(/Drew a number line/)).toBeVisible();

    const sample = main.getByRole("link", { name: /sample report/i });
    await expect(sample).toHaveAttribute("target", "_blank");
    const report = await page.request.get((await sample.getAttribute("href"))!);
    expect(report.headers()["content-type"]).toContain("application/pdf");
    expect((await report.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await page
      .getByText("Can I capture just a photo?", { exact: true })
      .click();
    await expect(page.getByText(/Take a photo or choose one/)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(viewport.width);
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
