'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarOff,
  CalendarRange,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  KeyRound,
  Loader2,
  MapPin,
  Moon,
  Pencil,
  Printer,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  findNearestWorkLocation,
  getJakartaDateString,
  MAX_GPS_ACCURACY_METERS,
} from '@/lib/geofence';
import { getJakartaDayOfWeek, shiftJakartaDateString } from '@/lib/shift';
import { formatDateID, formatIDR, formatTimeID } from '@/lib/format';

interface EmployeeSummary {
  id: string;
  nik: string;
  fullName: string;
  position: string;
  allowWfa: boolean;
  departmentName: string;
  workLocations: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
  }[];
  isOffToday?: boolean;
  workSchedule: {
    name: string;
    startTime: string;
    endTime: string;
    gracePeriodMinutes: number;
    isOvernight?: boolean;
  } | null;
}

interface EssShiftSchedule {
  id: string;
  name: string;
  workDays: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  color: string;
  isDefault: boolean;
}

interface EssShiftAssignment {
  id: string;
  shiftDate: string;
  workScheduleId: string | null;
  isOff: boolean;
  notes: string | null;
  workSchedule: EssShiftSchedule | null;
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

interface CorrectionItem {
  id: string;
  workDate: string;
  requestedCheckIn: string;
  requestedCheckOut: string;
  reason: string;
  status: string;
  reviewNotes: string | null;
}

interface LeaveItem {
  id: string;
  type: 'ANNUAL' | 'SICK' | 'PERMIT';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  attachmentKey: string | null;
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
  adjustmentNotes?: string | null;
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
  const [tab, setTab] = useState<
    'attendance' | 'shifts' | 'leave' | 'overtime' | 'payslips' | 'account'
  >('attendance');
  const [todayLog, setTodayLog] = useState<TodayLog | null>(initialTodayLog);
  const [myShiftStart, setMyShiftStart] = useState<string>(() =>
    getJakartaDateString(new Date())
  );
  const [myShiftDates, setMyShiftDates] = useState<string[]>([]);
  const [myShiftSchedules, setMyShiftSchedules] = useState<EssShiftSchedule[]>([]);
  const [myShiftAssignments, setMyShiftAssignments] = useState<EssShiftAssignment[]>([]);
  const [myDefaultScheduleId, setMyDefaultScheduleId] = useState<string | null>(null);
  const [myShiftsLoading, setMyShiftsLoading] = useState<boolean>(false);
  const [nowClock, setNowClock] = useState<string>('');

