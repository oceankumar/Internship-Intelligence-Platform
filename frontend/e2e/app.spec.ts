import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import path from "node:path";

const resume = path.resolve(__dirname, "../../backend/app/samples/fullstack.txt");
const phone = (page: Page) => (page.viewportSize()?.width || 0) < 1024;

async function start(page: Page) {
  await page.goto("/start");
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

test("tailor to a pasted job, dismiss an edit, and save the version", async ({ page }) => {
  await toMatches(page);
  await page.goto("/tailor");
  await page.getByLabel("Job description or link").fill("Full Stack Intern in Bengaluru. Requirements: React.js and TypeScript, Node.js and PostgreSQL, Docker, AWS and REST APIs. You will build product features with our small team every week.");
  await page.getByRole("button", { name: "Tailor my resume" }).click();
  const paper = page.getByLabel("Your resume");
  await expect(paper.locator("ins", { hasText: "Owned" })).toBeVisible();
  await paper.getByRole("button", { name: /^Dismiss this edit/ }).last().click();
  await expect(paper.getByRole("button", { name: /^Keep this edit/ })).toHaveCount(1);
  await page.getByRole("button", { name: "AWS" }).click();
  await expect(page.getByRole("button", { name: "AWS" })).toHaveCount(0);
  await expect(paper).toContainText("AWS");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Word/ }).click()]);
  expect(file.suggestedFilename()).toMatch(/^Aarav_Mehta_.*\.docx$/);
  await page.getByRole("button", { name: "Save with this job" }).click();
  await page.goto("/tracker");
  await expect(page.getByText("Tailored resume saved")).toBeVisible();
});

test("one-click fixes raise the ATS score", async ({ page }) => {
  await toMatches(page);
  await page.goto("/ats");
  const score = async () => Number(await page.getByLabel("Score").locator("p").first().innerText());
  await expect(page.getByRole("button", { name: "Fix all" })).toBeVisible();
  const before = await score();
  await page.getByRole("button", { name: "Fix all" }).click();
  await expect(page.getByRole("button", { name: "Fix all" })).toHaveCount(0);
  expect(await score()).toBeGreaterThan(before);
  await expect(page.getByText("What hiring software reads")).toBeVisible();
});

test("build a first resume from rough notes", async ({ page }) => {
  await page.goto("/builder");
  await page.getByLabel("Your name").fill("Priya Nair");
  await page.getByLabel("The job you want").fill("Data Analyst");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel(/Degree/).fill("B.Sc. Statistics | Pune City College | 2023 - 2026");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Project name").fill("Loan Risk Model");
  await page.getByLabel("What did you do?").fill("made a loan risk model in excel");
  await expect(page.getByLabel("Your resume")).toContainText("Built a loan risk model in excel");
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel(/Skills/).fill("SQL, Excel, Power BI");
  await expect(page.getByLabel("Your resume")).toContainText("Power BI");
  await page.getByRole("button", { name: "Use this resume" }).click();
  await expect(page.getByRole("heading", { name: "Your ATS score" })).toBeVisible();
});

test("a scam message is called out", async ({ page }) => {
  await page.goto("/job-check");
  await page.getByLabel("Job link or message").fill("You are selected for Amazon without interview! Pay Rs 999 registration fee and WhatsApp hr.amazon@gmail.com");
  await page.getByRole("button", { name: "Check it" }).click();
  await expect(page.locator("#verdict")).toContainText("warning signs");
  await expect(page.locator("#verdict")).toContainText("It asks you to pay");
});

test("the character performs the hero, then follows the page down", async ({ page }) => {
  await page.goto("/");
  const y = () => page.locator(".mk").evaluate((e) => e.getBoundingClientRect().top + scrollY);
  await expect.poll(y).toBeGreaterThan(50);
  const first = await y();
  await expect(page.getByText("Ready. Your click.")).toBeAttached();
  for (const id of ["tailor", "ats"]) {
    await page.locator(`#${id}`).evaluate((e) => e.scrollIntoView());
    await expect.poll(y, { timeout: 8000 }).toBeGreaterThan(first + 1200);
    await expect.poll(() => page.locator(".mk").evaluate((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }), { timeout: 8000 }).toBe(true);
  }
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
  await page.goto("/start");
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
  await page.goto("/ats");
  await page.getByRole("button", { name: "Delete my data" }).click();
  await page.getByRole("button", { name: "Yes, delete everything" }).click();
  await expect(page.getByRole("heading", { name: "Check your ATS score" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("internai.v4"))).not.toContain("Aarav");
});

for (const theme of ["light", "dark"] as const) {
  test(`every page is accessible in ${theme}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((t) => localStorage.setItem("internai.theme", t), theme);
    await toMatches(page);
    const wrong: string[] = [];
    for (const url of ["/matches", "/", "/start", "/tailor", "/ats", "/builder", "/copilot", "/demo-form", "/job-check", "/tracker", "/privacy", "/market", "/how-it-works"]) {
      if (url !== "/matches") await page.goto(url);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
      const found = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      wrong.push(...found.violations.map((v) => `${url} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 140)).join(" | ")}`));
      await noOverflow(page);
    }
    expect(wrong).toEqual([]);
  });
}

test("old links still land somewhere useful, and unknown API paths don't", async ({ page, request }) => {
  await page.goto("/applications");
  await expect(page).toHaveURL(/\/tracker$/);
  await page.goto("/resume");
  await expect(page).toHaveURL(/\/ats$/);
  await page.goto("/check");
  await expect(page).toHaveURL(/\/tailor$/);
  expect((await request.get("/api/secrets")).status()).toBe(404);
  expect((await request.post("/api/match", { headers: { origin: "https://evil.test" }, data: {} })).status()).toBe(403);
});
