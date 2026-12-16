import { AttendanceStatus } from '@prisma/client';

const EARTH_RADIUS_METERS = 6371000;
const JAKARTA_OFFSET_MS = 7 * 60 * 60 * 1000; // UTC+7 (WIB)
export const MAX_GPS_ACCURACY_METERS = 150;

/**
 * Computes great-circle distance in meters between two WGS84 coordinates.
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

export interface SimpleWorkLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

export function findNearestWorkLocation<T extends SimpleWorkLocation>(
  lat: number,
  lng: number,
  locations: T[]
): { location: T; distanceMeters: number } | null {
  if (locations.length === 0) return null;
  let best = locations[0];
  let bestDist = calculateDistanceMeters(lat, lng, best.latitude, best.longitude);
  for (let i = 1; i < locations.length; i++) {
    const loc = locations[i];
    const dist = calculateDistanceMeters(lat, lng, loc.latitude, loc.longitude);
    if (dist < bestDist) {
      best = loc;
      bestDist = dist;
    }
  }
  return { location: best, distanceMeters: bestDist };
}

/**
 * Returns YYYY-MM-DD in Asia/Jakarta (WIB) for a given Date.
 */
export function getJakartaDateString(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + JAKARTA_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Returns a Date representing midnight UTC for the Jakarta calendar date,
 * suitable for storing in PostgreSQL `@db.Date` columns.
 */
export function getJakartaWorkDate(date: Date = new Date()): Date {
  const dateStr = getJakartaDateString(date);
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/**
 * Returns total minutes since midnight in Asia/Jakarta (0..1439).
 */
export function getJakartaMinutesOfDay(date: Date): number {
  const shifted = new Date(date.getTime() + JAKARTA_OFFSET_MS);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) {
    throw new Error(`Invalid time format: ${hhmm}`);
  }
  return h * 60 + m;
}

/**
 * Builds an exact UTC Date from a Jakarta YYYY-MM-DD date string and HH:mm time string.
 */
export function buildJakartaDateTime(dateStr: string, hhmm: string): Date {
  return new Date(`${dateStr}T${hhmm}:00+07:00`);
}

export interface EvaluateCheckInInput {
  checkInTime: Date;
  scheduleStartTime: string; // "HH:mm"
  scheduleEndTime?: string; // "HH:mm"
  isOvernight?: boolean;
  gracePeriodMinutes: number;
  allowWfa: boolean;
  isWfaMode: boolean;
  distanceMeters: number | null;
  radiusMeters: number | null;
  accuracyMeters?: number | null;
}

export interface EvaluateCheckInResult {
  allowed: boolean;
  reason?: string;
  status: AttendanceStatus;
  lateMinutes: number;
}

export function evaluateCheckIn(input: EvaluateCheckInInput): EvaluateCheckInResult {
  const {
    checkInTime,
    scheduleStartTime,
    scheduleEndTime,
    isOvernight,
    gracePeriodMinutes,
    allowWfa,
    isWfaMode,
    distanceMeters,
    radiusMeters,
    accuracyMeters,
  } = input;

  if (isWfaMode && !allowWfa) {
    return {
      allowed: false,
      reason: 'Akun Anda tidak memiliki izin absensi WFA / di luar radius kantor.',
      status: AttendanceStatus.ABSENT,
      lateMinutes: 0,
    };
  }

  if (
    !isWfaMode &&
    accuracyMeters !== undefined &&
    accuracyMeters !== null &&
    accuracyMeters > MAX_GPS_ACCURACY_METERS
  ) {
    return {
      allowed: false,
      reason: `Akurasi GPS terlalu rendah (±${Math.round(accuracyMeters)}m > ${MAX_GPS_ACCURACY_METERS}m). Pastikan sinyal GPS presisi tinggi aktif.`,
      status: AttendanceStatus.ABSENT,
      lateMinutes: 0,
    };
  }

  if (!isWfaMode && distanceMeters !== null && radiusMeters !== null && distanceMeters > radiusMeters) {
    return {
      allowed: false,
      reason: `Lokasi Anda (${distanceMeters}m) berada di luar radius kantor (${radiusMeters}m).`,
      status: AttendanceStatus.ABSENT,
      lateMinutes: 0,
    };
  }

  const checkInMinutes = getJakartaMinutesOfDay(checkInTime);
  const startMinutes = parseTimeToMinutes(scheduleStartTime);
  const endMinutes = scheduleEndTime ? parseTimeToMinutes(scheduleEndTime) : null;
  const overnight = isOvernight ?? (endMinutes !== null ? endMinutes <= startMinutes : false);

  let diffMinutes = checkInMinutes - startMinutes;
  if (overnight && endMinutes !== null && checkInMinutes < endMinutes) {
    // Check-in occurred after midnight for an overnight shift that started yesterday
    diffMinutes = 24 * 60 - startMinutes + checkInMinutes;
  }

  const isLate = diffMinutes > gracePeriodMinutes;
  const lateMinutes = isLate ? diffMinutes : 0;

  let status: AttendanceStatus;
  if (isWfaMode) {
    status = isLate ? AttendanceStatus.LATE : AttendanceStatus.WFA;
  } else {
    status = isLate ? AttendanceStatus.LATE : AttendanceStatus.ON_TIME;
  }

  return {
    allowed: true,
    status,
    lateMinutes,
  };
}
