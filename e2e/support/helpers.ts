import { expect, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

function getAuthLoginEndpoint(): string {
  return process.env.CLOIE_CI_TEST_ENABLED === "true"
    ? "/api/auth/ci-test-login"
    : "/api/auth/dev-login";
}

/**
 * Sign in through the isolated test-auth cookie path (no OAuth UI automation):
 * In development: POST /api/auth/dev-login sets the httpOnly cloie_dev_auth cookie.
 * In production CI: POST /api/auth/ci-test-login sets the httpOnly cloie_ci_test_auth cookie
 * (isolated signed session restricted to the disposable seeded catalog). Both paths
 * resolve through the normal System CLOIE session and authorization (account state,
 * SystemRole, Authorized Program, Course Assignment, roster, eligibility).
 */
export async function loginAs(page: Page, email: string): Promise<void> {
  const endpoint = getAuthLoginEndpoint();
  const response = await page.request.post(endpoint, { data: { email } });
  expect(response.ok(), `${endpoint} failed for ${email}`).toBeTruthy();
}

export async function searchForMissingEvaluation(page: Page): Promise<void> {
  await waitForStableState(page);
  await page.getByRole("searchbox", { name: "Search evaluations" }).fill("zzzz-no-match");
  await expect(page).toHaveURL(/[?&]q=zzzz-no-match(?:&|$)/);
  await expect(page.getByText("No matching evaluations", { exact: true })).toBeVisible();
}

/**
 * Wait until the App Router transition settles: network idle and no aria-*
 * attributes on <html> (Next.js sets aria-busy during transitions, which axe
 * flags on :root and visual shots would catch mid-transition).
 */
export async function waitForStableState(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => {
    const root = document.documentElement;
    return Array.from(root.attributes).every((attribute) => !attribute.name.startsWith("aria-"));
  });
}

/**
 * Waits until `locator`'s subtree has no running or pending CSS animation.
 *
 * `getBoundingClientRect()` reports the *transformed* box, so an option row
 * measured while its popup's entrance animation is still running comes back
 * scaled down (`zoom-in-95` renders the popup at 0.95). The control was never
 * undersized — the sample raced the animation. Waiting for the animation to
 * settle measures the real layout box, which keeps touch-target thresholds
 * meaningful instead of hiding them.
 */
export async function waitForAnimationsToSettle(locator: Locator): Promise<void> {
  await locator.evaluate(async (element) => {
    const animations = element.getAnimations({ subtree: true }).filter((animation) => {
      if (animation.playState === "paused") return false;
      const endTime = animation.effect?.getComputedTiming().endTime;
      return typeof endTime === "number" && Number.isFinite(endTime);
    });
    if (animations.length === 0) return;

    const maxDurationMs = Math.max(
      ...animations.map((animation) => Number(animation.effect?.getComputedTiming().endTime ?? 0))
    );
    // Headless Firefox can leave off-viewport CSS transitions pending
    // indefinitely (e.g. table rows after a theme switch), so bound the wait
    // to the longest reported animation duration plus headroom.
    const capMs = Math.min(maxDurationMs + 250, 2_000);
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, capMs);
      void Promise.all(
        animations.map((animation) => animation.finished.catch(() => undefined))
      ).finally(() => {
        window.clearTimeout(timer);
        resolve();
      });
    });
  });
}

/** §49 accessibility sweep: no serious/critical WCAG A/AA violations. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  // Scan only the stable page state, never a loading shell or a transition
  // (§19 testing decision).
  await waitForStableState(page);
  await waitForAnimationsToSettle(page.locator("body"));
  // Base UI intentionally gives Safari/WebKit focus-trap sentinels role="button"
  // without a label so VoiceOver virtual cursor triggers focus (mui/base-ui#5237).
  const results = await new AxeBuilder({ page })
    .exclude("[data-base-ui-focus-guard]")
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  const blocking = results.violations.filter(
    (violation) => violation.impact === "serious" || violation.impact === "critical"
  );
  const summary = blocking.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.length,
    help: violation.help,
    targets: violation.nodes.slice(0, 3).map((node) => node.target),
  }));
  expect(summary, JSON.stringify(summary, null, 2)).toEqual([]);
}

/**
 * Student wizard Likert interaction: click the descriptor label inside the
 * radiogroup for the given prompt (mirrors a real user choosing a rating).
 */
export async function rateQuestion(page: Page, prompt: string, label: string): Promise<void> {
  const group = page.getByRole("group", { name: prompt });
  await group.getByText(label, { exact: true }).click();
  await expect(group.getByRole("radio", { checked: true })).toHaveCount(1);
}

/** Assert a student wizard Likert question has no selected rating. */
export async function expectQuestionUnanswered(page: Page, prompt: string): Promise<void> {
  const group = page.getByRole("group", { name: prompt });
  await expect(group.getByRole("radio", { checked: true })).toHaveCount(0);
}

/** Horizontal-overflow guard: no document/body scroll width beyond the viewport. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const body = document.body;
    return Math.max(doc.scrollWidth - window.innerWidth, body.scrollWidth - window.innerWidth);
  });
  expect(overflow, `horizontal overflow of ${overflow}px`).toBeLessThanOrEqual(0);
}

/**
 * Locate a table row by its respondent cell, matching the display name as
 * literal text so names containing regex metacharacters cannot mis-select.
 */
export function respondentRow(page: Page, name: string) {
  return page.getByRole("row").filter({
    has: page.getByRole("cell", { name, exact: true }),
  });
}
