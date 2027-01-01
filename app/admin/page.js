import Admin from "./Admin";
export const metadata = { title: "Panel · Ke Gatos", robots: { index: false } };
export default function Page() {
  return <Admin site={process.env.NEXT_PUBLIC_SITE_URL || ""} />;
}
