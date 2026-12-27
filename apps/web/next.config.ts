import type { NextConfig } from 'next';
import { loadPublicEnv } from '@es2/config/next/public-env';

loadPublicEnv();

const nextConfig: NextConfig = {
  transpilePackages: ['@es2/ui', '@es2/contracts', '@es2/utils'],
};

export default nextConfig;
