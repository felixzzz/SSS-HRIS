import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';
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
    const scope = params.get('scope'); // 'mine' forces own logs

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
      };
      if (employeeId) {
        where.employeeId = employeeId;
      }
    } else {
      if (employeeId) where.employeeId = employeeId;
      if (departmentId) where.employee = { departmentId };
    }

    const logs = await prisma.attendanceLog.findMany({
      where,
      orderBy: [{ workDate: 'desc' }, { checkInAt: 'desc' }],
      take: format === 'csv' ? 5000 : 200,
      include: {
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
    });

    if (format === 'csv') {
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

      const rows = logs.map((l) =>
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

      const csv = [header, ...rows].join('\n');
      return new NextResponse(csv, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="laporan-absensi-pt-sss.csv"',
        },
      });
    }

    const resolvedLogs = await Promise.all(
      logs.map(async (log) => ({
        ...log,
        checkInSelfie: (await resolveSelfieUrl(log.checkInSelfie)) ?? log.checkInSelfie,
        checkOutSelfie: await resolveSelfieUrl(log.checkOutSelfie),
      }))
    );

    return jsonOk(resolvedLogs);
  } catch (err) {
    return handleApiError(err);
  }
}
