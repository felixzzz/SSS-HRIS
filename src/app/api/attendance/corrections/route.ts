import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { parseTimeToMinutes } from '@/lib/geofence';

const correctionSchema = z.object({
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  requestedCheckIn: z.string().regex(/^\d{2}:\d{2}$/),
  requestedCheckOut: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().min(5, 'Alasan koreksi minimal 5 karakter').max(300),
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

    const items = await prisma.attendanceCorrection.findMany({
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

    return jsonOk(items);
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

    const body = correctionSchema.parse(await req.json());
    const inMins = parseTimeToMinutes(body.requestedCheckIn);
    const outMins = parseTimeToMinutes(body.requestedCheckOut);
    if (outMins <= inMins) {
      return jsonError('Jam Check-Out harus lebih besar dari jam Check-In', 400);
    }

    const created = await prisma.attendanceCorrection.create({
      data: {
        employeeId: session.employeeId,
        workDate: new Date(`${body.workDate}T00:00:00.000Z`),
        requestedCheckIn: body.requestedCheckIn,
        requestedCheckOut: body.requestedCheckOut,
        reason: body.reason,
      },
    });

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
