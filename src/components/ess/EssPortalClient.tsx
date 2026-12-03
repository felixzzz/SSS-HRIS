'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  Printer,
  RefreshCw,
  Upload,
} from 'lucide-react';
import {
  calculateDistanceMeters,
  findNearestWorkLocation,
} from '@/lib/geofence';
import { formatDateID, formatIDR, formatTimeID } from '@/lib/format';

interface EmployeeSummary {
  id: string;
  nik: string;
  fullName: string;
  position: string;
  allowWfa: boolean;
  departmentName: string;
  workLocation: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
  } | null;
  workSchedule: {
    name: string;
    startTime: string;
    endTime: string;
    gracePeriodMinutes: number;
  } | null;
}

interface TodayLog {
  id: string;
  checkInAt: string;
  checkOutAt: string | null;
  status: string;
  lateMinutes: number;
  workDurationMinutes: number;
}

interface AttendanceHistoryItem {
  id: string;
  workDate: string;
  checkInAt: string;
  checkOutAt: string | null;
  status: string;
  lateMinutes: number;
  workDurationMinutes: number;
  checkInDistanceMeters: number | null;
}

interface OvertimeItem {
  id: string;
  overtimeDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  reason: string;
  status: string;
  reviewNotes: string | null;
}

interface PayslipItem {
  id: string;
  presentDaysCount: number;
  lateDaysCount: number;
  approvedOvertimeMinutes: number;
  baseSalary: number;
  fixedAllowance: number;
  dailyAllowanceTotal: number;
  overtimePay: number;
  lateDeduction: number;
  otherAdjustment: number;
  netSalary: number;
  period: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    status: string;
  };
  employee: {
    nik: string;
    fullName: string;
    position: string;
    bankName: string | null;
    bankAccountNumber: string | null;
    bankAccountHolder: string | null;
    department: { name: string };
  };
}

