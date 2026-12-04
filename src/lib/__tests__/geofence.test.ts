import { describe, expect, it } from 'vitest';
import { AttendanceStatus } from '@prisma/client';
import {
  buildJakartaDateTime,
  calculateDistanceMeters,
  evaluateCheckIn,
  findNearestWorkLocation,
  getJakartaMinutesOfDay,
  MAX_GPS_ACCURACY_METERS,
} from '../geofence';

describe('geofence & attendance evaluation', () => {
  it('computes Haversine distance accurately for nearby points', () => {
    expect(calculateDistanceMeters(-6.225014, 106.809547, -6.225014, 106.809547)).toBe(0);

    const dist = calculateDistanceMeters(-6.225, 106.809, -6.226, 106.809);
    expect(dist).toBeGreaterThan(100);
    expect(dist).toBeLessThan(120);
  });

  it('finds nearest active work location accurately', () => {
    const locations = [
      { id: 'loc-1', name: 'Jakarta', latitude: -6.225, longitude: 106.809, radiusMeters: 100 },
      { id: 'loc-2', name: 'Bekasi', latitude: -6.288, longitude: 107.147, radiusMeters: 150 },
    ];
    const nearest = findNearestWorkLocation(-6.2252, 106.8091, locations);
    expect(nearest?.location.id).toBe('loc-1');
    expect(nearest?.distanceMeters).toBeLessThan(50);
  });

  it('parses and builds Asia/Jakarta timestamps accurately', () => {
    const date = buildJakartaDateTime('2026-12-02', '08:00');
    expect(date.toISOString()).toBe('2026-12-02T01:00:00.000Z');
    expect(getJakartaMinutesOfDay(date)).toBe(480);
  });

  it('marks ON_TIME within grace period, inside radius, and accurate GPS', () => {
    const res = evaluateCheckIn({
      checkInTime: new Date('2026-12-02T01:10:00.000Z'),
      scheduleStartTime: '08:00',
      gracePeriodMinutes: 15,
      allowWfa: false,
      isWfaMode: false,
      distanceMeters: 45,
      radiusMeters: 150,
      accuracyMeters: 18,
    });
    expect(res.allowed).toBe(true);
    expect(res.status).toBe(AttendanceStatus.ON_TIME);
    expect(res.lateMinutes).toBe(0);
  });

  it('rejects check-in when GPS accuracy exceeds MAX_GPS_ACCURACY_METERS', () => {
    const res = evaluateCheckIn({
      checkInTime: new Date('2026-12-02T00:55:00.000Z'),
      scheduleStartTime: '08:00',
      gracePeriodMinutes: 15,
      allowWfa: false,
      isWfaMode: false,
      distanceMeters: 20,
      radiusMeters: 150,
      accuracyMeters: MAX_GPS_ACCURACY_METERS + 50,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toContain('Akurasi GPS terlalu rendah');
  });

  it('marks LATE when exceeding grace period', () => {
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
      accuracyMeters: 250,
    });
    expect(res.allowed).toBe(true);
    expect(res.status).toBe(AttendanceStatus.WFA);
  });
});
