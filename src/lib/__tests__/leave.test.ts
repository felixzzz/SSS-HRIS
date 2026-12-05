import { describe, expect, it } from 'vitest';
import { countLeaveDays } from '../leave';

describe('leave working days calculation', () => {
  it('counts Mon-Fri working days and skips weekends', () => {
    // 2026-12-04 (Fri) to 2026-12-07 (Mon) => Fri + Mon = 2 working days
    expect(countLeaveDays('2026-12-04', '2026-12-07', '1,2,3,4,5')).toBe(2);
  });

  it('excludes national holidays falling on working days', () => {
    const holidays = new Set(['2026-12-25']); // Friday Christmas
    // 2026-12-24 (Thu) to 2026-12-28 (Mon) => Thu + Mon = 2 days (Fri skipped)
    expect(
      countLeaveDays('2026-12-24', '2026-12-28', '1,2,3,4,5', holidays)
    ).toBe(2);
  });

  it('returns 0 if endDate is before startDate', () => {
    expect(countLeaveDays('2026-12-10', '2026-12-05', '1,2,3,4,5')).toBe(0);
  });
});
