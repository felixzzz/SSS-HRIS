'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  MapPin,
  Pencil,
  X,
} from 'lucide-react';
import { formatDateID, formatTimeID } from '@/lib/format';

interface AttendanceRow {
  id: string;
  workDate: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInLat: number;
  checkInLng: number;
  checkInDistanceMeters: number | null;
  checkInAccuracyMeters: number | null;
  checkOutAccuracyMeters: number | null;
  checkInSelfie: string;
  checkOutSelfie: string | null;
  status: string;
  lateMinutes: number;
  workDurationMinutes: number;
  notes: string | null;
  employee: {
    nik: string;
    fullName: string;
    position: string;
    department: { name: string };
  };
  checkInLocation: { name: string } | null;
}

interface CorrectionRow {
  id: string;
  workDate: string;
  requestedCheckIn: string;
  requestedCheckOut: string;
  reason: string;
  status: string;
  employee: {
    nik: string;
    fullName: string;
    department: { name: string };
  };
}

export function AttendanceMonitorClient({ isAdmin }: { isAdmin: boolean }) {
  const [logs, setLogs] = useState<AttendanceRow[]>([]);
  const [corrections, setCorrections] = useState<CorrectionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLogs, setTotalLogs] = useState(0);
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [previewLog, setPreviewLog] = useState<AttendanceRow | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [editLog, setEditLog] = useState<{
    id: string;
    employeeName: string;
    workDate: string;
    checkInTime: string;
    checkOutTime: string;
    status: string;
    notes: string;
  } | null>(null);
  const [editError, setEditError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const attRes = await fetch(
        `/api/attendance?from=${from}&to=${to}&page=${page}&pageSize=25&includeSelfies=false`
      );
      if (attRes.ok) {
        const j = await attRes.json();
        setLogs(j.data ?? []);
        setTotalPages(j.pagination?.totalPages ?? 1);
        setTotalLogs(j.pagination?.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [from, to, page]);

  const loadCorrections = useCallback(async () => {
    const corrRes = await fetch('/api/attendance/corrections?status=PENDING');
    if (corrRes.ok) {
      const j = await corrRes.json();
      setCorrections(j.data ?? []);
    }
  }, []);

  const loadAll = useCallback(async () => {
    await Promise.all([loadLogs(), loadCorrections()]);
  }, [loadLogs, loadCorrections]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  useEffect(() => {
    loadCorrections();
  }, [loadCorrections]);

  async function reviewCorrection(id: string, decision: 'APPROVED' | 'REJECTED') {
    const res = await fetch(`/api/attendance/corrections/${id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    });
    if (res.ok) {
      loadAll();
    }
  }

  async function openSelfieModal(log: AttendanceRow) {
    setPreviewLog(log);
    if (log.checkInSelfie) return;
    setPreviewLoading(true);
    try {
      const res = await fetch(`/api/attendance/${log.id}`);
      if (res.ok) {
        const j = await res.json();
        if (j.ok && j.data) {
          setPreviewLog((prev) =>
            prev && prev.id === log.id
              ? {
                  ...prev,
                  checkInSelfie: j.data.checkInSelfie,
                  checkOutSelfie: j.data.checkOutSelfie,
                }
              : prev
          );
        }
      }
    } finally {
      setPreviewLoading(false);
    }
  }

  function openEditModal(log: AttendanceRow) {
    setEditError('');
    setEditLog({
      id: log.id,
      employeeName: log.employee.fullName,
      workDate: log.workDate,
      checkInTime: formatTimeID(log.checkInAt).replace('.', ':'),
      checkOutTime: log.checkOutAt
        ? formatTimeID(log.checkOutAt).replace('.', ':')
        : '',
      status: log.status,
      notes: '',
    });
  }

  async function saveManualEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editLog) return;
    setEditError('');
    const res = await fetch(`/api/attendance/${editLog.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        checkInTime: editLog.checkInTime,
        checkOutTime: editLog.checkOutTime || null,
        status: editLog.status,
        notes: editLog.notes,
      }),
    });
    const j = await res.json();
    if (!res.ok || !j.ok) {
      setEditError(j.error ?? 'Gagal menyimpan koreksi absensi');
      return;
    }
    setEditLog(null);
    loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Monitoring Absensi</h1>
          <p className="text-sm text-slate-500">
            Pantau kehadiran real-time, verifikasi selfie ber-watermark, dan kelola
            koreksi absensi
          </p>
        </div>
        <a
          href={`/api/attendance?from=${from}&to=${to}&format=csv`}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 w-fit"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </a>
      </div>

      {/* Pending Corrections Queue */}
      {corrections.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-amber-900">
              Antrean Pengajuan Koreksi Absensi ({corrections.length})
            </h2>
            <span className="text-xs text-amber-700">
              Approve akan otomatis memperbarui log absensi
            </span>
          </div>
          <div className="overflow-x-auto rounded-xl border border-amber-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Tanggal</th>
                  <th className="px-3 py-2.5">Karyawan</th>
                  <th className="px-3 py-2.5">Jam Diajukan</th>
                  <th className="px-3 py-2.5">Alasan</th>
                  <th className="px-3 py-2.5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {corrections.map((c) => (
                  <tr key={c.id}>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {formatDateID(c.workDate)}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-semibold text-slate-900">
                        {c.employee.fullName}
                      </span>{' '}
                      <span className="text-slate-500">({c.employee.nik})</span>
                    </td>
                    <td className="px-3 py-2.5 font-medium whitespace-nowrap">
                      {c.requestedCheckIn} – {c.requestedCheckOut}
                    </td>
                    <td className="px-3 py-2.5 max-w-xs">{c.reason}</td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => reviewCorrection(c.id, 'APPROVED')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewCorrection(c.id, 'REJECTED')}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          <X className="h-3.5 w-3.5" />
                          Tolak
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Dari Tanggal
          </label>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setPage(1);
              setFrom(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Sampai Tanggal
          </label>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setPage(1);
              setTo(e.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Karyawan</th>
                <th className="px-4 py-3">Check-In</th>
                <th className="px-4 py-3">Check-Out</th>
                <th className="px-4 py-3">Lokasi / Jarak</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Memuat data absensi...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Tidak ada data absensi pada rentang tanggal ini
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatDateID(log.workDate)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {log.employee.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {log.employee.nik} • {log.employee.department.name}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {formatTimeID(log.checkInAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {log.checkOutAt ? formatTimeID(log.checkOutAt) : '-'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        {log.checkInLocation?.name ?? (log.status === 'WFA' ? 'WFA' : 'GPS')}
                        {log.checkInDistanceMeters !== null
                          ? ` (${log.checkInDistanceMeters}m)`
                          : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          log.status === 'ON_TIME'
                            ? 'bg-emerald-100 text-emerald-700'
                            : log.status === 'WFA'
                              ? 'bg-sky-100 text-sky-700'
                              : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {log.status}
                        {log.lateMinutes > 0 ? ` (${log.lateMinutes}m)` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openSelfieModal(log)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Selfie
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => openEditModal(log)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Koreksi
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Total <strong>{totalLogs}</strong> log • Halaman <strong>{page}</strong>{' '}
            dari <strong>{totalPages}</strong>
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Selfie Modal */}
      {previewLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">
                  {previewLog.employee.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  {formatDateID(previewLog.workDate)} • Lat:{' '}
                  {previewLog.checkInLat.toFixed(5)}, Lng:{' '}
                  {previewLog.checkInLng.toFixed(5)}
                  {previewLog.checkInAccuracyMeters !== null
                    ? ` (±${previewLog.checkInAccuracyMeters}m)`
                    : ''}
                </p>
              </div>
              <button
                onClick={() => setPreviewLog(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {previewLoading && !previewLog.checkInSelfie ? (
                <div className="col-span-full py-12 text-center text-sm text-slate-400">
                  Memuat foto selfie...
                </div>
              ) : (
                <>
                  <div>
                    <p className="text-xs font-medium text-slate-600 mb-1">
                      Selfie Check-In ({formatTimeID(previewLog.checkInAt)})
                    </p>
                    {previewLog.checkInSelfie ? (
                      <img
                        src={previewLog.checkInSelfie}
                        alt="Selfie Check-In"
                        className="w-full rounded-xl border border-slate-200 object-cover aspect-video"
                      />
                    ) : (
                      <div className="flex w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 aspect-video text-xs text-slate-400">
                        Selfie tidak tersedia
                      </div>
                    )}
                  </div>
                  {previewLog.checkOutSelfie && (
                    <div>
                      <p className="text-xs font-medium text-slate-600 mb-1">
                        Selfie Check-Out (
                        {previewLog.checkOutAt ? formatTimeID(previewLog.checkOutAt) : '-'})
                      </p>
                      <img
                        src={previewLog.checkOutSelfie}
                        alt="Selfie Check-Out"
                        className="w-full rounded-xl border border-slate-200 object-cover aspect-video"
                      />
                    </div>
                  )}
                </>
              )}
            </div>
            {previewLog.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg">
                Catatan: {previewLog.notes}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Admin Manual Edit Modal */}
      {editLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveManualEdit}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Koreksi Manual Absensi
                </h3>
                <p className="text-xs text-slate-500">
                  {editLog.employeeName} • {formatDateID(editLog.workDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditLog(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {editError && (
              <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">
                {editError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Jam Check-In (WIB)
                </label>
                <input
                  type="time"
                  required
                  value={editLog.checkInTime}
                  onChange={(e) =>
                    setEditLog({ ...editLog, checkInTime: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Jam Check-Out (WIB)
                </label>
                <input
                  type="time"
                  value={editLog.checkOutTime}
                  onChange={(e) =>
                    setEditLog({ ...editLog, checkOutTime: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Status Kehadiran
              </label>
              <select
                value={editLog.status}
                onChange={(e) => setEditLog({ ...editLog, status: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              >
                <option value="ON_TIME">ON_TIME</option>
                <option value="LATE">LATE</option>
                <option value="WFA">WFA</option>
                <option value="ABSENT">ABSENT</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Alasan Koreksi (Wajib untuk Audit Log) *
              </label>
              <textarea
                required
                minLength={3}
                rows={2}
                value={editLog.notes}
                onChange={(e) => setEditLog({ ...editLog, notes: e.target.value })}
                placeholder="Contoh: Konfirmasi lupa Check-Out oleh atasan"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditLog(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Simpan Koreksi
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
