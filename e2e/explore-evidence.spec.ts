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

test("opens on evidence and applies optional filters on desktop", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/app/explore", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: "Explore" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Filter by student/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Evidence", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(page.getByRole("region", { name: "Filter evidence" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "All evidence", exact: true })).toBeAttached();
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

  const studentFilter = page.getByRole("button", { name: "Filter by student" });
  expect(
    await renderedContrast(studentFilter, page.getByRole("group", { name: "Filters", exact: true }))
  ).toBeGreaterThanOrEqual(4.5);
  await studentFilter.click();
  await expect(page.getByLabel("Student", { exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Filter by class" }).click();
  await expect(page.getByLabel("Class at capture", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filter by tags" }).click();
  await expect(page.getByLabel("Tags", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filter by photo" }).click();
  await expect(page.getByRole("radio", { name: "Any evidence" })).toBeChecked();
  await page
    .getByRole("region", { name: "Filter evidence" })
    .screenshot({ path: "output/playwright/explore-filters-desktop.png" });
  await expect(page.getByRole("button", { name: "Show results" })).toBeEnabled();

  await page.getByRole("radio", { name: "With a photo" }).check();
  await expect(page.getByRole("button", { name: "Update results" })).toBeEnabled();
  await page.getByRole("button", { name: "Update results" }).click();
  await expect(page.getByRole("region", { name: "Filter evidence" })).toBeHidden();
  await expect(page.getByRole("list", { name: "Applied filters" })).toContainText("With a photo");
  await expect(page.getByRole("heading", { name: "Matching evidence" })).toBeFocused();
  await page.getByRole("button", { name: "By student", exact: true }).click();
  await expect(page.getByRole("button", { name: "By student", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true"
  );
  await expect(page.getByRole("list", { name: "Applied filters" })).toContainText("With a photo");
});

test("keeps Explore Evidence in one overflow-free mobile column", async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/explore", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: "Explore" })).toBeAttached();
  await expect(page.getByRole("button", { name: "More", exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Filter evidence" })).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
  expect(
    await renderedContrast(page.getByRole("heading", { name: "Explore" }), page.locator("body"))
  ).toBeGreaterThanOrEqual(4.5);
  await page.getByRole("button", { name: "Open navigation menu" }).click();
  const primaryNavigation = page.getByRole("navigation", { name: "Primary" });
  await expect(primaryNavigation).toBeVisible();
  const studentsLink = primaryNavigation.getByRole("link", { name: "Students" });
  expect(await renderedContrast(studentsLink, studentsLink)).toBeGreaterThanOrEqual(4.5);
  await page.getByRole("button", { name: "Close navigation menu" }).click();
  await expect(primaryNavigation).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
    )
    .toBe(true);

  await page.screenshot({
    path: "output/playwright/explore-mobile.png",
    fullPage: false,
  });
  await page.getByRole("button", { name: "More", exact: true }).click();
  await expect(page.getByRole("button", { name: "Filter by photo" })).toBeVisible();
  const buttons = page.getByRole("group", { name: "Filters", exact: true }).getByRole("button");
  await expect(buttons).toHaveCount(8);
  for (const button of await buttons.all()) {
    const bounds = await button.boundingBox();
    expect(bounds?.width).toBeGreaterThanOrEqual(44);
    expect(bounds?.height).toBeGreaterThanOrEqual(44);
  }
  await page.getByRole("button", { name: /^Filter by date/ }).click();
  await expect(page.getByRole("radio", { name: "All time" })).toBeFocused();
  await page.getByRole("radio", { name: "Custom date range" }).check();
  await expect(page.getByLabel("Start date")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("button", { name: "Update results" })).toBeDisabled();
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
    )
    .toBe(true);
  await page
    .getByRole("region", { name: "Filter evidence" })
    .screenshot({ path: "output/playwright/explore-filters-mobile.png" });
});
