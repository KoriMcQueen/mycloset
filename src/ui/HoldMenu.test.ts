import { expect, it } from 'vitest';
import { arc } from './HoldMenu';

it('keeps every button on the screen, apart and off the finger', () => {
  const screen = { w: 393, h: 852 };
  for (let x = 12; x < 393; x += 20) for (let y = 120; y < 780; y += 30) {
    const spots = arc(x, y, 3, screen);
    for (const [n, s] of spots.entries()) {
      expect(s.x).toBeGreaterThanOrEqual(38);
      expect(s.x).toBeLessThanOrEqual(355);
      expect(Math.hypot(s.x - x, s.y - y)).toBeGreaterThan(50);
      for (const o of spots.slice(n + 1)) expect(Math.hypot(s.x - o.x, s.y - o.y)).toBeGreaterThan(58);
    }
  }
});
