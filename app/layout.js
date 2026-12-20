import "./globals.css";

export const metadata = {
  metadataBase: new URL("https://to-istra.ru"),
  title: "Техосмотр в Истре — запись онлайн | Пункт технического осмотра",
  description:
    "Пройдите техосмотр автомобиля в Истре. Онлайн-запись, цены по категориям транспорта, контакты и информация о госпошлине.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: "https://to-istra.ru/",
    siteName: "Пункт технического осмотра — Истра",
    title: "Техосмотр в Истре — запись онлайн",
    description:
      "Онлайн-запись на технический осмотр транспорта в Истре. Цены, категории и контакты.",
  },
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
