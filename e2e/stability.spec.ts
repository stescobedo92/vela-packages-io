import { expect, test } from './fixtures';

/* What Lighthouse calls cumulative layout shift, for the pages that most people open first. 0.1 is its limit for "good". */
for (const [width, height] of [[390, 800], [1280, 900]]) {
  test(`nothing moves while a page loads: ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // Answers that take as long as on a slow connection show what the page does while it waits.
    await page.route('**/api/v1/**', async (route) => {
      await new Promise((done) => setTimeout(done, 300));
      await route.continue();
    });
    await page.addInitScript(() => {
      const total = window as unknown as { moved: number };
      total.moved = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) total.moved += (entry as unknown as { value: number }).value;
      }).observe({ type: 'layout-shift', buffered: true });
    });

    for (const path of ['/', '/packages?q=http', '/packages/acme.math', '/packages/acme.math?tab=versions', '/profiles/ana', '/stats', '/docs']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      expect(await page.evaluate(() => (window as unknown as { moved: number }).moved), path).toBeLessThan(0.05);
    }
  });
}

test('the docs show no command before the registry has said its address and fingerprint', async ({ page }) => {
  let answer = () => {};
  const asked = new Promise<void>((done) => (answer = done));
  await page.route('**/api/v1/site', async (route) => {
    await asked;
    await route.continue();
  });
  await page.goto('/docs');
  await expect(page.getByRole('heading', { name: 'Set up this registry' })).toBeVisible();
  await expect(page.getByText('vela package trust')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Copy the trust command' })).toHaveCount(0);
  answer();
  await expect(page.getByText(/vela package trust .* --fingerprint (?!0{64})[0-9a-f]{64}/)).toBeVisible();
});
