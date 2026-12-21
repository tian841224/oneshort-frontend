// @vitest-environment node
import { expect, it } from 'vitest';
import { cumulativeLayoutShift } from '../e2e/home-metrics.ts';

it('沒有位移時分數為零，不計入使用者輸入引起的位移', () => {
  expect(cumulativeLayoutShift([])).toBe(0);
  expect(cumulativeLayoutShift([{ startTime: 500, value: 1, hadRecentInput: true }])).toBe(0);
});

it('間隔達一秒就另計一組，取總分最高的一組', () => {
  expect(
    cumulativeLayoutShift([
      { startTime: 100, value: 0.05, hadRecentInput: false },
      { startTime: 1099, value: 0.04, hadRecentInput: false },
      { startTime: 1500, value: 0.4, hadRecentInput: true },
      { startTime: 2099, value: 0.08, hadRecentInput: false },
    ]),
  ).toBeCloseTo(0.09);
});

it('連續位移達五秒也另計一組', () => {
  const shifts = Array.from({ length: 11 }, (_, index) => ({
    startTime: index * 500,
    value: 0.01,
    hadRecentInput: false,
  }));
  expect(cumulativeLayoutShift(shifts)).toBeCloseTo(0.1);
});
