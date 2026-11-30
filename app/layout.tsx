import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "./style.css";
import "./workspace.css";
export const metadata: Metadata = {
  title: "NeurCreo App Studio — рабочее пространство",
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
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{document.documentElement.dataset.theme=localStorage.getItem("studio-theme")==="dark"?"dark":"light"}catch{}',
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
