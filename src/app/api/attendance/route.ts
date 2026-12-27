import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError } from '@/lib/api';
import { formatDateID, formatTimeID } from '@/lib/format';
import { resolveSelfieUrl } from '@/lib/storage';

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const params = req.nextUrl.searchParams;
    const from = params.get('from');
    const to = params.get('to');
    const employeeId = params.get('employeeId');
    const departmentId = params.get('departmentId');
    const format = params.get('format');
    const scope = params.get('scope');
    const page = Math.max(1, Number(params.get('page') ?? 1));
    const pageSize = Math.min(200, Math.max(1, Number(params.get('pageSize') ?? 25)));

    const where: Record<string, unknown> = {};

    if (from || to) {
      where.workDate = {
        ...(from ? { gte: new Date(`${from}T00:00:00.000Z`) } : {}),
        ...(to ? { lte: new Date(`${to}T00:00:00.000Z`) } : {}),
      };
    }

    if (session.role === 'EMPLOYEE' || scope === 'mine') {
      where.employeeId = session.employeeId ?? '__none__';
    } else if (session.role === 'MANAGER') {
      where.employee = {
        OR: [
          { managerId: session.employeeId ?? '__none__' },
          { id: session.employeeId ?? '__none__' },
        ],
        ...(departmentId ? { departmentId } : {}),
        employmentStatus: { in: ['ACTIVE', 'PROBATION'] },
        user: { isActive: true },
      };
      if (employeeId) {
        where.employeeId = employeeId;
      }
    } else {
      if (employeeId) where.employeeId = employeeId;
      where.employee = {
        ...(departmentId ? { departmentId } : {}),
        employmentStatus: { in: ['ACTIVE', 'PROBATION'] },
        user: { isActive: true },
      };
    }

    if (format === 'csv') {
      const csvLogs = await prisma.attendanceLog.findMany({
        where,
        orderBy: [{ workDate: 'desc' }, { checkInAt: 'desc' }],
        take: 5000,
        include: {
          employee: {
            select: {
              nik: true,
              fullName: true,
              department: { select: { name: true } },
            },
          },
          checkInLocation: { select: { name: true } },
        },
      });

      const header = [
        'Tanggal',
        'NIK',
        'Nama Karyawan',
        'Departemen',
        'Status',
        'Check In',
        'Check Out',
        'Terlambat (Menit)',
        'Durasi Kerja (Menit)',
        'Lokasi',
        'Jarak (m)',
      ].join(',');

      const rows = csvLogs.map((l) =>
        [
          `"${formatDateID(l.workDate)}"`,
          `"${l.employee.nik}"`,
          `"${l.employee.fullName.replace(/"/g, '""')}"`,
          `"${l.employee.department.name}"`,
          l.status,
          formatTimeID(l.checkInAt),
          l.checkOutAt ? formatTimeID(l.checkOutAt) : '-',
          l.lateMinutes,
          l.workDurationMinutes,
          `"${l.checkInLocation?.name ?? (l.status === 'WFA' ? 'WFA' : '-')}"`,
          l.checkInDistanceMeters ?? '-',
        ].join(',')
      );

      return new NextResponse([header, ...rows].join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="laporan-absensi-pt-sss.csv"',
        },
      });
    }

    const includeSelfies =
      params.get('includeSelfies') !== 'false' &&
      session.role !== 'EMPLOYEE' &&
      scope !== 'mine';

    const [total, logs] = await Promise.all([
      prisma.attendanceLog.count({ where }),
      prisma.attendanceLog.findMany({
        relationLoadStrategy: 'join',
        where,
        orderBy: [{ workDate: 'desc' }, { checkInAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          employeeId: true,
          workScheduleId: true,
          workDate: true,
          checkInAt: true,
          checkOutAt: true,
          checkInLat: true,
          checkInLng: true,
          checkInDistanceMeters: true,
          checkInAccuracyMeters: true,
          checkOutLat: true,
          checkOutLng: true,
          checkOutDistanceMeters: true,
          checkOutAccuracyMeters: true,
          checkInSelfie: includeSelfies,
          checkOutSelfie: includeSelfies,
          checkInLocationId: true,
          status: true,
          lateMinutes: true,
          workDurationMinutes: true,
          notes: true,
          employee: {
            select: {
              id: true,
              nik: true,
              fullName: true,
              position: true,
              department: { select: { id: true, name: true, code: true } },
            },
          },
          checkInLocation: { select: { id: true, name: true } },
        },
      }),
    ]);

    const resolvedLogs = includeSelfies
      ? await Promise.all(
          logs.map(async (log) => ({
            ...log,
            checkInSelfie:
              (await resolveSelfieUrl(log.checkInSelfie ?? null)) ?? log.checkInSelfie,
            checkOutSelfie: await resolveSelfieUrl(log.checkOutSelfie ?? null),
          }))
        )
      : logs;

    return NextResponse.json({
      ok: true,
      data: resolvedLogs,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
