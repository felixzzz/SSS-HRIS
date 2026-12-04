import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const format = req.nextUrl.searchParams.get('format');

    const period = await prisma.payrollPeriod.findUnique({
      where: { id },
      include: {
        items: {
          orderBy: { employee: { fullName: 'asc' } },
          include: {
            employee: {
              select: {
                id: true,
                nik: true,
                fullName: true,
                position: true,
                bankName: true,
                bankAccountNumber: true,
                bankAccountHolder: true,
                department: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    if (!period) {
      return jsonError('Periode payroll tidak ditemukan', 404);
    }

    if (format === 'csv') {
      const esc = (v: string | number | null | undefined) =>
        `"${String(v ?? '').replace(/"/g, '""')}"`;

      const header = [
        'Periode',
        'NIK',
        'Nama Karyawan',
        'Departemen',
        'Jabatan',
        'Bank',
        'No Rekening',
        'Atas Nama Rekening',
        'Hari Hadir',
        'Kali Telat',
        'Jam Lembur',
        'Gaji Pokok',
        'Tunjangan Tetap',
        'Tunjangan Harian',
        'Upah Lembur',
        'Potongan Telat',
        'Penyesuaian Lainnya',
        'Catatan Penyesuaian',
        'Take Home Pay',
      ].join(',');

      const rows = period.items.map((i) =>
        [
          esc(period.name),
          esc(i.employee.nik),
          esc(i.employee.fullName),
          esc(i.employee.department.name),
          esc(i.employee.position),
          esc(i.employee.bankName ?? '-'),
          esc(i.employee.bankAccountNumber ?? '-'),
          esc(i.employee.bankAccountHolder ?? i.employee.fullName),
          i.presentDaysCount,
          i.lateDaysCount,
          (i.approvedOvertimeMinutes / 60).toFixed(1),
          i.baseSalary,
          i.fixedAllowance,
          i.dailyAllowanceTotal,
          i.overtimePay,
          i.lateDeduction,
          i.otherAdjustment,
          esc(i.adjustmentNotes ?? ''),
          i.netSalary,
        ].join(',')
      );

      const safeFilename = period.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      return new NextResponse([header, ...rows].join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="payroll-transfer-${safeFilename}.csv"`,
        },
      });
    }

    return jsonOk(period);
  } catch (err) {
    return handleApiError(err);
  }
}
