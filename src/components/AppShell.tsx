'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { UserRole } from '@prisma/client';
import {
  BarChart3,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  Clock,
  Download,
  LogOut,
  MapPin,
  ShieldAlert,
  Users,
  Wallet,
  UserCheck,
} from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';

interface AppShellProps {
  user: {
    fullName: string;
    email: string;
    role: UserRole;
  };
  children: React.ReactNode;
}

function subscribeNoop() {
  return () => {};
}

function getStandaloneSnapshot(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const isStandalone = useSyncExternalStore(
    subscribeNoop,
    getStandaloneSnapshot,
    () => true
  );

  function openInstallPrompt() {
    window.dispatchEvent(new Event('sss-open-install-prompt'));
  }

  const isAdmin = user.role === 'ADMIN';
  const isManagerOrAdmin = user.role === 'ADMIN' || user.role === 'MANAGER';

  const navItems = [
    ...(isManagerOrAdmin
      ? [
          { href: '/dashboard', label: 'Analitik', icon: BarChart3 },
          { href: '/dashboard/attendance', label: 'Absensi Tim', icon: CalendarClock },
          { href: '/dashboard/reports', label: 'Laporan', icon: CalendarDays },
          { href: '/dashboard/shifts', label: 'Jadwal Shift', icon: CalendarRange },
          { href: '/dashboard/leave', label: 'Cuti & Izin', icon: CalendarOff },
          { href: '/dashboard/overtime', label: 'Lembur', icon: Clock },
          { href: '/dashboard/employees', label: 'Karyawan', icon: Users },
        ]
      : []),
    ...(isAdmin
      ? [
          { href: '/dashboard/payroll', label: 'Payroll', icon: Wallet },
          { href: '/dashboard/settings', label: 'Pengaturan', icon: MapPin },
          { href: '/dashboard/audit-logs', label: 'Audit Log', icon: ShieldAlert },
        ]
      : []),
    { href: '/ess', label: 'ESS / Absen Saya', icon: UserCheck },
  ];

  async function handleLogout() {
    setLoggingOut(true);
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:border-r md:border-slate-200 md:bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Building2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">PT SSS</p>
            <p className="text-[11px] text-slate-500">HRIS &amp; Absensi</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/dashboard' || item.href === '/ess'
                ? pathname === item.href
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="mb-3">
            <p className="truncate text-sm font-semibold text-slate-900">
              {user.fullName}
            </p>
            <p className="truncate text-xs text-slate-500">
              {user.role} • {user.email}
            </p>
          </div>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 backdrop-blur px-4 py-3 md:hidden">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">PT SSS HRIS</p>
            <p className="text-[11px] text-slate-500 truncate">{user.fullName}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!isStandalone && (
            <button
              type="button"
              onClick={openInstallPrompt}
              className="flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
              title="Install ke HP"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Install</span>
            </button>
          )}
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
            title="Keluar"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Mobile Nav Bar */}
      <nav className="no-print flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 md:hidden">
        {navItems.map((item) => {
          const active =
            item.href === '/dashboard' || item.href === '/ess'
              ? pathname === item.href
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Main Content */}
      <main className="flex-1 p-4 pb-24 md:p-8 md:pb-8 max-w-7xl w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
