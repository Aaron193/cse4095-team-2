// Layout for the demo screen (task P3-C5): the map and combat screens fit 1280×720 and
// 1920×1080 with no scrollbars, the fight with a full hand of MAX_HAND cards. Screenshots are
// written to test-results/layout/ for the pull request.
import { expect, test } from '@playwright/test';

const SIZES = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
];
const SCREENS = ['combat', 'map'] as const;

for (const size of SIZES) {
  for (const screen of SCREENS) {
    test(`${screen} fits ${size.width}x${size.height} without scrolling`, async ({
      page,
      browserName,
    }) => {
      await page.setViewportSize(size);
      await page.goto(`/layout-check?screen=${screen}`);
      if (screen === 'combat') {
        await expect(
          page.getByRole('list', { name: 'Your hand' }).getByRole('article'),
        ).toHaveCount(10);
        await expect(page.getByRole('button', { name: /end turn/i })).toBeVisible();
      } else {
        await expect(page.getByRole('list', { name: 'Sites' })).toBeAttached();
      }
      await expect(page.getByTestId('run-mode')).toHaveText('Official run');
      // Fonts and images settle before measuring.
      await page.evaluate(() => document.fonts.ready);

      const overflow = await page.evaluate(() => {
        const root = document.scrollingElement ?? document.documentElement;
        return {
          x: root.scrollWidth - root.clientWidth,
          y: root.scrollHeight - root.clientHeight,
        };
      });
      expect(overflow, 'no horizontal or vertical scrollbar').toEqual({ x: 0, y: 0 });

      // Every card of the hand and the End turn button are inside the viewport. A fanned card
      // is rotated, so its bounding box may poke a few pixels past an edge at a corner.
      const slack = 4;
      if (screen === 'combat') {
        const boxes = [
          ...(await page.getByRole('list', { name: 'Your hand' }).getByRole('listitem').all()),
          page.getByRole('button', { name: /end turn/i }),
        ];
        for (const box of boxes) {
          const rect = await box.boundingBox();
          expect(rect).not.toBeNull();
          expect(rect!.x).toBeGreaterThanOrEqual(-slack);
          expect(rect!.y).toBeGreaterThanOrEqual(-slack);
          expect(rect!.x + rect!.width).toBeLessThanOrEqual(size.width + slack);
          expect(rect!.y + rect!.height).toBeLessThanOrEqual(size.height + slack);
        }
      }

      // The Official or Practice badge is fixed over the screen; it covers no button and no
      // status figure (task P4-C1: below 100rem it covered the map's Deck button).
      const covered = await page.evaluate(() => {
        const badge = document.querySelector('[data-testid="run-mode"]')!.getBoundingClientRect();
        const targets = document.querySelectorAll('main button, main a, .map__stat, .map__place');
        return Array.from(targets)
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.width > 0 &&
              r.left < badge.right &&
              r.right > badge.left &&
              r.top < badge.bottom &&
              r.bottom > badge.top
            );
          })
          .map((el) => el.textContent?.trim() ?? el.tagName);
      });
      expect(covered, 'nothing under the run badge').toEqual([]);

      await page.screenshot({
        path: `test-results/layout/${screen}-${size.width}x${size.height}-${browserName}.png`,
      });
    });
  }
}
