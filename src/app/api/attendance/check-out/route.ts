import { NextRequest } from 'next/server';
import { z } from 'zod';
import { AttendanceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import {
  findNearestWorkLocation,
  getJakartaDateString,
  getJakartaWorkDate,
  MAX_GPS_ACCURACY_METERS,
} from '@/lib/geofence';
import { uploadSelfieToStorage } from '@/lib/storage';

const checkOutSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100000).optional(),
  selfie: z
    .string()
    .min(50, 'Foto selfie wajib diambil')
    .max(950_000, 'Ukuran foto selfie terlalu besar')
    .refine((val) => val.startsWith('data:image/'), 'Format foto selfie tidak valid'),
  notes: z.string().max(300).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    if (!session.employeeId) {
      return jsonError('Akun ini belum terhubung ke data karyawan', 400);
    }

    const body = checkOutSchema.parse(await req.json());
    const now = new Date();
    const today = getJakartaWorkDate(now);
    const yesterday = getJakartaWorkDate(new Date(now.getTime() - 24 * 60 * 60 * 1000));

    const log = await prisma.attendanceLog.findFirst({
      where: {
        employeeId: session.employeeId,
        OR: [
          { workDate: today },
          { workDate: yesterday, checkOutAt: null },
        ],
      },
      orderBy: { workDate: 'desc' },
      include: {
        employee: { include: { workLocations: { where: { isActive: true } } } },
      },
    });

    if (!log) {
      return jsonError('Anda belum melakukan Check-In hari ini', 400);
    }
    if (log.checkOutAt) {
      return jsonError('Anda sudah melakukan Check-Out hari ini', 409);
    }

    const candidateLocations =
      log.employee.workLocations.length > 0
        ? log.employee.workLocations
        : await prisma.workLocation.findMany({ where: { isActive: true } });

    const nearest = findNearestWorkLocation(
      body.latitude,
      body.longitude,
      candidateLocations
    );

    const distanceMeters = nearest?.distanceMeters ?? null;
    const radiusMeters = nearest?.location.radiusMeters ?? null;

    if (!nearest && log.status !== AttendanceStatus.WFA) {
      return jsonError(
        'Belum ada lokasi kantor aktif untuk validasi geofencing. Hubungi Admin/HR.',
        400
      );
    }

    const accuracyMeters =
      body.accuracy !== undefined ? Math.round(body.accuracy) : null;

    if (
      log.status !== AttendanceStatus.WFA &&
      accuracyMeters !== null &&
      accuracyMeters > MAX_GPS_ACCURACY_METERS
    ) {
      return jsonError(
        `Akurasi GPS terlalu rendah (±${accuracyMeters}m > ${MAX_GPS_ACCURACY_METERS}m). Pastikan sinyal GPS presisi tinggi aktif.`,
        403
      );
    }

    if (
      log.status !== AttendanceStatus.WFA &&
      distanceMeters !== null &&
      radiusMeters !== null &&
      distanceMeters > radiusMeters
    ) {
      return jsonError(
        `Lokasi Anda (${distanceMeters}m) berada di luar radius kantor (${radiusMeters}m). Check-Out ditolak.`,
        403
      );
    }

    const workDurationMinutes = Math.max(
      0,
      Math.round((now.getTime() - log.checkInAt.getTime()) / 60000)
    );

    const selfieKey = await uploadSelfieToStorage(
      `selfies/${log.employeeId}/${getJakartaDateString(now)}-check-out.jpg`,
      body.selfie
    );

    const updated = await prisma.attendanceLog.update({
      where: { id: log.id },
      data: {
        checkOutAt: now,
        checkOutLat: body.latitude,
        checkOutLng: body.longitude,
        checkOutDistanceMeters: distanceMeters,
        checkOutAccuracyMeters: accuracyMeters,
        checkOutSelfie: selfieKey,
        workDurationMinutes,
        notes: body.notes ? (log.notes ? `${log.notes} | ${body.notes}` : body.notes) : log.notes,
      },
    });

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
