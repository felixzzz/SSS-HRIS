'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { formatDateID } from '@/lib/format';

interface OvertimeRow {
  id: string;
  overtimeDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  reason: string;
  status: string;
  employee: {
    nik: string;
    fullName: string;
    position: string;
    department: { name: string };
  };
}

export function OvertimeReviewClient() {
  const [items, setItems] = useState<OvertimeRow[]>([]);

  const load = useCallback(async () => {
    const res = await fetch('/api/overtime');
    if (res.ok) {
      const j = await res.json();
      setItems(j.data ?? []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function review(id: string, decision: 'APPROVED' | 'REJECTED') {
    const res = await fetch(`/api/overtime/${id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Persetujuan Lembur</h1>
        <p className="text-sm text-slate-500">
          Setujui atau tolak pengajuan lembur karyawan sebelum perhitungan payroll
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Karyawan</th>
                <th className="px-4 py-3">Jam</th>
                <th className="px-4 py-3">Durasi</th>
                <th className="px-4 py-3">Alasan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Belum ada pengajuan lembur
                  </td>
                </tr>
              ) : (
                items.map((ot) => (
                  <tr key={ot.id}>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDateID(ot.overtimeDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {ot.employee.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {ot.employee.nik} • {ot.employee.department.name}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {ot.startTime} - {ot.endTime}
                    </td>
                    <td className="px-4 py-3">
                      {(ot.durationMinutes / 60).toFixed(1)} jam
                    </td>
                    <td className="px-4 py-3 max-w-xs">{ot.reason}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          ot.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : ot.status === 'REJECTED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {ot.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {ot.status === 'PENDING' ? (
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => review(ot.id, 'APPROVED')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            onClick={() => review(ot.id, 'REJECTED')}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            <X className="h-3.5 w-3.5" />
                            Tolak
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Selesai</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
