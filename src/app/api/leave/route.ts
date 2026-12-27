import { NextRequest } from 'next/server';
import { z } from 'zod';
import { LeaveType, OvertimeStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { countLeaveDays } from '@/lib/leave';
import { resolveSelfieUrl, uploadSelfieToStorage } from '@/lib/storage';

const leaveSchema = z.object({
  type: z.nativeEnum(LeaveType),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reason: z.string().min(5, 'Alasan minimal 5 karakter').max(300),
  attachment: z
    .string()
    .max(950_000, 'Ukuran lampiran terlalu besar')
    .refine((v) => v.startsWith('data:image/'), 'Lampiran harus berupa gambar')
    .optional(),
});

async function usedAnnualDays(employeeId: string, year: number) {
  const rows = await prisma.leaveRequest.findMany({
    where: {
      employeeId,
      type: LeaveType.ANNUAL,
      status: { in: [OvertimeStatus.APPROVED, OvertimeStatus.PENDING] },
      startDate: {
        gte: new Date(`${year}-01-01T00:00:00.000Z`),
        lte: new Date(`${year}-12-31T00:00:00.000Z`),
      },
    },
    select: { days: true },
  });
  return rows.reduce((a, r) => a + r.days, 0);
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const scope = req.nextUrl.searchParams.get('scope');
    const where: Record<string, unknown> = {};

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

    const items = await prisma.leaveRequest.findMany({
      relationLoadStrategy: 'join',
      where,
      orderBy: { createdAt: 'desc' },
      take: 150,
      include: {
        employee: {
          select: {
            nik: true,
            fullName: true,
            department: { select: { name: true } },
          },
        },
      },
    });

    const resolved = await Promise.all(
      items.map(async (i) => ({
        ...i,
        attachmentKey: await resolveSelfieUrl(i.attachmentKey),
      }))
    );

    let quota: { total: number; used: number; remaining: number } | null = null;
    if (session.employeeId) {
      const emp = await prisma.employee.findUnique({
        where: { id: session.employeeId },
        select: { annualLeaveQuota: true },
      });
      if (emp) {
        const used = await usedAnnualDays(session.employeeId, new Date().getFullYear());
        quota = {
          total: emp.annualLeaveQuota,
          used,
          remaining: Math.max(0, emp.annualLeaveQuota - used),
        };
      }
    }

    return jsonOk({ items: resolved, quota });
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
    const body = leaveSchema.parse(await req.json());
    if (body.endDate < body.startDate) {
      return jsonError('Tanggal selesai tidak boleh sebelum tanggal mulai', 400);
    }

    const employee = await prisma.employee.findUnique({
      where: { id: session.employeeId },
      include: { workSchedule: true },
    });
    if (!employee) return jsonError('Data karyawan tidak ditemukan', 404);

    const schedule =
      employee.workSchedule ??
      (await prisma.workSchedule.findFirst({ where: { isDefault: true } }));

    const holidays = await prisma.holiday.findMany({
      where: {
        date: {
          gte: new Date(`${body.startDate}T00:00:00.000Z`),
          lte: new Date(`${body.endDate}T00:00:00.000Z`),
        },
      },
    });
    const holidaySet = new Set(holidays.map((h) => h.date.toISOString().slice(0, 10)));

    const days = countLeaveDays(
      body.startDate,
      body.endDate,
      schedule?.workDays ?? '1,2,3,4,5,6',
      holidaySet
    );
    if (days < 1) {
      return jsonError('Rentang tanggal tidak mengandung hari kerja', 400);
    }

    if (body.type === LeaveType.ANNUAL) {
      const used = await usedAnnualDays(
        employee.id,
        Number(body.startDate.slice(0, 4))
      );
      if (used + days > employee.annualLeaveQuota) {
        return jsonError(
          `Kuota cuti tahunan tidak cukup (sisa ${Math.max(0, employee.annualLeaveQuota - used)} hari, diajukan ${days} hari)`,
          400
        );
      }
    }

    if (body.type === LeaveType.SICK && days > 1 && !body.attachment) {
      return jsonError('Sakit lebih dari 1 hari wajib melampirkan surat dokter', 400);
    }

    let attachmentKey: string | null = null;
    if (body.attachment) {
      attachmentKey = await uploadSelfieToStorage(
        `leave/${employee.id}/${Date.now()}.jpg`,
        body.attachment
      );
    }

    const created = await prisma.leaveRequest.create({
      data: {
        employeeId: employee.id,
        type: body.type,
        startDate: new Date(`${body.startDate}T00:00:00.000Z`),
        endDate: new Date(`${body.endDate}T00:00:00.000Z`),
        days,
        reason: body.reason,
        attachmentKey,
      },
    });

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
