import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const demoEnabled = process.env.E2E_DEMO === "1";

test.describe("Interactive portfolio demo", () => {
  test.skip(!demoEnabled, "Set E2E_DEMO=1 to test an isolated demo deployment");

  const search = async (page: Page, title: string) => {
    await page.getByLabel("Keywords").fill(title);
    await page.getByRole("button", { name: "Search jobs" }).click();
  };

  test("both workspaces fit narrow layouts and expose keyboard navigation", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Explore as Candidate" }).click();
    await expect(
      page.getByRole("heading", { name: "Candidate dashboard" }),
    ).toBeVisible();
    const textDirection = page.getByRole("button", { name: "Text direction" });
    await textDirection.click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await textDirection.click();
    await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
    await page.reload();

    async function checkLayout() {
      const skip = page.getByRole("link", { name: "Skip to content" });
      await page.keyboard.press("Tab");
      await expect(skip).toBeFocused();
      const target = await skip.getAttribute("href");
      expect(target).toMatch(/^#/);
      await expect(page.locator(target!)).toHaveCount(1);

      for (const width of [1440, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
        await expect(page.getByRole("main")).toBeVisible();
      }
    }

    await page.emulateMedia({ reducedMotion: "reduce" });
    await checkLayout();
    await page.getByRole("button", { name: "Menu" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Switch to Employer" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Employer workspace" }),
    ).toBeVisible();
    await checkLayout();
  });

  test("publish, apply, interview, switch perspectives, isolate and reset", async ({
    page,
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const title = "Synthetic QA Engineer " + randomUUID().slice(0, 8);
    await page.goto("/");
    await page.getByRole("button", { name: "Explore as Employer" }).click();
    await expect(page).toHaveURL(/\/employer\/?$/);
    await expect(
      page.getByRole("heading", { name: "Employer workspace" }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Post a job" }).last().click();
    await page.getByLabel("Job title").fill(title);
    await page
      .getByRole("combobox", { name: "Location", exact: true })
      .selectOption("London");
    await page
      .getByRole("combobox", { name: "Job type", exact: true })
      .selectOption("full_time");
    await page
      .getByRole("combobox", { name: "Experience level", exact: true })
      .selectOption("mid");
    await page
      .getByLabel("Description", { exact: true })
      .fill("Write acceptance tests for a fictional recruitment team.");
    await page.getByLabel("Minimum salary (£)").fill("45000");
    await page.getByLabel("Maximum salary (£)").fill("60000");
    await page.getByLabel("Require a cover letter").check();
    const [vacancy] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname === "/api/v1/vacancies/",
      ),
      page.getByRole("button", { name: "Publish vacancy" }).click(),
    ]);
    expect(vacancy.status()).toBe(201);
    const { id: jobId, is_published: published } = await vacancy.json();
    expect(published).toBe(true);
    await expect(page.getByRole("textbox", { name: "Job title" })).toHaveValue(
      title,
    );
    await expect(page.getByText("Published", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Switch to Candidate" }).click();
    await expect(page).toHaveURL(/\/candidate\/?$/);
    await page.getByRole("link", { name: "Find jobs" }).first().click();
    await search(page, title);
    const card = page.locator("article").filter({ hasText: title });
    await expect(card).toHaveCount(1);
    await card
      .getByRole("button", { name: "Save " + title, exact: true })
      .click();
    await expect(
      card.getByRole("button", { name: "Unsave " + title }),
    ).toHaveAttribute("aria-pressed", "true");
    await card.getByRole("button", { name: title, exact: true }).click();
    await page.getByRole("link", { name: "Apply now" }).click();
    await expect(page).toHaveURL(new RegExp(`/candidate\\?apply=${jobId}`));

    const createSample = page.getByRole("button", {
      name: "Create sample resume",
    });
    await createSample.click();
    await page
      .getByLabel("Cover letter")
      .fill("This fictional application verifies the full hiring workflow.");
    const [application] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname === "/api/v1/applications/",
      ),
      page.getByRole("button", { name: "Submit application" }).click(),
    ]);
    expect(application.status()).toBe(201);
    const { id: applicationId } = await application.json();
    await expect(
      page.getByRole("heading", { name: "Application submitted" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Switch to Employer" }).click();
    await expect(page).toHaveURL(/\/employer\/?$/);
    await page.getByRole("link", { name: "Applicants", exact: true }).click();
    const reviewLink = page
      .getByRole("link", { name: "Review application" })
      .and(page.locator(`[href$="application=${applicationId}"]`));
    await expect(reviewLink).toBeVisible();
    await reviewLink.click();
    await expect(
      page.getByText(
        "This fictional application verifies the full hiring workflow.",
        {
          exact: true,
        },
      ),
    ).toBeVisible();

    const snapshot = await page.request.get(
      `/api/v1/applications/${applicationId}/resume/`,
    );
    expect(snapshot.ok()).toBe(true);
    expect(snapshot.headers()["content-disposition"]).toContain("attachment");
    expect((await snapshot.body()).subarray(0, 5).toString()).toBe("%PDF-");
    const privateNote = "Strong portfolio for this fictional role.";
    await page.getByLabel("Add a note").fill(privateNote);
    await page.getByRole("button", { name: "Save note", exact: true }).click();
    await expect(page.getByText(privateNote, { exact: true })).toBeVisible();
    await page
      .getByRole("combobox", { name: "Application status", exact: true })
      .selectOption("interview");
    const interviewDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    await page.getByLabel("Interview date").fill(interviewDate);
    await page.getByLabel("Interview time").fill("14:30");
    const [status] = await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "PATCH" &&
          new URL(response.url()).pathname ===
            `/api/v1/applications/${applicationId}/status/`,
      ),
      page.getByRole("button", { name: "Save status" }).click(),
    ]);
    expect(status.ok()).toBe(true);
    expect(await status.json()).toMatchObject({
      status: "interview",
      interview_date: interviewDate,
      interview_time: "14:30:00",
    });

    await page.getByRole("button", { name: "Switch to Candidate" }).click();
    await page.getByRole("link", { name: "Applications", exact: true }).click();
    await page
      .locator(`a[href$="application=${applicationId}"]`)
      .first()
      .click();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(
      page.getByText("Interview", { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Interview details" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Application timeline" }),
    ).toBeVisible();

    await page.reload();
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    const persisted = await page.request.get(
      `/api/v1/applications/${applicationId}/`,
    );
    expect(persisted.ok()).toBe(true);
    const candidateRecord = await persisted.json();
    expect(candidateRecord.notes ?? []).toEqual([]);
    expect(candidateRecord).toMatchObject({
      status: "interview",
      interview_date: interviewDate,
      interview_time: "14:30:00",
    });

    await page
      .getByRole("link", { name: "Notifications", exact: true })
      .first()
      .click();
    await expect(
      page.getByText("Interview scheduled for " + title),
    ).toBeVisible();

    const visitor = await browser.newContext({ baseURL });
    try {
      const other = await visitor.newPage();
      await other.goto("/");
      await other.getByRole("button", { name: "Explore as Candidate" }).click();
      await expect(other).toHaveURL(/\/candidate\/?$/);
      await other.getByRole("link", { name: "Find jobs" }).first().click();
      await search(other, title);
      await expect(other.getByText("No matching jobs")).toBeVisible();
      for (const resource of [
        `jobs/${jobId}`,
        `applications/${applicationId}`,
        `applications/${applicationId}/resume`,
      ]) {
        const denied = await other.request.get(`/api/v1/${resource}/`);
        expect(denied.status()).toBe(404);
      }
    } finally {
      await visitor.close();
    }

    await page.getByRole("button", { name: "Reset demo", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Reset demo", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Candidate dashboard" }),
    ).toBeVisible();
    expect((await page.request.get(`/api/v1/jobs/${jobId}/`)).status()).toBe(
      404,
    );
    expect(
      (
        await page.request.get(`/api/v1/applications/${applicationId}/`)
      ).status(),
    ).toBe(404);
  });
});
