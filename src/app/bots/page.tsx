import LayoutComponents from "@/components/layouts/LayoutComponents";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Trading Bots",
  description: "FinTrade Grid, Alpha Signal & Portfolio Rebalance Bots",
  path: "/bots",
});

export default function BotsPage() {
  return (
    <LayoutComponents>
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <h1 className="text-2xl font-bold text-foreground">
          Algorithmic & Portfolio Bots
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Quản lý Bot, vị thế cô lập bot_position và Pipeline Health sẽ được
          triển khai ở Bước FE-3.
        </p>
      </div>
    </LayoutComponents>
  );
}
