import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import {
  calculateDistanceMeters,
  evaluateCheckIn,
  getJakartaDateString,
  getJakartaWorkDate,
} from '@/lib/geofence';
import { uploadSelfieToStorage } from '@/lib/storage';

const checkInSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  selfie: z
    .string()
    .min(50, 'Foto selfie wajib diambil')
    .max(750_000, 'Ukuran foto selfie terlalu besar (maks ~500KB)')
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
    const workDate = getJakartaWorkDate(now);

    const existing = await prisma.attendanceLog.findUnique({
      where: {
        employeeId_workDate: {
          employeeId: session.employeeId,
          workDate,
        },
      },
    });

    if (existing) {
      return jsonError('Anda sudah melakukan Check-In hari ini', 409);
    }

    const employee = await prisma.employee.findUnique({
      where: { id: session.employeeId },
      include: {
        workLocation: true,
        workSchedule: true,
      },
    });

    if (!employee) {
      return jsonError('Data karyawan tidak ditemukan', 404);
    }

    const defaultSchedule =
      employee.workSchedule ??
      (await prisma.workSchedule.findFirst({ where: { isDefault: true } })) ??
      (await prisma.workSchedule.findFirst());

    const scheduleStartTime = defaultSchedule?.startTime ?? '08:00';
    const gracePeriodMinutes = defaultSchedule?.gracePeriodMinutes ?? 15;

    let distanceMeters: number | null = null;
    let radiusMeters: number | null = null;

    if (employee.workLocation && employee.workLocation.isActive) {
      distanceMeters = calculateDistanceMeters(
        body.latitude,
        body.longitude,
        employee.workLocation.latitude,
        employee.workLocation.longitude
      );
      radiusMeters = employee.workLocation.radiusMeters;
    }

    const evaluation = evaluateCheckIn({
      checkInTime: now,
      scheduleStartTime,
      gracePeriodMinutes,
      allowWfa: employee.allowWfa,
      isWfaMode: body.isWfaMode,
      distanceMeters,
      radiusMeters,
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
        workDate,
        checkInAt: now,
        checkInLat: body.latitude,
        checkInLng: body.longitude,
        checkInDistanceMeters: distanceMeters,
        checkInSelfie: selfieKey,
        checkInLocationId: body.isWfaMode ? null : employee.workLocationId,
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
