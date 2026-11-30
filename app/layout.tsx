import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "./style.css";
import "./workspace.css";
export const metadata: Metadata = {
  title: "App Studio — рабочее пространство",
  description:
    "Подготовка визуальных материалов и локализованных страниц Google Play",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
