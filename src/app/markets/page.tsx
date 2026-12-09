import LayoutComponents from "@/components/layouts/LayoutComponents";
import { buildMetadata } from "@/lib/seo/metadata";
import { MarketsExplorer } from "@/modules/markets/MarketsExplorer";

export const metadata = buildMetadata({
  title: "Markets & Universes",
  description:
    "FinTrade Live Spot USDT Markets & Daily 20d ADV Universes (TOP10..TOP100)",
  path: "/markets",
});

export default function MarketsPage() {
  return (
    <LayoutComponents>
      <MarketsExplorer />
    </LayoutComponents>
  );
}
