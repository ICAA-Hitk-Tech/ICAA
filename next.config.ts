import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      // Only our own Cloudinary accounts
      ...["dbazcvqyt", "dvapbwk7l"].map((account) => ({
        protocol: "https" as const,
        hostname: "res.cloudinary.com",
        pathname: `/${account}/**`,
      })),
    ],
  },
  // Schedule PDFs download straight away, also from a shared link or QR code
  async headers() {
    return [
      {
        source: "/2027/schedule/:file*.pdf",
        headers: [{ key: "Content-Disposition", value: "attachment" }],
      },
    ];
  },
};

export default nextConfig;
