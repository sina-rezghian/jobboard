import { test, expect } from "@playwright/test";

for (const width of [1440, 768, 390, 320]) {
  test("Browse at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({
      reducedMotion: width === 390 ? "reduce" : "no-preference",
    });
    await page.goto("/");
    const card = page.locator("article").first();
    await expect(card).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await card.locator("h3 button").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("About the role");
    if (width === 390)
      expect(
        await dialog.evaluate((el) => getComputedStyle(el).animationName),
      ).toBe("none");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    if (width < 851)
      await page.getByRole("button", { name: "Filters" }).click();
    await page.getByLabel("Full-time", { exact: true }).check();
    await page.getByLabel("Part-time", { exact: true }).check();
    if (width < 851) await page.getByText("Show jobs").click();
    await expect(card).toContainText(/Full-time|Part-time/);
    await page.getByLabel("Keywords").fill("no-such-job-1234567");
    await page.getByText("Search jobs").click();
    await expect(page.getByText("No matching jobs")).toBeVisible();
    await page.getByText("Browse all jobs").click();
    await expect(card).toBeVisible();
  });
}
test("API error and retry", async ({ page }) => {
  await page.route("**/api/v1/jobs/?*", (route) =>
    route.fulfill({ status: 503, json: { detail: "Service unavailable" } }),
  );
  await page.goto("/");
  await expect(page.getByText("Service unavailable")).toBeVisible();
  await page.unroute("**/api/v1/jobs/?*");
  await page.getByText("Try again").click();
  await expect(page.locator("article").first()).toBeVisible();
});
test("Candidate session, bookmark persistence and required resume handoff", async ({
  page,
}) => {
  test.skip(
    !process.env.E2E_USERNAME || !process.env.E2E_PASSWORD,
    "Requires a dedicated candidate with no resume, saved jobs or applications",
  );
  await page.goto("/");
  await page.getByText("Sign in", { exact: true }).click();
  await page.getByLabel("Username").fill(process.env.E2E_USERNAME!);
  await page.getByLabel("Password").fill(process.env.E2E_PASSWORD!);
  await page
    .locator("dialog")
    .getByText("Sign in", { exact: true })
    .last()
    .click();
  await expect(page.getByText("Sign out")).toBeVisible();
  const card = page.locator("article").first();
  await card.locator(".bookmark").click();
  await expect(card.locator(".bookmark")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.reload();
  await expect(page.getByText("Sign out")).toBeVisible();
  await page.getByText("Saved jobs", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await card.locator("h3 button").click();
  await page.getByText("Apply now").click();
  await expect(page).toHaveURL(/\/candidate\?apply=\d+$/);
  await page.getByRole("link", { name: "Upload a resume" }).click();
  await expect(page).toHaveURL(/\/candidate\?view=resumes&resumeFor=\d+$/);
  await expect(
    page.getByRole("link", { name: "Back to application" }),
  ).toBeVisible();
  await expect(page.locator('input[type="file"]')).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("Sign out")).toBeVisible();
  await page.getByText("Saved jobs", { exact: true }).click();
  await card.locator(".bookmark").click();
  await expect(page.getByText("No saved jobs yet")).toBeVisible();
  await page.getByText("Sign out").click();
  await expect(page.getByText("Sign in", { exact: true })).toBeVisible();
});
test("Sort and paginate", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Sort by").selectOption("salary_high");
  await expect(page.getByRole("button", { name: "Next" })).toBeEnabled();
  const first = await page.locator("article").first().innerText();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("button", { name: "Previous" })).toBeEnabled();
  expect(await page.locator("article").first().innerText()).not.toBe(first);
});
test("Employer publishing form", async ({ page }) => {
  test.skip(
    !process.env.E2E_EMPLOYER || !process.env.E2E_PASSWORD,
    "Requires a test employer",
  );
  await page.goto("/");
  await page.getByText("Sign in", { exact: true }).click();
  await page.getByLabel("Username").fill(process.env.E2E_EMPLOYER!);
  await page.getByLabel("Password").fill(process.env.E2E_PASSWORD!);
  await page
    .locator("dialog")
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  await expect(page.getByText("Sign out")).toBeVisible();
  await page.getByText("Post a job").click();
  await expect(page).toHaveURL(/\/employer\?view=vacancies&create=1$/);
  await expect(page.getByLabel("Job title")).toBeVisible();
});
