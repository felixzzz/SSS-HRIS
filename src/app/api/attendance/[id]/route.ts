import { NextRequest } from 'next/server';
import { z } from 'zod';
import { AttendanceStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { buildJakartaDateTime, parseTimeToMinutes } from '@/lib/geofence';
import { recordAuditLog } from '@/lib/audit';
import { resolveSelfieUrl } from '@/lib/storage';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;

    const log = await prisma.attendanceLog.findUnique({
      relationLoadStrategy: 'join',
      where: { id },
      include: {
        employee: {
          select: {
            id: true,
            nik: true,
            fullName: true,
            position: true,
            managerId: true,
            department: { select: { name: true, code: true } },
          },
        },
        checkInLocation: { select: { id: true, name: true } },
        workSchedule: {
          select: { id: true, name: true, startTime: true, endTime: true, isOvernight: true },
        },
      },
    });

    if (!log) {
      return jsonError('Log absensi tidak ditemukan', 404);
    }

    if (session.role === 'EMPLOYEE' && log.employeeId !== session.employeeId) {
      return jsonError('Forbidden', 403);
    }
    if (
      session.role === 'MANAGER' &&
      log.employeeId !== session.employeeId &&
      log.employee.managerId !== session.employeeId
    ) {
      return jsonError('Forbidden', 403);
    }

    const [checkInSelfie, checkOutSelfie] = await Promise.all([
      resolveSelfieUrl(log.checkInSelfie),
      resolveSelfieUrl(log.checkOutSelfie),
    ]);

    return jsonOk({
      ...log,
      checkInSelfie: checkInSelfie ?? log.checkInSelfie,
      checkOutSelfie,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

const editAttendanceSchema = z.object({
  checkInTime: z.string().regex(/^\d{2}:\d{2}$/),
  checkOutTime: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
  status: z.nativeEnum(AttendanceStatus),
  notes: z.string().min(3, 'Alasan koreksi wajib diisi minimal 3 karakter').max(300),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const body = editAttendanceSchema.parse(await req.json());

    const existing = await prisma.attendanceLog.findUnique({
      where: { id },
      include: {
        employee: { include: { workSchedule: true } },
      },
    });

    if (!existing) {
      return jsonError('Log absensi tidak ditemukan', 404);
    }

    const dateStr = existing.workDate.toISOString().slice(0, 10);
    const checkInAt = buildJakartaDateTime(dateStr, body.checkInTime);
    const checkOutAt = body.checkOutTime
      ? buildJakartaDateTime(dateStr, body.checkOutTime)
      : null;

    const defaultSchedule =
      existing.employee.workSchedule ??
      (await prisma.workSchedule.findFirst({ where: { isDefault: true } })) ??
      (await prisma.workSchedule.findFirst());

    const startMins = parseTimeToMinutes(defaultSchedule?.startTime ?? '08:00');
    const graceMins = defaultSchedule?.gracePeriodMinutes ?? 15;
    const checkInMins = parseTimeToMinutes(body.checkInTime);
    const diffMins = checkInMins - startMins;

    const lateMinutes =
      body.status === AttendanceStatus.LATE
        ? Math.max(1, diffMins)
        : diffMins > graceMins && body.status !== AttendanceStatus.ON_TIME
          ? diffMins
          : 0;

    let workDurationMinutes = 0;
    if (checkOutAt) {
      workDurationMinutes = Math.max(
        0,
        Math.round((checkOutAt.getTime() - checkInAt.getTime()) / 60000)
      );
    }

    const updated = await prisma.attendanceLog.update({
      where: { id },
      data: {
        checkInAt,
        checkOutAt,
        status: body.status,
        lateMinutes,
        workDurationMinutes,
        notes: `[Koreksi HR] ${body.notes}`,
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'ATTENDANCE_MANUALLY_EDITED',
      entityType: 'AttendanceLog',
      entityId: id,
      metadata: {
        checkInTime: body.checkInTime,
        checkOutTime: body.checkOutTime ?? null,
        status: body.status,
        notes: body.notes,
      },
    });

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
