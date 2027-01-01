import "./globals.css";
import { getStore } from "@/lib/data";
import { siteUrl } from "@/lib/config";

export const revalidate = 30;

export async function generateMetadata() {
  const { settings } = await getStore();
  const base = siteUrl();
  return {
    title: `${settings.name} · Tienda para gatos`,
    description: settings.heroText,
    metadataBase: base ? new URL(base) : undefined,
    openGraph: { title: settings.name, description: settings.heroText, type: "website", locale: "es_CL" },
  };
}

export default async function RootLayout({ children }) {
  const { settings } = await getStore();
  const ok = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
  const vars = `:root{${ok(settings.primary) ? `--p:${settings.primary};` : ""}${ok(settings.accent) ? `--a:${settings.accent};` : ""}}`;
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;700&display=swap" rel="stylesheet" />
        <style>{vars}</style>
      </head>
      <body>{children}</body>
    </html>
  );
}
