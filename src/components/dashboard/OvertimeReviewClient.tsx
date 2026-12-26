'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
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
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{
    id: string;
    overtimeDate: string;
    startTime: string;
    endTime: string;
    reason: string;
  } | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/overtime');
      if (res.ok) {
        const j = await res.json();
        setItems(j.data ?? []);
      }
    } finally {
      setLoading(false);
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

  function startEdit(ot: OvertimeRow) {
    setError('');
    setEditing({
      id: ot.id,
      overtimeDate: ot.overtimeDate.slice(0, 10),
      startTime: ot.startTime,
      endTime: ot.endTime,
      reason: ot.reason,
    });
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setError('');
    const res = await fetch(`/api/overtime/${editing.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        overtimeDate: editing.overtimeDate,
        startTime: editing.startTime,
        endTime: editing.endTime,
        reason: editing.reason,
      }),
    });
    const j = await res.json();
    if (!res.ok || !j.ok) {
      setError(j.error ?? 'Gagal mengubah lembur');
      return;
    }
    setEditing(null);
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Persetujuan Lembur</h1>
        <p className="text-sm text-slate-500">
          Edit, setujui, atau tolak pengajuan lembur karyawan sebelum perhitungan payroll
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
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Memuat data lembur...
                  </td>
                </tr>
              ) : items.length === 0 ? (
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
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEdit(ot)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        {ot.status === 'PENDING' && (
                          <>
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
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Overtime Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveEdit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-base font-bold text-slate-900">Edit Data Lembur</h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Tanggal Lembur
              </label>
              <input
                type="date"
                required
                value={editing.overtimeDate}
                onChange={(e) =>
                  setEditing({ ...editing, overtimeDate: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Mulai
                </label>
                <input
                  type="time"
                  required
                  value={editing.startTime}
                  onChange={(e) =>
                    setEditing({ ...editing, startTime: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Selesai
                </label>
                <input
                  type="time"
                  required
                  value={editing.endTime}
                  onChange={(e) =>
                    setEditing({ ...editing, endTime: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Alasan / Pekerjaan
              </label>
              <textarea
                required
                rows={3}
                value={editing.reason}
                onChange={(e) => setEditing({ ...editing, reason: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
