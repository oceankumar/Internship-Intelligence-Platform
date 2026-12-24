import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import path from "node:path";

const resume = path.resolve(__dirname, "../../backend/app/samples/fullstack.txt");
const phone = (page: Page) => (page.viewportSize()?.width || 0) < 1024;

async function start(page: Page) {
  await page.goto("/");
  await page.getByLabel("Resume file").setInputFiles(resume);
  await expect(page.getByRole("heading", { name: "Aarav, what are you looking for?" })).toBeVisible();
}
async function toMatches(page: Page) {
  await start(page);
  await page.getByRole("button", { name: /Find my matches/ }).click();
  await expect(page.getByRole("heading", { name: /good match/ })).toBeVisible();
  await expect(page.locator("[data-job]").first()).toBeVisible();
}
const noOverflow = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/status of (4\d\d|50[23])/.test(m.text())) errors.push(m.text()); });
  (page as Page & { errors?: string[] }).errors = errors;
});
test.afterEach(async ({ page }) => { expect((page as Page & { errors?: string[] }).errors).toEqual([]); });

test("upload, confirm preferences, and read a match", async ({ page }) => {
  await start(page);
  await expect(page.getByRole("button", { name: "Internship", exact: true })).toHaveAttribute("aria-pressed", "true");
  const titles = page.getByRole("combobox", { name: "Job titles" });
  await titles.fill("machine"); await titles.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Machine Learning Engineer" })).toBeVisible();
  await page.getByRole("button", { name: /Find my matches/ }).click();
  const first = page.locator("[data-job]").first();
  await expect(first).toBeVisible();
  await expect(first).toContainText(/\d+%\s*match/);
  await expect(page.getByText("% shows how well each job fits your resume")).toBeVisible();
  const scores = await page.locator("[data-job] [data-score]").evaluateAll((n) => n.slice(0, 5).map((e) => Number(e.getAttribute("data-score"))));
  expect(scores[0]).toBeGreaterThanOrEqual(scores[4]);
  await first.click();
  const detail = page.getByLabel("Selected job");
  await expect(detail.getByRole("link", { name: "Apply", exact: true })).toHaveAttribute("href", /^https?:/);
  await expect(detail.getByText("Skills", { exact: true })).toBeHidden();
  await detail.getByText(/^How we got \d+%$/).click();
  await expect(detail.getByText("Skills", { exact: true })).toBeVisible();
  await expect(detail.getByText(/This job matches your resume \d+% out of 100%/)).toBeVisible();
  // On desktop the page itself must not scroll: only the two panels do.
  if (!phone(page)) expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  await noOverflow(page);
});

test("save, move through stages, and keep it after a reload", async ({ page }) => {
  await toMatches(page);
  const row = page.locator("[data-job]").first();
  const title = (await row.locator(".font-semibold").first().textContent())!;
  await row.click();
  await page.getByLabel("Selected job").getByRole("button", { name: "Save", exact: true }).click();
  await page.getByLabel("Application stage").selectOption("applied");
  await page.goto("/tracker");
  await expect(page.getByLabel("Applied", { exact: true }).getByText(title)).toBeVisible();
  await page.getByRole("button", { name: new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().click();
  await page.getByLabel("Notes").fill("Spoke to a recruiter");
  await page.reload();
  await page.getByRole("button", { name: new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first().click();
  await expect(page.getByLabel("Notes")).toHaveValue("Spoke to a recruiter");
  await noOverflow(page);
});

test("filters open on demand and narrow the list", async ({ page }) => {
  await toMatches(page);
  await expect(page.getByRole("button", { name: "Remote", exact: true })).toBeHidden();
  await page.getByRole("button", { name: "Filters" }).click();
  await page.getByRole("button", { name: "Good fit", exact: true }).click();
  await expect(page.getByRole("button", { name: "Filters (1)" })).toBeVisible();
  const scores = await page.locator("[data-job] [data-score]").evaluateAll((n) => n.map((e) => Number(e.getAttribute("data-score"))));
  expect(Math.min(...scores)).toBeGreaterThanOrEqual(64);
});

test("dismiss a role and undo it", async ({ page }) => {
  await toMatches(page);
  const id = await page.locator("[data-job]").first().getAttribute("data-job");
  await page.locator("[data-job]").first().click();
  await page.getByRole("button", { name: "Not for me" }).click();
  await expect(page.locator(`[data-job="${id}"]`)).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  if (phone(page)) await expect(page.locator(`[data-job="${id}"]`)).toHaveCount(1); else await expect(page.locator(`[data-job="${id}"]`)).toBeVisible();
});

test("application kit is built from the resume", async ({ page }) => {
  await toMatches(page);
  await page.locator("[data-job]").first().click();
  await page.getByRole("tab", { name: "Application kit" }).click();
  await expect(page.getByLabel("Cover letter")).toHaveValue(/Aarav Mehta/);
  await expect(page.getByText("Lead with these")).toBeVisible();
});

test("check a pasted job", async ({ page }) => {
  await toMatches(page);
  await page.goto("/check");
  await page.getByLabel("Job description or link").fill("Backend intern in Bengaluru. Requirements: strong Python and SQL, experience with FastAPI, Docker, Kubernetes and AWS. You will build REST APIs with the team every day. Stipend: INR 30,000 per month.");
  await page.getByRole("button", { name: "Check the fit" }).click();
  const result = page.locator("#result");
  await expect(result.getByText("₹30k / month")).toBeVisible();
  await expect(result.getByText("AWS").first()).toBeVisible();
});

test("opens light even on a dark device, and remembers dark once chosen", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("a broken file explains itself and nothing is lost", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Resume file").setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 broken") });
  await expect(page.getByRole("alert").filter({ hasText: "PDF" })).toContainText("couldn't be read");
});

test("a server hiccup is retried without the visitor noticing", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/resume**", (route) => (++calls === 1 ? route.fulfill({ status: 502, json: { error: "nope" } }) : route.continue()));
  await start(page);
  expect(calls).toBe(2);
});

test("deleting data really clears the browser", async ({ page }) => {
  await toMatches(page);
  await page.goto("/resume");
  await page.getByRole("button", { name: "Delete my data" }).click();
  await page.getByRole("button", { name: "Yes, delete everything" }).click();
  await expect(page.getByRole("heading", { name: "Upload your resume" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("internai.v4"))).not.toContain("Aarav");
});

for (const theme of ["light", "dark"] as const) {
  test(`every page is accessible in ${theme}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((t) => localStorage.setItem("internai.theme", t), theme);
    await toMatches(page);
    for (const url of ["/matches", "/", "/check", "/tracker", "/resume", "/market", "/how-it-works"]) {
      if (url !== "/matches") await page.goto(url);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
      const found = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(found.violations.map((v) => `${url} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 140)).join(" | ")}`)).toEqual([]);
      await noOverflow(page);
    }
  });
}

test("old links still land somewhere useful, and unknown API paths don't", async ({ page, request }) => {
  await page.goto("/applications");
  await expect(page).toHaveURL(/\/tracker$/);
  expect((await request.get("/api/secrets")).status()).toBe(404);
  expect((await request.post("/api/match", { headers: { origin: "https://evil.test" }, data: {} })).status()).toBe(403);
});
