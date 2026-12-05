'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Users,
  UserCheck,
  Wallet,
  Loader2,
} from 'lucide-react';
import { formatIDR } from '@/lib/format';

interface OverviewData {
  totalEmployees: number;
  presentToday: number;
  onTimeToday: number;
  lateToday: number;
  wfaToday: number;
  onLeaveToday?: number;
  isHolidayToday?: boolean;
  holidayName?: string | null;
  absentToday: number;
  attendanceRate: number;
  pendingOvertimes: number;
  pendingCorrections?: number;
  pendingLeaves?: number;
  trend: { date: string; onTime: number; late: number; wfa: number }[];
  departmentBreakdown: {
    id: string;
    name: string;
    total: number;
    presentToday: number;
  }[];
  latestPayroll: {
    id: string;
    name: string;
    status: string;
    totalNet: number;
  } | null;
}

export function AnalyticsOverviewClient() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/analytics/overview')
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setData(j.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin mr-2" />
        Memuat analitik HR...
      </div>
    );
  }

  if (!data) {
    return <p className="text-sm text-rose-600">Gagal memuat data analitik.</p>;
  }

  const maxTrend = Math.max(
    1,
    ...data.trend.map((t) => t.onTime + t.late + t.wfa)
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Analitik &amp; Laporan HR
        </h1>
        <p className="text-sm text-slate-500">
          Ringkasan kehadiran harian, kedisiplinan, lembur, dan payroll PT SSS
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Hadir Hari Ini</span>
            <UserCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {data.presentToday}{' '}
            <span className="text-sm font-normal text-slate-500">
              / {data.totalEmployees}
            </span>
          </p>
          <p className="mt-1 text-xs text-emerald-600 font-medium">
            {data.isHolidayToday
              ? `Hari Libur: ${data.holidayName}`
              : `${data.attendanceRate}% hadir • Cuti/Izin: ${data.onLeaveToday ?? 0} • Alpha: ${data.absentToday}`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Terlambat Hari Ini</span>
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{data.lateToday}</p>
          <p className="mt-1 text-xs text-slate-500">
            Tepat waktu: {data.onTimeToday} • WFA: {data.wfaToday}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Antrean Approval</span>
            <Clock className="h-4 w-4 text-blue-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {data.pendingOvertimes +
              (data.pendingCorrections ?? 0) +
              (data.pendingLeaves ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Lembur: {data.pendingOvertimes} • Koreksi: {data.pendingCorrections ?? 0} • Cuti:{' '}
            {data.pendingLeaves ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Payroll Terakhir</span>
            <Wallet className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-xl font-bold text-slate-900">
            {data.latestPayroll ? formatIDR(data.latestPayroll.totalNet) : '-'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.latestPayroll
              ? `${data.latestPayroll.name} (${data.latestPayroll.status})`
              : 'Belum ada periode payroll'}
          </p>
        </div>
      </div>

      {/* Charts & Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 7-Day Trend */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            Tren Kehadiran 7 Hari Terakhir
          </h2>
          <div className="flex items-end gap-3 h-48 pt-4">
            {data.trend.map((day) => {
              const total = day.onTime + day.late + day.wfa;
              const pct = Math.round((total / maxTrend) * 100);
              return (
                <div key={day.date} className="flex-1 flex flex-col items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-700">
                    {total}
                  </span>
                  <div className="w-full bg-slate-100 rounded-t-lg h-32 flex items-end overflow-hidden">
                    <div
                      className="w-full bg-blue-600 rounded-t-lg transition-all"
                      style={{ height: `${pct}%` }}
                      title={`Tepat waktu: ${day.onTime}, Telat: ${day.late}, WFA: ${day.wfa}`}
                    />
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {day.date.slice(5)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Department Breakdown */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Kehadiran per Departemen
            </h2>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="space-y-4">
            {data.departmentBreakdown.map((dept) => {
              const pct =
                dept.total > 0 ? Math.round((dept.presentToday / dept.total) * 100) : 0;
              return (
                <div key={dept.id} className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium">
                    <span className="text-slate-700">{dept.name}</span>
                    <span className="text-slate-500">
                      {dept.presentToday}/{dept.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
