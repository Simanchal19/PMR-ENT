import CorporateHomepage from "@/components/storefront/CorporateHomepage";
import { getHomepageConfigServer } from "@/lib/homepageStore.server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const config = await getHomepageConfigServer();
  return <CorporateHomepage config={config} />;
}
