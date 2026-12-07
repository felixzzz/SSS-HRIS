import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AuthError } from './auth';

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function jsonError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    { ok: false, error: message, ...(details ? { details } : {}) },
    { status }
  );
}

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return jsonError(err.message, err.status);
  }
  if (err instanceof ZodError) {
    return jsonError('Validasi input gagal', 422, err.flatten().fieldErrors);
  }
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code: string }).code;
    if (code === 'P2002') {
      return jsonError('Data duplikat terdeteksi (unique constraint)', 409);
    }
    if (code === 'P2025') {
      return jsonError('Data terkait tidak ditemukan', 404);
    }
    if (code === 'P2003') {
      return jsonError('Referensi data tidak valid', 400);
    }
  }
  console.error('Unhandled API error:', err);
  return jsonError('Terjadi kesalahan internal server', 500);
}
