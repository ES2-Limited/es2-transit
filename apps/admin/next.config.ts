import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@es2/ui', '@es2/contracts', '@es2/utils'],
};

export default nextConfig;
