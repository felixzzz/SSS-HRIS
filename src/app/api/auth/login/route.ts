import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from '@/lib/auth';
import { handleApiError, jsonError } from '@/lib/api';
import {
  clearFailedLogins,
  isLoginBlocked,
  recordFailedLogin,
} from '@/lib/rate-limit';

const loginSchema = z.object({
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(1, 'Password wajib diisi'),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password } = loginSchema.parse(body);
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';

    if (await isLoginBlocked(email, ip)) {
      return jsonError(
        'Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.',
        429
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { employee: true },
    });

    const valid =
      user && user.isActive
        ? await verifyPassword(password, user.passwordHash)
        : false;

    if (!user || !valid) {
      await recordFailedLogin(email, ip);
      return jsonError('Email atau password salah', 401);
    }

    await clearFailedLogins(email, ip);

    const sessionPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      employeeId: user.employee?.id ?? null,
      fullName: user.employee?.fullName ?? user.email,
    };

    const token = await signSessionToken(sessionPayload);

    const response = NextResponse.json({
      ok: true,
      data: { user: sessionPayload },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
