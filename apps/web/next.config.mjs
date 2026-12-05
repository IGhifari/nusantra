import { execSync } from 'node:child_process';

function sanitizeBuildId(raw) {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 64);
}

function resolveBuildId() {
  const override = sanitizeBuildId(process.env.NEXT_PUBLIC_BUILD_ID);
  if (override) {
    return override;
  }

  const stamp = new Date()
    .toISOString()
    .replace(/[-:T.Z]/g, '')
    .slice(0, 14);

  try {
    const sha = sanitizeBuildId(
      execSync('git rev-parse --short HEAD', {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      })
    );
    if (sha) {
      return `${sha}-${stamp}`;
    }
  } catch {
    // Fallback to timestamp-only ID when .git metadata is unavailable
  }

  return `build-${stamp}`;
}

const BUILD_ID = resolveBuildId();

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  generateBuildId: async () => BUILD_ID,
  env: {
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/javascript; charset=utf-8',
          },
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
          {
            key: 'Service-Worker-Allowed',
            value: '/',
          },
        ],
      },
      {
        source: '/manifest.json',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
