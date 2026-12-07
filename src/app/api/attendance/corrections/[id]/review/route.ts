import { NextRequest } from 'next/server';
import { z } from 'zod';
import { AttendanceStatus, OvertimeStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { buildJakartaDateTime, parseTimeToMinutes } from '@/lib/geofence';
import { recordAuditLog } from '@/lib/audit';

const reviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().max(300).optional(),
});

const CORRECTION_PLACEHOLDER_SELFIE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320"><rect width="480" height="320" fill="#f1f5f9"/><text x="240" y="155" font-family="sans-serif" font-size="16" font-weight="bold" fill="#334155" text-anchor="middle">Koreksi Absensi Disetujui</text><text x="240" y="180" font-family="sans-serif" font-size="12" fill="#64748b" text-anchor="middle">PT SSS HRIS</text></svg>'
  );

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN', 'MANAGER']);
    const { id } = await context.params;
    const body = reviewSchema.parse(await req.json());

    const correction = await prisma.attendanceCorrection.findUnique({
      where: { id },
      include: {
        employee: {
          include: { workSchedule: true, workLocations: true },
        },
      },
    });

    if (!correction) {
      return jsonError('Pengajuan koreksi tidak ditemukan', 404);
    }
    if (correction.status !== OvertimeStatus.PENDING) {
      return jsonError('Pengajuan koreksi sudah diproses sebelumnya', 409);
    }
    if (
      session.role === 'MANAGER' &&
      correction.employee.managerId !== session.employeeId
    ) {
      return jsonError('Anda hanya dapat menyetujui koreksi tim Anda sendiri', 403);
    }

    const defaultSchedule =
      correction.employee.workSchedule ??
      (await prisma.workSchedule.findFirst({ where: { isDefault: true } })) ??
      (await prisma.workSchedule.findFirst());

    const result = await prisma.$transaction(async (tx) => {
      const updatedCorrection = await tx.attendanceCorrection.update({
        where: { id },
        data: {
          status:
            body.decision === 'APPROVED'
              ? OvertimeStatus.APPROVED
              : OvertimeStatus.REJECTED,
          reviewedById: session.employeeId,
          reviewedAt: new Date(),
          reviewNotes: body.reviewNotes ?? null,
        },
      });

      if (body.decision === 'APPROVED') {
        const dateStr = correction.workDate.toISOString().slice(0, 10);
        const checkInAt = buildJakartaDateTime(dateStr, correction.requestedCheckIn);
        const checkOutAt = buildJakartaDateTime(dateStr, correction.requestedCheckOut);

        const startMins = parseTimeToMinutes(defaultSchedule?.startTime ?? '08:00');
        const graceMins = defaultSchedule?.gracePeriodMinutes ?? 15;
        const inMins = parseTimeToMinutes(correction.requestedCheckIn);
        const diff = inMins - startMins;
        const isLate = diff > graceMins;
        const lateMinutes = isLate ? diff : 0;
        const workDurationMinutes = Math.max(
          0,
          Math.round((checkOutAt.getTime() - checkInAt.getTime()) / 60000)
        );

        const existingLog = await tx.attendanceLog.findUnique({
          where: {
            employeeId_workDate: {
              employeeId: correction.employeeId,
              workDate: correction.workDate,
            },
          },
        });

        if (existingLog) {
          await tx.attendanceLog.update({
            where: { id: existingLog.id },
            data: {
              checkInAt,
              checkOutAt,
              status:
                existingLog.status === AttendanceStatus.WFA
                  ? isLate
                    ? AttendanceStatus.LATE
                    : AttendanceStatus.WFA
                  : isLate
                    ? AttendanceStatus.LATE
                    : AttendanceStatus.ON_TIME,
              lateMinutes,
              workDurationMinutes,
              notes: `[Koreksi Approved] ${correction.reason}`,
            },
          });
        } else {
          const primaryLocation =
            correction.employee.workLocations.find((l) => l.isActive) ??
            correction.employee.workLocations[0] ??
            null;
          await tx.attendanceLog.create({
            data: {
              employeeId: correction.employeeId,
              workDate: correction.workDate,
              checkInAt,
              checkInLat: primaryLocation?.latitude ?? 0,
              checkInLng: primaryLocation?.longitude ?? 0,
              checkInSelfie: CORRECTION_PLACEHOLDER_SELFIE,
              checkInLocationId: primaryLocation?.id ?? null,
              checkOutAt,
              checkOutLat: primaryLocation?.latitude ?? 0,
              checkOutLng: primaryLocation?.longitude ?? 0,
              status: isLate ? AttendanceStatus.LATE : AttendanceStatus.ON_TIME,
              lateMinutes,
              workDurationMinutes,
              notes: `[Koreksi Approved] ${correction.reason}`,
            },
          });
        }
      }

      return updatedCorrection;
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: `ATTENDANCE_CORRECTION_${body.decision}`,
      entityType: 'AttendanceCorrection',
      entityId: id,
      metadata: { employeeId: correction.employeeId },
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
