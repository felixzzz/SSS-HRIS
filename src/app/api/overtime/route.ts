import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { parseTimeToMinutes } from '@/lib/geofence';

const overtimeSchema = z.object({
  overtimeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().min(5, 'Alasan lembur minimal 5 karakter').max(300),
});

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const scope = req.nextUrl.searchParams.get('scope');
    const status = req.nextUrl.searchParams.get('status');

    const where: Record<string, unknown> = {};
    if (status) where.status = status;

    if (session.role === 'EMPLOYEE' || scope === 'mine') {
      where.employeeId = session.employeeId ?? '__none__';
    } else if (session.role === 'MANAGER') {
      where.employee = {
        OR: [
          { managerId: session.employeeId ?? '__none__' },
          { id: session.employeeId ?? '__none__' },
        ],
      };
    }

    const requests = await prisma.overtimeRequest.findMany({
      relationLoadStrategy: 'join',
      where,
      orderBy: [{ createdAt: 'desc' }],
      take: 150,
      include: {
        employee: {
          select: {
            id: true,
            nik: true,
            fullName: true,
            position: true,
            department: { select: { name: true } },
          },
        },
        reviewedBy: { select: { id: true, fullName: true } },
      },
    });

    return jsonOk(requests);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    if (!session.employeeId) {
      return jsonError('Akun ini belum terhubung ke data karyawan', 400);
    }

    const body = overtimeSchema.parse(await req.json());
    const startMins = parseTimeToMinutes(body.startTime);
    const endMins = parseTimeToMinutes(body.endTime);

    let durationMinutes = endMins - startMins;
    if (durationMinutes <= 0) {
      // Support crossing midnight
      durationMinutes += 24 * 60;
    }
    if (durationMinutes < 30 || durationMinutes > 720) {
      return jsonError('Durasi lembur harus antara 30 menit hingga 12 jam', 400);
    }

    const created = await prisma.overtimeRequest.create({
      data: {
        employeeId: session.employeeId,
        overtimeDate: new Date(`${body.overtimeDate}T00:00:00.000Z`),
        startTime: body.startTime,
        endTime: body.endTime,
        durationMinutes,
        reason: body.reason,
      },
    });

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
