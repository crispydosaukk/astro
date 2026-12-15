import path from 'path';
import { fileURLToPath } from 'url';
import { imageHosts } from './image-hosts.config.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  serverExternalPackages: ['firebase-admin', 'nodemailer', 'razorpay', 'stripe', 'openai'],
  outputFileTracingRoot: __dirname,
  productionBrowserSourceMaps: false, // Disabled to save memory
  experimental: {
    // Reduce memory usage during build on memory-constrained build servers
    workerThreads: false,
    cpus: 1,
    memoryBasedWorkersCount: true,
    webpackMemoryOptimizations: true,
    preloadEntriesOnStart: false,
    serverSourceMaps: false,
    enablePrerenderSourceMaps: false,
    staticGenerationMaxConcurrency: 1,
    optimizePackageImports: [
      'lucide-react',
      '@heroicons/react',
      'date-fns',
      'recharts',
      'framer-motion',
    ],
  },
  webpack: (config, { dev }) => {
    if (!dev) {
      // Fresh builds wipe .next anyway; disabling persistent/in-memory pack cache cuts peak RSS memory
      config.cache = false;
      config.parallelism = 1;
    }
    return config;
  },


  typescript: {
    ignoreBuildErrors: true,
  },

  eslint: {
    ignoreDuringBuilds: true,
  },

  images: {
    remotePatterns: imageHosts,
    minimumCacheTTL: 60,
    qualities: [75, 85, 100],
  },
  async rewrites() {
    return [
      { source: '/api/app-dynamic/kundli-calculate', destination: '/api/app-dynamic/kundli/calculate' },
      { source: '/api/app-dynamic/match-kundli', destination: '/api/app-dynamic/kundli/match' },
    ];
  },
  async redirects() {
    return [
      { source: '/astrologer/login', destination: '/astrologer-login', permanent: false },
      { source: '/astrologer/register', destination: '/apply', permanent: false },
      { source: '/astrologer/apply', destination: '/apply', permanent: false },
      { source: '/services/free-horoscope', destination: '/services/free-janam-kundli', permanent: false },
      { source: '/remedies/free-horoscope', destination: '/services/free-janam-kundli', permanent: false },
      { source: '/remedies/free-janam-kundli', destination: '/services/free-janam-kundli', permanent: false },
      { source: '/remedies/free-kundli-matching', destination: '/services/free-kundli-matching', permanent: false },
      { source: '/remedies/free-daily-horoscope', destination: '/services/free-daily-horoscope', permanent: false },
      { source: '/remedies/free-panchang', destination: '/services/free-panchang', permanent: false },
      { source: '/remedies/free-fasting-planner', destination: '/services/free-fasting-planner', permanent: false },
      { source: '/remedies/free-meditation-guide', destination: '/services/free-meditation-guide', permanent: false },
      { source: '/services/gemstone', destination: '/remedies/gemstone', permanent: false },
      { source: '/services/mantra', destination: '/remedies/mantra', permanent: false },
      { source: '/services/yantra', destination: '/remedies/yantra', permanent: false },
      { source: '/services/homa', destination: '/remedies/homa', permanent: false },
      { source: '/services/ishta-devata', destination: '/remedies/ishta-devata', permanent: false },
      { source: '/services/muhurtham', destination: '/remedies/muhurtham', permanent: false },
      { source: '/services/vastu', destination: '/remedies/vastu', permanent: false },
      { source: '/services/charity', destination: '/remedies/charity', permanent: false },
      { source: '/services/rudraksha', destination: '/remedies/rudraksha', permanent: false },
      { source: '/services/fasting', destination: '/remedies/fasting', permanent: false },
    ];
  },
};
export default nextConfig;