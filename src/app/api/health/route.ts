import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkObjectStorageHealth } from '@/lib/storage';

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const storageStatus = await checkObjectStorageHealth();
    return NextResponse.json({
      ok: true,
      status: 'healthy',
      database: 'connected',
      objectStorage: storageStatus,
    });
  } catch (err) {
    console.error('Healthcheck failed:', err);
    return NextResponse.json(
      { ok: false, status: 'unhealthy', database: 'disconnected' },
      { status: 503 }
    );
  }
}
