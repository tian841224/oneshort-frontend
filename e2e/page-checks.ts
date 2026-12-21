import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export async function watchPolicy({ page }: { page: Page }) {
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      document.documentElement.dataset.cspViolation = event.effectiveDirective;
    });
    new MutationObserver((records) => {
      if (records.some((r) => Array.from(r.addedNodes).some((n) => n.nodeName === 'STYLE'))) {
        document.documentElement.dataset.insertedStyle = 'true';
      }
    }).observe(document, { childList: true, subtree: true });
  });
}

export async function visit(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response?.headers()['content-security-policy']).toContain("style-src 'self';");
}

export async function verifyPage(page: Page) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  const result = await new AxeBuilder({ page }).analyze();
  expect(
    result.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
  ).toEqual([]);
}

export async function checkPolicy(page: Page) {
  expect(await page.locator('html').getAttribute('data-csp-violation')).toBeNull();
  expect(await page.locator('html').getAttribute('data-inserted-style')).toBeNull();
}
