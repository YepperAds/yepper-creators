import path from 'path';

const nextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: '/creator/:slug((?!onboarding$)[^/]+)',
          destination: '/:slug',
        },
      ],
    };
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      { protocol: 'https' as const, hostname: 'images.unsplash.com' },
    ],
  },
  experimental: {
    cpus: 1,
  },
  turbopack: {},
  webpack: (config: { resolve: { alias: Record<string, string> } }) => {
    config.resolve.alias['@'] = path.resolve(process.cwd());
    return config;
  },
};

export default nextConfig;