export function EssPortalClient({
  employee,
  initialTodayLog,
  activeLocations = [],
}: {
  employee: EmployeeSummary | null;
  initialTodayLog: TodayLog | null;
  activeLocations?: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
  }[];
}) {
  const [tab, setTab] = useState<'attendance' | 'overtime' | 'payslips'>('attendance');
  const [todayLog, setTodayLog] = useState<TodayLog | null>(initialTodayLog);
  const [nowClock, setNowClock] = useState<string>('');

  // GPS state
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string>('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [isWfaMode, setIsWfaMode] = useState(false);

  // Camera & Selfie state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [selfieDataUrl, setSelfieDataUrl] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // History, Overtime, Payslips
  const [history, setHistory] = useState<AttendanceHistoryItem[]>([]);
  const [overtimes, setOvertimes] = useState<OvertimeItem[]>([]);
  const [payslips, setPayslips] = useState<PayslipItem[]>([]);
  const [selectedSlip, setSelectedSlip] = useState<PayslipItem | null>(null);

  // Overtime form
  const [editingOtId, setEditingOtId] = useState<string | null>(null);
  const [otDate, setOtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [otStart, setOtStart] = useState('17:30');
  const [otEnd, setOtEnd] = useState('19:30');
  const [otReason, setOtReason] = useState('');

  useEffect(() => {
    const updateClock = () => {
      setNowClock(
        new Intl.DateTimeFormat('id-ID', {
          weekday: 'long',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
          timeZone: 'Asia/Jakarta',
        }).format(new Date())
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError('Browser Anda tidak mendukung Geolocation.');
      return;
    }
    setGpsLoading(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsLoading(false);
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? 'Izin lokasi ditolak. Aktifkan GPS untuk melakukan absensi.'
            : 'Gagal mendapatkan koordinat GPS.'
        );
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  const loadEssData = useCallback(async () => {
    const [attRes, otRes, slipRes] = await Promise.all([
      fetch('/api/attendance?scope=mine'),
      fetch('/api/overtime?scope=mine'),
      fetch('/api/payroll/my-payslips'),
    ]);
    if (attRes.ok) {
      const j = await attRes.json();
      setHistory(j.data ?? []);
    }
    if (otRes.ok) {
      const j = await otRes.json();
      setOvertimes(j.data ?? []);
    }
    if (slipRes.ok) {
      const j = await slipRes.json();
      const list = j.data ?? [];
      setPayslips(list);
      if (list.length > 0 && !selectedSlip) {
        setSelectedSlip(list[0]);
      }
    }
  }, [selectedSlip]);

  useEffect(() => {
    fetchGps();
    loadEssData();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [fetchGps, loadEssData]);

  async function startCamera() {
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setCameraError('Kamera tidak tersedia atau izin ditolak. Gunakan unggah foto di bawah.');
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  function capturePhoto() {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const targetWidth = 480;
    const ratio = video.videoHeight ? video.videoHeight / video.videoWidth : 0.75;
    canvas.width = targetWidth;
    canvas.height = Math.round(targetWidth * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    setSelfieDataUrl(dataUrl);
    stopCamera();
  }

  function handleFileFallback(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const targetWidth = Math.min(480, img.width);
        const ratio = img.height / img.width;
        canvas.width = targetWidth;
        canvas.height = Math.round(targetWidth * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setSelfieDataUrl(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleAttendance(type: 'check-in' | 'check-out') {
    if (!coords) {
      setFeedback({ type: 'err', msg: 'Koordinat GPS belum ditemukan.' });
      return;
    }
    if (!selfieDataUrl) {
      setFeedback({ type: 'err', msg: 'Ambil foto selfie terlebih dahulu.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/attendance/${type}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: coords.lat,
          longitude: coords.lng,
          selfie: selfieDataUrl,
          ...(type === 'check-in' ? { isWfaMode } : {}),
          notes: notes.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ type: 'err', msg: json.error ?? 'Gagal mencatat absensi.' });
        return;
      }
      setTodayLog({
        id: json.data.id,
        checkInAt: json.data.checkInAt,
        checkOutAt: json.data.checkOutAt ?? null,
        status: json.data.status,
        lateMinutes: json.data.lateMinutes,
        workDurationMinutes: json.data.workDurationMinutes,
      });
      setSelfieDataUrl('');
      setNotes('');
      setFeedback({
        type: 'ok',
        msg: type === 'check-in' ? 'Check-In berhasil dicatat!' : 'Check-Out berhasil dicatat!',
      });
      loadEssData();
    } catch {
      setFeedback({ type: 'err', msg: 'Gagal menghubungi server.' });
    } finally {
      setSubmitting(false);
    }
  }

  function startEditOvertime(ot: OvertimeItem) {
    setEditingOtId(ot.id);
    setOtDate(ot.overtimeDate.slice(0, 10));
    setOtStart(ot.startTime);
    setOtEnd(ot.endTime);
    setOtReason(ot.reason);
    setFeedback(null);
  }

  function cancelEditOvertime() {
    setEditingOtId(null);
    setOtDate(new Date().toISOString().slice(0, 10));
    setOtStart('17:30');
    setOtEnd('19:30');
    setOtReason('');
  }

  async function handleSubmitOvertime(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const url = editingOtId ? `/api/overtime/${editingOtId}` : '/api/overtime';
      const method = editingOtId ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          overtimeDate: otDate,
          startTime: otStart,
          endTime: otEnd,
          reason: otReason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ type: 'err', msg: json.error ?? 'Gagal menyimpan lembur.' });
        return;
      }
      const wasEdit = Boolean(editingOtId);
      cancelEditOvertime();
      setFeedback({
        type: 'ok',
        msg: wasEdit
          ? 'Pengajuan lembur berhasil diperbarui.'
          : 'Pengajuan lembur dikirim ke atasan.',
      });
      loadEssData();
    } finally {
      setSubmitting(false);
    }
  }

  if (!employee) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
        Akun Anda belum terhubung dengan data profil karyawan. Hubungi tim HR PT SSS.
      </div>
    );
  }

  const resolvedTarget = (() => {
    if (!coords || !employee) return null;
    if (employee.workLocation) {
      return {
        location: employee.workLocation,
        distanceMeters: calculateDistanceMeters(
          coords.lat,
          coords.lng,
          employee.workLocation.latitude,
          employee.workLocation.longitude
        ),
      };
    }
    return findNearestWorkLocation(coords.lat, coords.lng, activeLocations);
  })();

  const targetLocation = resolvedTarget?.location ?? employee?.workLocation ?? null;
  const distanceMeters = resolvedTarget?.distanceMeters ?? null;

  const withinRadius =
    distanceMeters !== null && targetLocation
      ? distanceMeters <= targetLocation.radiusMeters
      : activeLocations.length === 0;

  const isEffectiveWfa = isWfaMode || todayLog?.status === 'WFA';
  const canCheckIn = !todayLog;
  const canCheckOut = Boolean(todayLog && !todayLog.checkOutAt);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Employee Self-Service (ESS)
          </h1>
          <p className="text-sm text-slate-500">
            {employee.fullName} ({employee.nik}) • {employee.position} —{' '}
            {employee.departmentName}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700">
          {nowClock || 'Memuat waktu WIB...'}
        </div>
      </div>

      {/* Tabs */}
      <div className="no-print flex gap-2 overflow-x-auto border-b border-slate-200 pb-2">
        <button
          onClick={() => setTab('attendance')}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition ${
            tab === 'attendance'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Camera className="h-4 w-4" />
          Absensi Hari Ini
        </button>
        <button
          onClick={() => setTab('overtime')}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition ${
            tab === 'overtime'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Clock className="h-4 w-4" />
          Riwayat &amp; Lembur
        </button>
        <button
          onClick={() => setTab('payslips')}
          className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition ${
            tab === 'payslips'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileText className="h-4 w-4" />
          Slip Gaji
        </button>
      </div>

      {feedback && (
        <div
          className={`no-print rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* TAB 1: ABSENSI */}
      {tab === 'attendance' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Status Card + GPS */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Status Kehadiran Hari Ini
              </h2>
              {employee.workSchedule && (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                  Shift {employee.workSchedule.startTime} - {employee.workSchedule.endTime}
                </span>
              )}
            </div>

            {todayLog ? (
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-200">
                <div>
                  <p className="text-xs text-slate-500">Check-In</p>
                  <p className="text-lg font-bold text-slate-900">
                    {formatTimeID(todayLog.checkInAt)} WIB
                  </p>
                  <span className="inline-block mt-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    {todayLog.status}
                    {todayLog.lateMinutes > 0 ? ` (${todayLog.lateMinutes}m)` : ''}
                  </span>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Check-Out</p>
                  <p className="text-lg font-bold text-slate-900">
                    {todayLog.checkOutAt ? `${formatTimeID(todayLog.checkOutAt)} WIB` : 'Belum'}
                  </p>
                  {todayLog.workDurationMinutes > 0 && (
                    <p className="text-xs text-slate-500 mt-1">
                      Durasi: {Math.floor(todayLog.workDurationMinutes / 60)}j{' '}
                      {todayLog.workDurationMinutes % 60}m
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600">
                Anda belum melakukan Check-In hari ini.
              </div>
            )}

            {/* GPS Info */}
            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-medium text-slate-800">
                  <MapPin className="h-4 w-4 text-blue-600" />
                  Lokasi GPS
                </span>
                <button
                  type="button"
                  onClick={fetchGps}
                  className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
                >
                  <RefreshCw className={`h-3 w-3 ${gpsLoading ? 'animate-spin' : ''}`} />
                  Perbarui GPS
                </button>
              </div>

              {gpsError ? (
                <p className="text-xs text-rose-600">{gpsError}</p>
              ) : coords ? (
                <div className="text-xs text-slate-600 space-y-1">
                  <p>
                    Koordinat: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                  </p>
                  {targetLocation ? (
                    <>
                      <p>
                        Kantor: <strong>{targetLocation.name}</strong> • Jarak:{' '}
                        <span
                          className={`font-semibold ${
                            withinRadius || isEffectiveWfa ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {distanceMeters}m
                        </span>{' '}
                        (maks {targetLocation.radiusMeters}m)
                      </p>
                      {!withinRadius && !isEffectiveWfa && (canCheckIn || canCheckOut) && (
                        <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-rose-700 font-medium">
                          Di luar radius kantor ({distanceMeters}m &gt;{' '}
                          {targetLocation.radiusMeters}m). {canCheckIn ? 'Check-In' : 'Check-Out'}{' '}
                          diblokir kecuali mode WFA aktif.
                        </p>
                      )}
                    </>
                  ) : (
                    !isEffectiveWfa &&
                    (canCheckIn || canCheckOut) && (
                      <p className="text-amber-700">
                        Belum ada lokasi kantor aktif yang dikonfigurasi.
                      </p>
                    )
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">Mencari koordinat GPS...</p>
              )}

              {employee.allowWfa && canCheckIn && (
                <label className="flex items-center gap-2 pt-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={isWfaMode}
                    onChange={(e) => setIsWfaMode(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Mode WFA / Tugas Lapangan (izinkan absen di luar radius kantor)
                </label>
              )}
            </div>
          </div>

          {/* Camera Selfie & Action */}
          {(canCheckIn || canCheckOut) && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900">
                Verifikasi Selfie {canCheckIn ? 'Check-In' : 'Check-Out'}
              </h2>

              {!selfieDataUrl ? (
                <div className="space-y-3">
                  {cameraActive ? (
                    <div className="space-y-3">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full rounded-xl bg-slate-900 aspect-video object-cover"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={capturePhoto}
                          className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                          Ambil Foto Selfie
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                        >
                          Batal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-3">
                      <Camera className="h-8 w-8 text-slate-400" />
                      {cameraError && (
                        <p className="text-xs text-rose-600">{cameraError}</p>
                      )}
                      <div className="flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={startCamera}
                          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                          Buka Kamera
                        </button>
                        <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                          <Upload className="h-4 w-4" />
                          Pilih / Kamera HP
                          <input
                            type="file"
                            accept="image/*"
                            capture="user"
                            onChange={handleFileFallback}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <img
                    src={selfieDataUrl}
                    alt="Preview Selfie"
                    className="w-full rounded-xl border border-slate-200 aspect-video object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setSelfieDataUrl('')}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Ulangi Foto Selfie
                  </button>
                </div>
              )}

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan opsional (misal: kunjungan klien)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />

              <button
                type="button"
                disabled={
                  submitting ||
                  !coords ||
                  !selfieDataUrl ||
                  (!withinRadius && !isEffectiveWfa)
                }
                onClick={() => handleAttendance(canCheckIn ? 'check-in' : 'check-out')}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {canCheckIn ? 'Kirim Check-In Sekarang' : 'Kirim Check-Out Sekarang'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: RIWAYAT & LEMBUR */}
      {tab === 'overtime' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSubmitOvertime}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm h-fit"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                {editingOtId ? 'Edit Pengajuan Lembur' : 'Ajukan Lembur (Overtime)'}
              </h2>
              {editingOtId && (
                <button
                  type="button"
                  onClick={cancelEditOvertime}
                  className="text-xs font-medium text-slate-500 hover:text-slate-700"
                >
                  Batal
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Tanggal Lembur
              </label>
              <input
                type="date"
                required
                value={otDate}
                onChange={(e) => setOtDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                  value={otStart}
                  onChange={(e) => setOtStart(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Selesai
                </label>
                <input
                  type="time"
                  required
                  value={otEnd}
                  onChange={(e) => setOtEnd(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                value={otReason}
                onChange={(e) => setOtReason(e.target.value)}
                placeholder="Contoh: Penyelesaian closing laporan bulanan"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {editingOtId ? 'Simpan Perubahan' : 'Kirim Pengajuan'}
            </button>
          </form>

          <div className="lg:col-span-2 space-y-6">
            {/* Overtime List */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Riwayat Pengajuan Lembur
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Tanggal</th>
                      <th className="py-2 pr-3">Jam</th>
                      <th className="py-2 pr-3">Durasi</th>
                      <th className="py-2 pr-3">Alasan</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overtimes.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          Belum ada pengajuan lembur
                        </td>
                      </tr>
                    ) : (
                      overtimes.map((ot) => (
                        <tr key={ot.id}>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            {formatDateID(ot.overtimeDate)}
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            {ot.startTime} - {ot.endTime}
                          </td>
                          <td className="py-2.5 pr-3">
                            {(ot.durationMinutes / 60).toFixed(1)} jam
                          </td>
                          <td className="py-2.5 pr-3 max-w-xs truncate">{ot.reason}</td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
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
                          <td className="py-2.5">
                            {ot.status === 'PENDING' ? (
                              <button
                                type="button"
                                onClick={() => startEditOvertime(ot)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                              >
                                <Pencil className="h-3 w-3" />
                                Edit
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Attendance History */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Riwayat Absensi Saya
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Tanggal</th>
                      <th className="py-2 pr-3">Check-In</th>
                      <th className="py-2 pr-3">Check-Out</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Telat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {history.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-400">
                          Belum ada riwayat absensi
                        </td>
                      </tr>
                    ) : (
                      history.map((h) => (
                        <tr key={h.id}>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            {formatDateID(h.workDate)}
                          </td>
                          <td className="py-2.5 pr-3">{formatTimeID(h.checkInAt)}</td>
                          <td className="py-2.5 pr-3">
                            {h.checkOutAt ? formatTimeID(h.checkOutAt) : '-'}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                h.status === 'ON_TIME'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : h.status === 'WFA'
                                    ? 'bg-sky-100 text-sky-700'
                                    : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {h.status}
                            </span>
                          </td>
                          <td className="py-2.5">
                            {h.lateMinutes > 0 ? `${h.lateMinutes}m` : '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SLIP GAJI */}
      {tab === 'payslips' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="no-print space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm h-fit">
            <h2 className="text-sm font-semibold text-slate-900 px-2 pb-2">
              Daftar Slip Gaji
            </h2>
            {payslips.length === 0 ? (
              <p className="px-2 py-4 text-xs text-slate-500">
                Belum ada slip gaji yang dipublikasikan.
              </p>
            ) : (
              payslips.map((slip) => (
                <button
                  key={slip.id}
                  onClick={() => setSelectedSlip(slip)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    selectedSlip?.id === slip.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900">
                    {slip.period.name}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Take Home Pay: {formatIDR(slip.netSalary)}
                  </p>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-2">
            {selectedSlip ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 md:p-8 shadow-sm space-y-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                      PT SSS — Slip Gaji Resmi
                    </p>
                    <h3 className="text-xl font-bold text-slate-900 mt-1">
                      Periode {selectedSlip.period.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {formatDateID(selectedSlip.period.startDate)} –{' '}
                      {formatDateID(selectedSlip.period.endDate)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print self-start flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak / PDF
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="text-slate-500">Nama / NIK</p>
                    <p className="font-semibold text-slate-900">
                      {selectedSlip.employee.fullName} ({selectedSlip.employee.nik})
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Jabatan / Departemen</p>
                    <p className="font-semibold text-slate-900">
                      {selectedSlip.employee.position} —{' '}
                      {selectedSlip.employee.department.name}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Rekening Transfer</p>
                    <p className="font-semibold text-slate-900">
                      {selectedSlip.employee.bankName ?? '-'}{' '}
                      {selectedSlip.employee.bankAccountNumber ?? ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Rekap Kehadiran</p>
                    <p className="font-semibold text-slate-900">
                      {selectedSlip.presentDaysCount} hari hadir •{' '}
                      {selectedSlip.lateDaysCount}x telat •{' '}
                      {(selectedSlip.approvedOvertimeMinutes / 60).toFixed(1)}j lembur
                    </p>
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-200 pt-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Gaji Pokok</span>
                    <span className="font-medium">{formatIDR(selectedSlip.baseSalary)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Tunjangan Tetap</span>
                    <span className="font-medium">
                      {formatIDR(selectedSlip.fixedAllowance)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">
                      Tunjangan Harian (Makan &amp; Transport × {selectedSlip.presentDaysCount} hari)
                    </span>
                    <span className="font-medium">
                      {formatIDR(selectedSlip.dailyAllowanceTotal)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Upah Lembur (Approved)</span>
                    <span className="font-medium">{formatIDR(selectedSlip.overtimePay)}</span>
                  </div>
                  <div className="flex justify-between text-rose-600">
                    <span>Potongan Keterlambatan</span>
                    <span>- {formatIDR(selectedSlip.lateDeduction)}</span>
                  </div>
                  {selectedSlip.otherAdjustment !== 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Penyesuaian Lainnya</span>
                      <span>{formatIDR(selectedSlip.otherAdjustment)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900">
                    <span>Total Gaji Bersih (Take Home Pay)</span>
                    <span className="text-blue-600">{formatIDR(selectedSlip.netSalary)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                Pilih periode slip gaji di sebelah kiri untuk melihat rincian.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
