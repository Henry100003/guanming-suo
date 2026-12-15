/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverComponentsExternalPackages: ["lunar-javascript"] },
  // 首頁改為青山網站（public/qingshan）；原本的排盤首頁移到 /classic
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/qingshan/index.html" }] };
  },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ] }];
  },
};
export default nextConfig;
