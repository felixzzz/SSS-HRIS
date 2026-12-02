import { describe, expect, it } from 'vitest';
import { AttendanceStatus } from '@prisma/client';
import {
  calculateDistanceMeters,
  evaluateCheckIn,
  getJakartaMinutesOfDay,
} from '../geofence';

describe('geofence & attendance evaluation', () => {
  it('computes Haversine distance accurately for nearby points', () => {
    // ~0m for identical coords
    expect(calculateDistanceMeters(-6.225014, 106.809547, -6.225014, 106.809547)).toBe(0);

    // ~111m for 0.001 deg latitude delta
    const dist = calculateDistanceMeters(-6.225, 106.809, -6.226, 106.809);
    expect(dist).toBeGreaterThan(100);
    expect(dist).toBeLessThan(120);
  });

  it('parses Asia/Jakarta minutes of day correctly', () => {
    // 01:00 UTC = 08:00 WIB = 480 minutes
    const date = new Date('2026-12-02T01:00:00.000Z');
    expect(getJakartaMinutesOfDay(date)).toBe(480);
  });

  it('marks ON_TIME within grace period and inside radius', () => {
    // 08:10 WIB = 01:10 UTC
    const res = evaluateCheckIn({
      checkInTime: new Date('2026-12-02T01:10:00.000Z'),
      scheduleStartTime: '08:00',
      gracePeriodMinutes: 15,
      allowWfa: false,
      isWfaMode: false,
      distanceMeters: 45,
      radiusMeters: 150,
    });
    expect(res.allowed).toBe(true);
    expect(res.status).toBe(AttendanceStatus.ON_TIME);
    expect(res.lateMinutes).toBe(0);
  });

  it('marks LATE when exceeding grace period', () => {
    // 08:25 WIB = 01:25 UTC
    const res = evaluateCheckIn({
      checkInTime: new Date('2026-12-02T01:25:00.000Z'),
      scheduleStartTime: '08:00',
      gracePeriodMinutes: 15,
      allowWfa: false,
      isWfaMode: false,
      distanceMeters: 45,
      radiusMeters: 150,
    });
    expect(res.allowed).toBe(true);
    expect(res.status).toBe(AttendanceStatus.LATE);
    expect(res.lateMinutes).toBe(25);
  });

  it('rejects check-in outside radius when not in WFA mode', () => {
    const res = evaluateCheckIn({
      checkInTime: new Date('2026-12-02T00:55:00.000Z'),
      scheduleStartTime: '08:00',
      gracePeriodMinutes: 15,
      allowWfa: true,
      isWfaMode: false,
      distanceMeters: 300,
      radiusMeters: 150,
    });
    expect(res.allowed).toBe(false);
  });

  it('allows WFA check-in outside radius when allowWfa is true', () => {
    const res = evaluateCheckIn({
      checkInTime: new Date('2026-12-02T00:55:00.000Z'),
      scheduleStartTime: '08:00',
      gracePeriodMinutes: 15,
      allowWfa: true,
      isWfaMode: true,
      distanceMeters: 5000,
      radiusMeters: 150,
    });
    expect(res.allowed).toBe(true);
    expect(res.status).toBe(AttendanceStatus.WFA);
  });
});
