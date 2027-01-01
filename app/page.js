import { getStore } from "@/lib/data";
import Store from "@/components/Store";

export const revalidate = 30;

export default async function Home() {
  const { settings, products } = await getStore();
  return <Store settings={settings} products={products} site={process.env.NEXT_PUBLIC_SITE_URL || ""} />;
}