  // GPS state (includes accuracy in meters)
  const [coords, setCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [gpsError, setGpsError] = useState<string>('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [isWfaMode, setIsWfaMode] = useState(false);

  // Live Camera & Watermarked Selfie state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [selfieDataUrl, setSelfieDataUrl] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  // History, Overtime, Corrections, Payslips
  const [history, setHistory] = useState<AttendanceHistoryItem[]>([]);
  const [overtimes, setOvertimes] = useState<OvertimeItem[]>([]);
  const [corrections, setCorrections] = useState<CorrectionItem[]>([]);
  const [leaves, setLeaves] = useState<LeaveItem[]>([]);
  const [leaveQuota, setLeaveQuota] = useState<{
    total: number;
    used: number;
    remaining: number;
  } | null>(null);
  const [payslips, setPayslips] = useState<PayslipItem[]>([]);
  const [selectedSlip, setSelectedSlip] = useState<PayslipItem | null>(null);

  // Overtime form
  const [editingOtId, setEditingOtId] = useState<string | null>(null);
  const [otDate, setOtDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [otStart, setOtStart] = useState('17:30');
  const [otEnd, setOtEnd] = useState('19:30');
  const [otReason, setOtReason] = useState('');

  // Attendance Correction form
  const [corrDate, setCorrDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [corrIn, setCorrIn] = useState('08:00');
  const [corrOut, setCorrOut] = useState('17:00');
  const [corrReason, setCorrReason] = useState('');

  // Leave Request form
  const [leaveType, setLeaveType] = useState<'ANNUAL' | 'SICK' | 'PERMIT'>('ANNUAL');
  const [leaveStart, setLeaveStart] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [leaveEnd, setLeaveEnd] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveAttachment, setLeaveAttachment] = useState('');

  // Change Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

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
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        });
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
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  const loadedTabsRef = useRef<Set<string>>(new Set());

  const loadAttendanceTab = useCallback(async () => {
    const attRes = await fetch('/api/attendance?scope=mine');
    if (attRes.ok) {
      const j = await attRes.json();
      setHistory(j.data ?? []);
    }
  }, []);

  const loadOvertimeTab = useCallback(async () => {
    const [attRes, otRes, corrRes] = await Promise.all([
      fetch('/api/attendance?scope=mine'),
      fetch('/api/overtime?scope=mine'),
      fetch('/api/attendance/corrections?scope=mine'),
    ]);
    if (attRes.ok) {
      const j = await attRes.json();
      setHistory(j.data ?? []);
    }
    if (otRes.ok) {
      const j = await otRes.json();
      setOvertimes(j.data ?? []);
    }
    if (corrRes.ok) {
      const j = await corrRes.json();
      setCorrections(j.data ?? []);
    }
  }, []);

  const loadLeaveTab = useCallback(async () => {
    const leaveRes = await fetch('/api/leave?scope=mine');
    if (leaveRes.ok) {
      const j = await leaveRes.json();
      setLeaves(j.data?.items ?? []);
      setLeaveQuota(j.data?.quota ?? null);
    }
  }, []);

  const loadPayslipsTab = useCallback(async () => {
    const slipRes = await fetch('/api/payroll/my-payslips');
    if (slipRes.ok) {
      const j = await slipRes.json();
      const list = j.data ?? [];
      setPayslips(list);
      if (list.length > 0) {
        setSelectedSlip((prev) => prev ?? list[0]);
      }
    }
  }, []);

  const loadEssData = useCallback(async () => {
    if (tab === 'overtime') {
      await loadOvertimeTab();
    } else if (tab === 'leave') {
      await loadLeaveTab();
    } else if (tab === 'payslips') {
      await loadPayslipsTab();
    } else if (tab === 'attendance') {
      await loadAttendanceTab();
    }
  }, [tab, loadAttendanceTab, loadOvertimeTab, loadLeaveTab, loadPayslipsTab]);

  useEffect(() => {
    if (tab !== 'shifts') return;
    let active = true;
    const end = shiftJakartaDateString(myShiftStart, 13);
    fetch(`/api/shifts?mine=true&startDate=${myShiftStart}&endDate=${end}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((j) => {
        if (!active || !j) return;
        setMyShiftDates(j.data?.dates ?? []);
        setMyShiftSchedules(j.data?.schedules ?? []);
        setMyShiftAssignments(j.data?.assignments ?? []);
        setMyDefaultScheduleId(j.data?.employees?.[0]?.workScheduleId ?? null);
        setMyShiftsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, myShiftStart]);

  useEffect(() => {
    if (tab === 'attendance' || tab === 'shifts' || tab === 'account') return;
    if (loadedTabsRef.current.has(tab)) return;
    loadedTabsRef.current.add(tab);
    let active = true;
    if (tab === 'overtime') {
      Promise.all([
        fetch('/api/attendance?scope=mine').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/overtime?scope=mine').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/attendance/corrections?scope=mine').then((r) =>
          r.ok ? r.json() : null
        ),
      ]).then(([att, ot, corr]) => {
        if (!active) return;
        if (att) setHistory(att.data ?? []);
        if (ot) setOvertimes(ot.data ?? []);
        if (corr) setCorrections(corr.data ?? []);
      });
    } else if (tab === 'leave') {
      fetch('/api/leave?scope=mine')
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!active || !j) return;
          setLeaves(j.data?.items ?? []);
          setLeaveQuota(j.data?.quota ?? null);
        });
    } else if (tab === 'payslips') {
      fetch('/api/payroll/my-payslips')
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!active || !j) return;
          const list = j.data ?? [];
          setPayslips(list);
          if (list.length > 0) {
            setSelectedSlip((prev) => prev ?? list[0]);
          }
        });
    }
    return () => {
      active = false;
    };
  }, [tab]);

  useEffect(() => {
    fetchGps();
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [fetchGps]);

  async function startCamera() {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Browser ini tidak mendukung akses kamera langsung (HTTPS/localhost diperlukan).'
      );
      return;
    }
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
      setCameraError(
        'Akses kamera ditolak atau tidak tersedia. Izinkan akses kamera di pengaturan browser untuk absensi.'
      );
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
    if (!videoRef.current || !employee) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    const targetWidth = 540;
    const ratio = video.videoHeight ? video.videoHeight / video.videoWidth : 0.75;
    canvas.width = targetWidth;
    canvas.height = Math.round(targetWidth * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Draw tamper-evident watermark banner at bottom of selfie
    const barHeight = 52;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(0, canvas.height - barHeight, canvas.width, barHeight);

    const wibStamp = new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: 'Asia/Jakarta',
    }).format(new Date());

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(
      `PT SSS • ${employee.fullName} (${employee.nik})`,
      12,
      canvas.height - 30
    );

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '11px monospace';
    const gpsText = coords
      ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)} (±${coords.accuracy}m)`
      : 'GPS N/A';
    ctx.fillText(`${wibStamp} WIB • ${gpsText}`, 12, canvas.height - 12);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    setSelfieDataUrl(dataUrl);
    stopCamera();
  }

  async function handleAttendance(type: 'check-in' | 'check-out') {
    if (!coords) {
      setFeedback({ type: 'err', msg: 'Koordinat GPS belum ditemukan.' });
      return;
    }
    if (!selfieDataUrl) {
      setFeedback({ type: 'err', msg: 'Ambil foto selfie langsung terlebih dahulu.' });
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
          accuracy: coords.accuracy,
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
        msg:
          type === 'check-in'
            ? 'Check-In berhasil dicatat!'
            : 'Check-Out berhasil dicatat!',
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

  async function handleSubmitCorrection(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/attendance/corrections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workDate: corrDate,
          requestedCheckIn: corrIn,
          requestedCheckOut: corrOut,
          reason: corrReason,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({
          type: 'err',
          msg: json.error ?? 'Gagal mengajukan koreksi absensi.',
        });
        return;
      }
      setCorrReason('');
      setFeedback({
        type: 'ok',
        msg: 'Pengajuan koreksi absensi berhasil dikirim ke atasan/HR.',
      });
      loadEssData();
    } finally {
      setSubmitting(false);
    }
  }

  function handleLeaveAttachmentFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const targetWidth = Math.min(800, img.width);
        const ratio = img.height / img.width;
        canvas.width = targetWidth;
        canvas.height = Math.round(targetWidth * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setLeaveAttachment(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: leaveType,
          startDate: leaveStart,
          endDate: leaveEnd,
          reason: leaveReason,
          ...(leaveAttachment ? { attachment: leaveAttachment } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ type: 'err', msg: json.error ?? 'Gagal mengajukan cuti/izin.' });
        return;
      }
      setLeaveReason('');
      setLeaveAttachment('');
      setFeedback({
        type: 'ok',
        msg: 'Pengajuan cuti/izin berhasil dikirim ke atasan/HR.',
      });
      loadEssData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'err', msg: 'Konfirmasi password baru tidak cocok.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setFeedback({ type: 'err', msg: json.error ?? 'Gagal mengubah password.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'ok', msg: 'Password Anda berhasil diperbarui.' });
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

  const candidateLocations =
    employee.workLocations.length > 0 ? employee.workLocations : activeLocations;

  const resolvedTarget = coords
    ? findNearestWorkLocation(coords.lat, coords.lng, candidateLocations)
    : null;

  const targetLocation =
    resolvedTarget?.location ?? employee.workLocations[0] ?? null;
  const distanceMeters = resolvedTarget?.distanceMeters ?? null;

  const withinRadius =
    distanceMeters !== null && targetLocation
      ? distanceMeters <= targetLocation.radiusMeters
      : candidateLocations.length === 0;

  const isEffectiveWfa = isWfaMode || todayLog?.status === 'WFA';
  const accuracyOk = coords ? coords.accuracy <= MAX_GPS_ACCURACY_METERS : false;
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
      <div className="no-print flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setTab('attendance')}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
            tab === 'attendance'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Camera className="h-4 w-4" />
          Absensi Hari Ini
        </button>
        <button
          onClick={() => setTab('shifts')}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
            tab === 'shifts'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <CalendarRange className="h-4 w-4" />
          Jadwal Shift
        </button>
        <button
          onClick={() => setTab('leave')}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
            tab === 'leave'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <CalendarOff className="h-4 w-4" />
          Cuti &amp; Izin
        </button>
        <button
          onClick={() => setTab('overtime')}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
            tab === 'overtime'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Clock className="h-4 w-4" />
          Riwayat, Koreksi &amp; Lembur
        </button>
        <button
          onClick={() => setTab('payslips')}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
            tab === 'payslips'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <FileText className="h-4 w-4" />
          Slip Gaji
        </button>
        <button
          onClick={() => setTab('account')}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
            tab === 'account'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100'
          }`}
        >
          <KeyRound className="h-4 w-4" />
          Password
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
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Status Kehadiran Hari Ini
              </h2>
              {employee.isOffToday ? (
                <span className="rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">
                  Libur (OFF)
                </span>
              ) : employee.workSchedule ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                  {employee.workSchedule.isOvernight && (
                    <Moon className="h-3 w-3 text-indigo-600" />
                  )}
                  {employee.workSchedule.name} ({employee.workSchedule.startTime} -{' '}
                  {employee.workSchedule.endTime})
                </span>
              ) : null}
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
                  Lokasi &amp; Akurasi GPS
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
                <div className="text-xs text-slate-600 space-y-1.5">
                  <p>
                    Koordinat: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)} • Akurasi:{' '}
                    <span
                      className={`font-semibold ${
                        accuracyOk || isEffectiveWfa ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      ±{coords.accuracy}m
                    </span>
                  </p>

                  {!accuracyOk && !isEffectiveWfa && (canCheckIn || canCheckOut) && (
                    <p className="rounded-lg bg-rose-50 px-2.5 py-1.5 text-rose-700 font-medium">
                      Sinyal GPS kurang akurat (±{coords.accuracy}m &gt;{' '}
                      {MAX_GPS_ACCURACY_METERS}m). Klik &quot;Perbarui GPS&quot; di area
                      terbuka.
                    </p>
                  )}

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

          {/* Live Camera Selfie & Action */}
          {(canCheckIn || canCheckOut) && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  Selfie Kamera Langsung ({canCheckIn ? 'Check-In' : 'Check-Out'})
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Live + Watermark
                </span>
              </div>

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
                      <p className="text-xs text-slate-500 max-w-xs">
                        Wajib menggunakan kamera langsung (tanpa unggah galeri). Waktu WIB
                        &amp; koordinat GPS akan di-watermark otomatis.
                      </p>
                      {cameraError && (
                        <p className="text-xs text-rose-600">{cameraError}</p>
                      )}
                      <button
                        type="button"
                        onClick={startCamera}
                        className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                      >
                        Buka Kamera Selfie
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <img
                    src={selfieDataUrl}
                    alt="Preview Selfie Ber-watermark"
                    className="w-full rounded-xl border border-slate-200 aspect-video object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setSelfieDataUrl('')}
                    className="text-xs font-medium text-blue-600 hover:underline"
                  >
                    Ambil Ulang Foto Selfie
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
                  (!withinRadius && !isEffectiveWfa) ||
                  (!accuracyOk && !isEffectiveWfa)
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

      {/* TAB 2: RIWAYAT, KOREKSI & LEMBUR */}
      {tab === 'overtime' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6">
            {/* Form Koreksi Absensi */}
            <form
              onSubmit={handleSubmitCorrection}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-base font-semibold text-slate-900">
                Ajukan Koreksi Absensi
              </h2>
              <p className="text-xs text-slate-500">
                Gunakan jika lupa Check-Out atau kendala perangkat saat jam kerja.
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tanggal Kerja
                </label>
                <input
                  type="date"
                  required
                  value={corrDate}
                  onChange={(e) => setCorrDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Jam Masuk
                  </label>
                  <input
                    type="time"
                    required
                    value={corrIn}
                    onChange={(e) => setCorrIn(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Jam Pulang
                  </label>
                  <input
                    type="time"
                    required
                    value={corrOut}
                    onChange={(e) => setCorrOut(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Alasan Koreksi
                </label>
                <textarea
                  required
                  rows={2}
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="Contoh: Lupa tekan Check-Out sebelum pulang"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Kirim Koreksi Absen
              </button>
            </form>

            {/* Form Lembur */}
            <form
              onSubmit={handleSubmitOvertime}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">
                  {editingOtId ? 'Edit Pengajuan Lembur' : 'Ajukan Lembur'}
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
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Mulai
                  </label>
                  <input
                    type="time"
                    required
                    value={otStart}
                    onChange={(e) => setOtStart(e.target.value)}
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
                    value={otEnd}
                    onChange={(e) => setOtEnd(e.target.value)}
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
                  rows={2}
                  value={otReason}
                  onChange={(e) => setOtReason(e.target.value)}
                  placeholder="Contoh: Penyelesaian closing laporan bulanan"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {editingOtId ? 'Simpan Perubahan' : 'Kirim Pengajuan Lembur'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 space-y-6">
            {/* Correction Requests List */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-semibold text-slate-900 mb-4">
                Status Pengajuan Koreksi Absen
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Tanggal</th>
                      <th className="py-2 pr-3">Jam Diajukan</th>
                      <th className="py-2 pr-3">Alasan</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {corrections.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-5 text-center text-slate-400">
                          Belum ada pengajuan koreksi absensi
                        </td>
                      </tr>
                    ) : (
                      corrections.map((c) => (
                        <tr key={c.id}>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            {formatDateID(c.workDate)}
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            {c.requestedCheckIn} - {c.requestedCheckOut}
                          </td>
                          <td className="py-2.5 pr-3 max-w-xs truncate">{c.reason}</td>
                          <td className="py-2.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                                c.status === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : c.status === 'REJECTED'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {c.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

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
                        <td colSpan={6} className="py-5 text-center text-slate-400">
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
                        <td colSpan={5} className="py-5 text-center text-slate-400">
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
              <div className="rounded-2xl border border-slate-200 bg-white p-6 md:p-8 shadow-sm space-y-6">
                <div className="flex items-start justify-between border-b border-slate-200 pb-4">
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
                    className="no-print flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak / PDF
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs">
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
                      Tunjangan Harian (Makan &amp; Transport × {selectedSlip.presentDaysCount}{' '}
                      hari)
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
                      <span className="text-slate-600">
                        Penyesuaian Lainnya
                        {selectedSlip.adjustmentNotes
                          ? ` (${selectedSlip.adjustmentNotes})`
                          : ''}
                      </span>
                      <span
                        className={
                          selectedSlip.otherAdjustment < 0
                            ? 'text-rose-600'
                            : 'font-medium text-emerald-700'
                        }
                      >
                        {formatIDR(selectedSlip.otherAdjustment)}
                      </span>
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

      {/* TAB: CUTI, IZIN & SAKIT */}
      {tab === 'leave' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4">
            {leaveQuota && (
              <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
                <p className="text-xs font-medium text-blue-700">
                  Sisa Kuota Cuti Tahunan ({new Date().getFullYear()})
                </p>
                <p className="mt-1 text-2xl font-bold text-blue-950">
                  {leaveQuota.remaining}{' '}
                  <span className="text-sm font-normal text-blue-700">
                    / {leaveQuota.total} hari
                  </span>
                </p>
                <p className="text-[11px] text-blue-600 mt-0.5">
                  Terpakai / diajukan: {leaveQuota.used} hari kerja
                </p>
              </div>
            )}

            <form
              onSubmit={handleSubmitLeave}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-base font-semibold text-slate-900">
                Ajukan Cuti / Izin / Sakit
              </h2>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Jenis Pengajuan
                </label>
                <select
                  value={leaveType}
                  onChange={(e) =>
                    setLeaveType(e.target.value as 'ANNUAL' | 'SICK' | 'PERMIT')
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                >
                  <option value="ANNUAL">Cuti Tahunan</option>
                  <option value="SICK">Sakit</option>
                  <option value="PERMIT">Izin Khusus</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Mulai Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={leaveStart}
                    onChange={(e) => setLeaveStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={leaveEnd}
                    onChange={(e) => setLeaveEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Alasan / Keterangan
                </label>
                <textarea
                  required
                  rows={2}
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Contoh: Cuti keluarga / Istirahat sakit demam"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Lampiran Surat Dokter / Bukti (Wajib jika sakit &gt; 1 hari)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  <Upload className="h-4 w-4 text-slate-500" />
                  {leaveAttachment ? 'Lampiran Terpilih (Klik Ganti)' : 'Pilih Foto Surat'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLeaveAttachmentFile}
                    className="hidden"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Kirim Pengajuan
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm h-fit">
            <h2 className="text-base font-semibold text-slate-900 mb-4">
              Riwayat Cuti, Izin &amp; Sakit Saya
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Jenis</th>
                    <th className="py-2 pr-3">Tanggal</th>
                    <th className="py-2 pr-3">Hari Kerja</th>
                    <th className="py-2 pr-3">Alasan</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaves.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        Belum ada pengajuan cuti / izin / sakit
                      </td>
                    </tr>
                  ) : (
                    leaves.map((lv) => (
                      <tr key={lv.id}>
                        <td className="py-2.5 pr-3 font-medium text-slate-800">
                          {lv.type === 'ANNUAL'
                            ? 'Cuti Tahunan'
                            : lv.type === 'SICK'
                              ? 'Sakit'
                              : 'Izin'}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap text-xs">
                          {formatDateID(lv.startDate)} – {formatDateID(lv.endDate)}
                        </td>
                        <td className="py-2.5 pr-3">{lv.days} hari</td>
                        <td className="py-2.5 pr-3 max-w-xs truncate">{lv.reason}</td>
                        <td className="py-2.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              lv.status === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-700'
                                : lv.status === 'REJECTED'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {lv.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: UBAH PASSWORD */}
      {tab === 'account' && (
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-1">
            Ubah Password Akun
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Gunakan password minimal 6 karakter yang kuat dan tidak dibagikan ke orang
            lain.
          </p>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Password Saat Ini
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Password Baru (min. 6 karakter)
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Ulangi Password Baru
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Simpan Password Baru
            </button>
          </form>
        </div>
      )}

      {/* TAB: JADWAL SHIFT */}
      {tab === 'shifts' && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Jadwal Shift Saya (14 Hari)
              </h2>
              <p className="text-xs text-slate-500">
                Menampilkan jadwal shift harian Anda termasuk perubahan shift dan hari libur (OFF).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMyShiftStart((d) => shiftJakartaDateString(d, -14))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                &larr; 14 Hari Sebelumnya
              </button>
              <button
                type="button"
                onClick={() => setMyShiftStart(getJakartaDateString(new Date()))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => setMyShiftStart((d) => shiftJakartaDateString(d, 14))}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                14 Hari Berikutnya &rarr;
              </button>
            </div>
          </div>

          {myShiftsLoading ? (
            <div className="py-8 text-center text-sm text-slate-400">
              Memuat jadwal shift...
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {myShiftDates.map((d) => {
                const override = myShiftAssignments.find((a) => a.shiftDate === d);
                const defaultSch =
                  myShiftSchedules.find((s) => s.id === myDefaultScheduleId) ??
                  myShiftSchedules.find((s) => s.isDefault) ??
                  myShiftSchedules[0] ??
                  null;
                const dow = String(
                  getJakartaDayOfWeek(new Date(`${d}T12:00:00+07:00`))
                );
                const isDefaultWorkDay = defaultSch
                  ? defaultSch.workDays
                      .split(',')
                      .map((x) => x.trim())
                      .includes(dow)
                  : false;

                const isToday = d === getJakartaDateString(new Date());
                const effectiveSch = override?.isOff
                  ? null
                  : override?.workSchedule ?? (isDefaultWorkDay ? defaultSch : null);

                return (
                  <div
                    key={d}
                    className={`rounded-xl border p-3.5 ${
                      isToday
                        ? 'border-blue-500 bg-blue-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        {formatDateID(`${d}T00:00:00.000Z`)}
                      </span>
                      {isToday && (
                        <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          HARI INI
                        </span>
                      )}
                    </div>

                    <div className="mt-2">
                      {override?.isOff ? (
                        <span className="inline-block rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                          OFF / Libur
                        </span>
                      ) : effectiveSch ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: effectiveSch.color || '#2563eb' }}
                            />
                            <span className="text-sm font-semibold text-slate-900">
                              {effectiveSch.name}
                            </span>
                            {effectiveSch.isOvernight && (
                              <Moon className="h-3.5 w-3.5 text-indigo-600" />
                            )}
                          </div>
                          <p className="text-xs text-slate-600">
                            Jam Kerja: <strong>{effectiveSch.startTime}</strong> –{' '}
                            <strong>{effectiveSch.endTime}</strong> WIB
                          </p>
                          {override && (
                            <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              Jadwal Khusus
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                          Libur Mingguan
                        </span>
                      )}
                      {override?.notes && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          Catatan: {override.notes}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
