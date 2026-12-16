import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import {
  evaluateCheckIn,
  findNearestWorkLocation,
  getJakartaDateString,
} from '@/lib/geofence';
import { resolveCheckInShift } from '@/lib/shift-resolver';
import { uploadSelfieToStorage } from '@/lib/storage';

const checkInSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100000).optional(),
  selfie: z
    .string()
    .min(50, 'Foto selfie wajib diambil')
    .max(950_000, 'Ukuran foto selfie terlalu besar')
    .refine((val) => val.startsWith('data:image/'), 'Format foto selfie tidak valid'),
  isWfaMode: z.boolean().default(false),
  notes: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    if (!session.employeeId) {
      return jsonError('Akun ini belum terhubung ke data karyawan', 400);
    }

    const body = checkInSchema.parse(await req.json());
    const now = new Date();

    const employee = await prisma.employee.findUnique({
      where: { id: session.employeeId },
      include: {
        workLocations: { where: { isActive: true } },
        workSchedule: true,
      },
    });

    if (!employee) {
      return jsonError('Data karyawan tidak ditemukan', 404);
    }

    const resolvedShift = await resolveCheckInShift(
      employee.id,
      now,
      employee.workSchedule
    );

    if (resolvedShift.isOff) {
      return jsonError(
        'Anda dijadwalkan LIBUR (OFF) hari ini. Hubungi Manager/HR jika ada perubahan shift.',
        403
      );
    }

    const workDate = resolvedShift.workDate;

    const existing = await prisma.attendanceLog.findUnique({
      where: {
        employeeId_workDate: {
          employeeId: session.employeeId,
          workDate,
        },
      },
    });

    if (existing) {
      return jsonError('Anda sudah melakukan Check-In untuk shift ini', 409);
    }

    const activeSchedule = resolvedShift.schedule;
    const scheduleStartTime = activeSchedule?.startTime ?? '08:00';
    const scheduleEndTime = activeSchedule?.endTime ?? '17:00';
    const gracePeriodMinutes = activeSchedule?.gracePeriodMinutes ?? 15;

    const candidateLocations =
      employee.workLocations.length > 0
        ? employee.workLocations
        : await prisma.workLocation.findMany({ where: { isActive: true } });

    const nearest = findNearestWorkLocation(
      body.latitude,
      body.longitude,
      candidateLocations
    );

    const targetLocation = nearest?.location ?? null;
    const distanceMeters = nearest?.distanceMeters ?? null;
    const radiusMeters = nearest?.location.radiusMeters ?? null;

    if (!targetLocation && !body.isWfaMode) {
      return jsonError(
        'Belum ada lokasi kantor aktif untuk validasi geofencing. Hubungi Admin/HR.',
        400
      );
    }

    const accuracyMeters =
      body.accuracy !== undefined ? Math.round(body.accuracy) : null;

    const evaluation = evaluateCheckIn({
      checkInTime: now,
      scheduleStartTime,
      scheduleEndTime,
      isOvernight: activeSchedule?.isOvernight,
      gracePeriodMinutes,
      allowWfa: employee.allowWfa,
      isWfaMode: body.isWfaMode,
      distanceMeters,
      radiusMeters,
      accuracyMeters,
    });

    if (!evaluation.allowed) {
      return jsonError(evaluation.reason ?? 'Check-In ditolak', 403);
    }

    const selfieKey = await uploadSelfieToStorage(
      `selfies/${employee.id}/${getJakartaDateString(now)}-check-in.jpg`,
      body.selfie
    );

    const log = await prisma.attendanceLog.create({
      data: {
        employeeId: employee.id,
        workScheduleId: activeSchedule?.id ?? null,
        workDate,
        checkInAt: now,
        checkInLat: body.latitude,
        checkInLng: body.longitude,
        checkInDistanceMeters: distanceMeters,
        checkInAccuracyMeters: accuracyMeters,
        checkInSelfie: selfieKey,
        checkInLocationId: body.isWfaMode ? null : targetLocation?.id ?? null,
        status: evaluation.status,
        lateMinutes: evaluation.lateMinutes,
        notes: body.notes ?? null,
      },
    });

    return jsonOk(log, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
