import "./globals.css";

export const metadata = {
  title: "Пункт технического осмотра — Истра",
  description: "Онлайн-запись на техосмотр в Истре по категориям транспорта: M1, M2, M3, N1, N2, N3, O3/O4, L.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ru">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
