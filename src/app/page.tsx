import LayoutComponents from "@/components/layouts/LayoutComponents";
import { siteConfig } from "@/config/site";
import { buildMetadata } from "@/lib/seo/metadata";
import Home from "@/modules/home";

export const metadata = buildMetadata({
  description: siteConfig.description,
  path: "/",
});

export default function HomePage() {
  return (
    <LayoutComponents>
      <Home />
    </LayoutComponents>
  );
}
