import { expect, test as setup } from "@playwright/test";

/**
 * The first visit makes the test user's workspace. An empty database asks for
 * the agreement; one that already knows the user would open the Feed. The
 * runner then checks that the workspace is in its own database.
 */
setup("is a stranger to the isolated database", async ({ page }) => {
  await page.goto("/app/feed");
  await expect(page).toHaveURL(/\/beta-acknowledgements$/);
});
