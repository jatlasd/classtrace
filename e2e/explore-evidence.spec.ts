import { expect, test, type Locator } from "@playwright/test";

function relativeLuminance(color: string): number {
  const channels = color
    .match(/[\d.]+/g)
    ?.slice(0, 3)
    .map(Number);
  if (!channels || channels.length !== 3) {
    throw new Error(`Could not parse rendered color: ${color}`);
  }

  const [red, green, blue] = channels.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

async function renderedContrast(foreground: Locator, background: Locator): Promise<number> {
  const [foregroundColor, backgroundColor] = await Promise.all([
    foreground.evaluate((element) => getComputedStyle(element).color),
    background.evaluate((element) => getComputedStyle(element).backgroundColor),
  ]);
  const foregroundLuminance = relativeLuminance(foregroundColor);
  const backgroundLuminance = relativeLuminance(backgroundColor);
  return (
    (Math.max(foregroundLuminance, backgroundLuminance) + 0.05) /
    (Math.min(foregroundLuminance, backgroundLuminance) + 0.05)
  );
}

test("searches and filters evidence as the teacher works on desktop", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/app/explore", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: "Explore" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "All evidence" })).toBeAttached();
  await expect(page.getByRole("button", { name: "Evidence", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  expect(
    await renderedContrast(
      page.getByRole("link", { name: "Capture", exact: true }),
      page.locator("body")
    )
  ).toBeGreaterThanOrEqual(4.5);
  expect(
    await renderedContrast(page.getByRole("heading", { name: "Explore" }), page.locator("body"))
  ).toBeGreaterThanOrEqual(4.5);
  await page.screenshot({
    path: "output/playwright/explore-desktop.png",
    fullPage: false,
  });

  const filters = page.getByRole("group", { name: "Filters", exact: true });
  const studentFilter = filters.getByRole("button", { name: /^Student/ });
  expect(await renderedContrast(studentFilter, studentFilter)).toBeGreaterThanOrEqual(4.5);
  await studentFilter.click();
  await expect(page.getByRole("dialog", { name: "Filter by student" })).toBeVisible();
  await page.screenshot({ path: "output/playwright/explore-filters-desktop.png" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(studentFilter).toBeFocused();

  const photoFilter = filters.getByRole("button", { name: "Has a photo" });
  await photoFilter.click();
  await expect(photoFilter).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Matching evidence" })).toBeAttached();

  await page.getByRole("button", { name: "By student", exact: true }).click();
  await expect(page.getByRole("button", { name: "By student", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(photoFilter).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(photoFilter).toHaveAttribute("aria-pressed", "false");

  await page.getByLabel("Search saved evidence").fill("no note says zyzzyva");
  await expect(page.getByRole("heading", { name: "Nothing matches" })).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  await page.getByRole("button", { name: "Show everything" }).click();
  await expect(page.getByRole("heading", { name: "Nothing matches" })).toBeHidden();
});

test("keeps Explore Evidence in one overflow-free mobile column", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/explore", { waitUntil: "domcontentloaded" });

  const expectNoOverflow = () =>
    expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        )
      )
      .toBe(true);

  await expect(page.getByRole("heading", { name: "Explore" })).toBeAttached();
  const tabBar = page.getByRole("navigation", { name: "Primary" });
  await expect(tabBar.getByRole("link")).toHaveCount(4);
  for (const link of await tabBar.getByRole("link").all()) {
    await expect(link).toBeInViewport({ ratio: 1 });
    const bounds = await link.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(44);
    expect(bounds?.height).toBeGreaterThanOrEqual(44);
  }
  expect(
    await renderedContrast(tabBar.getByRole("link", { name: "Students" }), tabBar)
  ).toBeGreaterThanOrEqual(4.5);
  await expectNoOverflow();
  await page.screenshot({
    path: "output/playwright/explore-mobile.png",
    fullPage: false,
  });

  const filters = page.getByRole("group", { name: "Filters", exact: true }).getByRole("button");
  await expect(filters).toHaveCount(8);
  for (const filter of await filters.all()) {
    const bounds = await filter.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(44);
    expect(bounds?.height).toBeGreaterThanOrEqual(44);
  }

  await filters.filter({ hasText: "Date" }).click();
  const dates = page.getByRole("dialog", { name: "Filter by date" });
  await expect(dates.getByRole("radio", { name: "Any time" })).toBeFocused();
  await dates.getByRole("radio", { name: "Choose dates" }).check();
  await expect(dates.getByLabel("From")).toHaveAttribute("aria-invalid", "false");
  await dates.getByLabel("From").fill("2100-01-01");
  await expect(dates.getByLabel("From")).toHaveAttribute("aria-invalid", "true");
  await expect(dates).toBeInViewport({ ratio: 1 });
  await expectNoOverflow();
  await page.screenshot({ path: "output/playwright/explore-filters-mobile.png" });
});
