/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    // الصور المرفوعة مبتتغيرش، فالنسخة المصغّرة تفضل محفوظة شهر
    minimumCacheTTL: 2678400,
    remotePatterns: [
      { protocol: "https", hostname: "vz-*.b-cdn.net" },
      { protocol: "https", hostname: "*.bunnycdn.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      // Vercel Blob — تخزين الصور المرفوعة
      { protocol: "https", hostname: "*.public.blob.vercel-storage.com" },
    ],
  },
  experimental: {
    optimizePackageImports: ["@tabler/icons-react", "framer-motion"],
  },

  // VIP مقفول مؤقتاً (الكود والبيانات زي ما هي)
  async redirects() {
    // الـ VIP والكورس المدفوع متوقفين
    return [
      { source: "/masareef", destination: "/masareef/index.html", permanent: false },
      ...["/vip", "/dashboard/vip", "/dashboard/vip/:path*"].map((source) => ({ source, destination: "/", permanent: false })),
      ...["/workshop", "/courses/workshop-ameen-2026", "/courses/workshop-ameen-2026/:path*", "/refund"].map((source) => ({
        source,
        destination: "/free",
        permanent: true,
      })),
    ];
  },

  // ============ Security Headers ============
  async headers() {
    return [
      {
        // خط الموقع جوه الإيميل (برنامج Mail على آيفون وماك)
        source: "/fonts/:file*",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      },
      {
        source: "/(.*)",
        headers: [
          // منع الصفحة تتحط في iframe (حماية من Clickjacking)
          { key: "X-Frame-Options", value: "DENY" },
          // منع المتصفح يخمّن نوع الملف
          { key: "X-Content-Type-Options", value: "nosniff" },
          // حماية من XSS (متصفحات قديمة)
          { key: "X-XSS-Protection", value: "1; mode=block" },
          // منع تسريب الـ referrer لمواقع خارجية
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // إجبار HTTPS دايماً (سنتين)
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          // منع المتصفح يستخدم الكاميرا أو الموقع بدون إذن
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
          // Content Security Policy — يسمح بس بالمصادر الموثوقة
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com https://*.b-cdn.net https://*.bunnycdn.com https://lh3.googleusercontent.com https://*.public.blob.vercel-storage.com",
              "frame-src 'self' https://iframe.mediadelivery.net https://www.youtube-nocookie.com",
              "connect-src 'self' https://vercel.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://video.bunnycdn.com https://*.b-cdn.net",
              "media-src 'self' https://*.b-cdn.net",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
      // تطبيق «مصاريفي» في public/masareef: ملفاته هو بس، وبيكلم Google Apps Script. لازم يفضل بعد القاعدة العامة عشان يغلبها
      {
        source: "/masareef/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; connect-src 'self' https://script.google.com https://script.googleusercontent.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
