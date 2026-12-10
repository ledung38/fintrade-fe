import LayoutComponents from "@/components/layouts/LayoutComponents";
import { buildMetadata } from "@/lib/seo/metadata";
import { BotsDashboard } from "@/modules/bots/BotsDashboard";

export const metadata = buildMetadata({
  title: "Trading Bots",
  description:
    "FinTrade Portfolio Rebalance, Grid Trading & Alpha Signal Bots with Isolated Positions and Pipeline Health",
  path: "/bots",
});

export default function BotsPage() {
  return (
    <LayoutComponents>
      <BotsDashboard />
    </LayoutComponents>
  );
}
