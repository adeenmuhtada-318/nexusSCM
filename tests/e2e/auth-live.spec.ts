import { expect, test } from "@playwright/test";

/**
 * End-to-end authentication & session verification suite designed to run both locally
 * and directly against the live Render deployment (`BASE_URL=https://nexusscm.onrender.com`).
 *
 * Timeouts are tuned for Render free-tier cold starts (up to ~90s on the initial request).
 */
test.describe("NexusSCM Authentication & Session Flows", () => {
  test.beforeAll(async ({ request }) => {
    // Wake Render free-tier dyno if cold-starting before timing individual tests.
    await request.get("/login", { timeout: 90_000 });
  });

  test("1. Valid credentials login redirects cleanly to / (dashboard) without looping back to /login", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "NexusSCM Control Tower" })).toBeVisible();

    await page.getByLabel("Work Email").fill("manager@nexus.local");
    await page.getByLabel("Password", { exact: true }).fill("Nexus123!");
    await page.getByRole("button", { name: "Sign In" }).click();

    await page.waitForURL((url) => url.pathname === "/", { timeout: 45_000 });
    await expect(page.getByRole("heading", { name: "Control Tower Overview" })).toBeVisible();
    await expect(page.getByText("manager@nexus.local")).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("2. Session persists across full page reload", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });

    await page.getByLabel("Work Email").fill("admin@nexus.local");
    await page.getByLabel("Password", { exact: true }).fill("Nexus123!");
    await page.getByRole("button", { name: "Sign In" }).click();

    await page.waitForURL((url) => url.pathname === "/", { timeout: 45_000 });
    await expect(page.getByRole("heading", { name: "Control Tower Overview" })).toBeVisible();

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole("heading", { name: "Control Tower Overview" })).toBeVisible();
    await expect(page.getByText("admin@nexus.local")).toBeVisible();
  });

  test("3. Invalid credentials display an error message and remain on /login", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });

    await page.getByLabel("Work Email").fill("invalid-user@nexus.local");
    await page.getByLabel("Password", { exact: true }).fill("WrongPassword123!");
    await page.getByRole("button", { name: "Sign In" }).click();

    const alert = page.locator("form").getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/Invalid email, password, or rate limit exceeded/i);
    await expect(page).toHaveURL(/\/login/);
  });

  test("4. Unauthenticated access to protected route /inventory redirects to /login", async ({ page }) => {
    await page.goto("/inventory", { waitUntil: "domcontentloaded" });

    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
  });
});
