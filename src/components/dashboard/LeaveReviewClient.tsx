'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Eye, X } from 'lucide-react';
import { formatDateID } from '@/lib/format';

interface LeaveRow {
  id: string;
  type: 'ANNUAL' | 'SICK' | 'PERMIT';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  attachmentKey: string | null;
  status: string;
  employee: {
    nik: string;
    fullName: string;
    department: { name: string };
  };
}

const TYPE_LABEL: Record<string, string> = {
  ANNUAL: 'Cuti Tahunan',
  SICK: 'Sakit',
  PERMIT: 'Izin',
};

export function LeaveReviewClient() {
  const [items, setItems] = useState<LeaveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/leave');
      if (res.ok) {
        const j = await res.json();
        setItems(j.data?.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function review(id: string, decision: 'APPROVED' | 'REJECTED') {
    const res = await fetch(`/api/leave/${id}/review`, {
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
        <h1 className="text-2xl font-bold text-slate-900">
          Manajemen Cuti, Izin &amp; Sakit
        </h1>
        <p className="text-sm text-slate-500">
          Tinjau pengajuan cuti tahunan, izin, dan surat keterangan sakit karyawan
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3">Karyawan</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Durasi</th>
                <th className="px-4 py-3">Alasan &amp; Lampiran</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Memuat data cuti &amp; izin...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    Belum ada pengajuan cuti / izin / sakit
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {item.employee.fullName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {item.employee.nik} • {item.employee.department.name}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                        {TYPE_LABEL[item.type] ?? item.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs">
                      {formatDateID(item.startDate)} – {formatDateID(item.endDate)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium">
                      {item.days} hari kerja
                    </td>
                    <td className="px-4 py-3 max-w-xs">
                      <p className="text-slate-700">{item.reason}</p>
                      {item.attachmentKey && (
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(item.attachmentKey)}
                          className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Lihat Lampiran Surat
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          item.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : item.status === 'REJECTED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {item.status === 'PENDING' ? (
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => review(item.id, 'APPROVED')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            onClick={() => review(item.id, 'REJECTED')}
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

      {/* Attachment Modal */}
      {previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Lampiran Surat Keterangan</h3>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={previewUrl}
              alt="Lampiran Cuti / Sakit"
              className="w-full max-h-[70vh] rounded-xl border border-slate-200 object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
