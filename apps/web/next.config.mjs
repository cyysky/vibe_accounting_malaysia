/** @type {import('next').NextConfig} */
const apiOrigin = process.env.API_ORIGIN ?? 'http://127.0.0.1:3004';
const basePath = process.env.NEXT_BASE_PATH ?? '/vibe';

const nextConfig = {
  reactStrictMode: true,
  basePath,
  transpilePackages: ['@account/shared'],
  async rewrites() {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080/api';
    return [
      {
        source: '/api/proxy/:path*',
        destination: apiUrl + '/:path*',
      },
      // Same-origin API under the base path: /vibe/api/* -> NestJS /api/*
      {
        source: '/api/:path*',
        destination: apiOrigin + '/api/:path*',
      },
      // Liveness probe lives outside the API prefix: /vibe/health -> NestJS /health
      { source: '/health', destination: apiOrigin + '/health' },
    ];
  },
};
export default nextConfig;
