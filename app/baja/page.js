import Baja from "./Baja";
export const metadata = { title: "Dejar de recibir promociones", robots: { index: false } };
export default async function Page({ searchParams }) {
  const { t } = await searchParams;
  return <Baja token={typeof t === "string" ? t : ""} />;
}
