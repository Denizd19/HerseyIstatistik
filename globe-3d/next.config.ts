import path from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // react-globe.gl (react-kapsule) destroys WebGL state on StrictMode double-mount in dev
  reactStrictMode: false,
  allowedDevOrigins: ['192.168.1.108', 'localhost', '127.0.0.1'],
  outputFileTracingRoot: path.join(__dirname),
  transpilePackages: ['react-globe.gl', 'three'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
