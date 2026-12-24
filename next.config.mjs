/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**"
      }
    ],
    formats: ["image/avif", "image/webp"]
  },
  // Injury Rescue, the paid plan and the training plans were retired in
  // November 2026. Their indexed URLs land on the closest live page.
  async redirects() {
    return [
      { source: "/rescue", destination: "/", permanent: true },
      { source: "/rescue/:path*", destination: "/rundown", permanent: true },
      { source: "/premium", destination: "/", permanent: true },
      { source: "/tools/training-plans", destination: "/rundown", permanent: true },
      // Lists left with fewer than three shoes after the December 2026 spec corrections.
      { source: "/shoes/best/mild-stability-speed-work-shoes", destination: "/shoes/best/mild-stability-running-shoes", permanent: true },
      { source: "/shoes/best/stability-race-day-shoes", destination: "/shoes/best/stability-running-shoes", permanent: true },
      { source: "/shoes/best/mizuno-stability-running-shoes", destination: "/shoes/best/mizuno-running-shoes", permanent: true },
      { source: "/shoes/best/mild-stability-long-run-shoes-under-150", destination: "/shoes/best/mild-stability-long-run-shoes", permanent: true }
    ];
  }
};

export default nextConfig;
