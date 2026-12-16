import { describe, expect, it } from 'vitest';
import { AttendanceStatus } from '@prisma/client';
import { evaluateCheckIn } from '../geofence';
import {
  getJakartaDateRangeStrings,
  getJakartaDayOfWeek,
  isOvernightShift,
  isWorkDay,
  shiftJakartaDateString,
  shouldUseYesterdayOvernightShift,
} from '../shift';

describe('shift utilities', () => {
  it('detects overnight shifts accurately', () => {
    expect(isOvernightShift('08:00', '17:00')).toBe(false);
    expect(isOvernightShift('14:00', '22:00')).toBe(false);
    expect(isOvernightShift('22:00', '06:00')).toBe(true);
    expect(isOvernightShift('23:00', '07:00')).toBe(true);
  });

  it('computes Jakarta ISO weekday and workDays correctly', () => {
    // 2026-12-16 is Wednesday (3)
    const wed = new Date('2026-12-16T12:00:00+07:00');
    expect(getJakartaDayOfWeek(wed)).toBe(3);
    expect(isWorkDay('1,2,3,4,5', wed)).toBe(true);
    expect(isWorkDay('6,7', wed)).toBe(false);

    // 2026-12-20 is Sunday (7)
    const sun = new Date('2026-12-20T12:00:00+07:00');
    expect(getJakartaDayOfWeek(sun)).toBe(7);
  });

  it('shifts date strings and builds date ranges', () => {
    expect(shiftJakartaDateString('2026-12-16', -1)).toBe('2026-12-15');
    expect(shiftJakartaDateString('2026-12-16', 7)).toBe('2026-12-23');
    expect(getJakartaDateRangeStrings('2026-12-16', '2026-12-18')).toEqual([
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
    ]);
  });

  it('resolves yesterday overnight shift only before endTime and when not yet checked in', () => {
    const nightShift = {
      id: 'night',
      name: 'Shift Malam',
      startTime: '22:00',
      endTime: '06:00',
      isOvernight: true,
      gracePeriodMinutes: 15,
      color: '#4f46e5',
    };

    const at0200 = new Date('2026-12-17T02:00:00+07:00');
    const at0700 = new Date('2026-12-17T07:00:00+07:00');

    expect(shouldUseYesterdayOvernightShift(at0200, nightShift, false)).toBe(true);
    expect(shouldUseYesterdayOvernightShift(at0200, nightShift, true)).toBe(false);
    expect(shouldUseYesterdayOvernightShift(at0700, nightShift, false)).toBe(false);
  });

  it('evaluates overnight shift check-in before and after midnight', () => {
    // 21:55 WIB on a 22:00-06:00 shift -> ON_TIME
    const onTime = evaluateCheckIn({
      checkInTime: new Date('2026-12-16T21:55:00+07:00'),
      scheduleStartTime: '22:00',
      scheduleEndTime: '06:00',
      isOvernight: true,
      gracePeriodMinutes: 15,
      allowWfa: false,
      isWfaMode: false,
      distanceMeters: 20,
      radiusMeters: 100,
    });
    expect(onTime.allowed).toBe(true);
    expect(onTime.status).toBe(AttendanceStatus.ON_TIME);
    expect(onTime.lateMinutes).toBe(0);

    // 22:25 WIB on a 22:00-06:00 shift -> LATE 25m
    const lateBeforeMidnight = evaluateCheckIn({
      checkInTime: new Date('2026-12-16T22:25:00+07:00'),
      scheduleStartTime: '22:00',
      scheduleEndTime: '06:00',
      isOvernight: true,
      gracePeriodMinutes: 15,
      allowWfa: false,
      isWfaMode: false,
      distanceMeters: 20,
      radiusMeters: 100,
    });
    expect(lateBeforeMidnight.allowed).toBe(true);
    expect(lateBeforeMidnight.status).toBe(AttendanceStatus.LATE);
    expect(lateBeforeMidnight.lateMinutes).toBe(25);

    // 00:15 WIB after midnight on a 22:00-06:00 shift -> LATE 135m
    const lateAfterMidnight = evaluateCheckIn({
      checkInTime: new Date('2026-12-17T00:15:00+07:00'),
      scheduleStartTime: '22:00',
      scheduleEndTime: '06:00',
      isOvernight: true,
      gracePeriodMinutes: 15,
      allowWfa: false,
      isWfaMode: false,
      distanceMeters: 20,
      radiusMeters: 100,
    });
    expect(lateAfterMidnight.allowed).toBe(true);
    expect(lateAfterMidnight.status).toBe(AttendanceStatus.LATE);
    expect(lateAfterMidnight.lateMinutes).toBe(135);
  });
});
