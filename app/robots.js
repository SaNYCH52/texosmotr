export default function robots() {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/admin"],
      },
    ],
    sitemap: "https://to-istra.ru/sitemap.xml",
    host: "https://to-istra.ru",
  };
}
