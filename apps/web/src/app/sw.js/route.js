import { buildServiceWorkerScript } from '../../lib/swScript';

export const dynamic = 'force-static';

export function GET() {
  const buildId = process.env.NEXT_PUBLIC_BUILD_ID || 'dev';
  const body = buildServiceWorkerScript(buildId);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Service-Worker-Allowed': '/',
    },
  });
}
