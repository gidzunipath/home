/** @type {import('next').NextConfig} */

function getSupabaseImageRemotePatterns() {
  const patterns = [
    {
      protocol: "https",
      hostname: "cpzkzyokznbrayxnyfin.supabase.co",
      pathname: "/storage/v1/object/public/**",
    },
  ];

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (supabaseUrl) {
    try {
      const { hostname } = new URL(supabaseUrl);
      if (hostname && !patterns.some((p) => p.hostname === hostname)) {
        patterns.push({
          protocol: "https",
          hostname,
          pathname: "/storage/v1/object/public/**",
        });
      }
    } catch {
      // ignore invalid NEXT_PUBLIC_SUPABASE_URL
    }
  }

  // Cloudflare R2 public domain (r2.dev or a custom domain).
  const r2Url = process.env.R2_PUBLIC_URL;
  if (r2Url) {
    try {
      const { protocol, hostname } = new URL(r2Url);
      patterns.push({
        protocol: protocol.replace(":", ""),
        hostname,
        pathname: "/**",
      });
    } catch {
      // ignore invalid R2_PUBLIC_URL
    }
  }

  return patterns;
}

const nextConfig = {
  allowedDevOrigins: ["192.168.8.149"],
  async redirects() {
    return [
      {
        source: "/client/:path*",
        destination: "/student/:path*",
        permanent: true,
      },
    ];
  },
  images: {
    remotePatterns: getSupabaseImageRemotePatterns(),
  },
};

export default nextConfig;
