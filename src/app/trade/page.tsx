import { Suspense } from "react";
import LayoutComponents from "@/components/layouts/LayoutComponents";
import { buildMetadata } from "@/lib/seo/metadata";
import { TradeTerminal } from "@/modules/trade/TradeTerminal";

export const metadata = buildMetadata({
  title: "Spot Trade",
  description:
    "FinTrade Spot Trading Terminal — TradingView Lightweight Charts, L2 Orderbook & Paper-Trading Execution",
  path: "/trade",
});

export default function TradePage() {
  return (
    <LayoutComponents fullWidth hideFooter>
      <Suspense
        fallback={
          <div className="flex h-[calc(100vh-3.5rem)] items-center justify-center text-sm text-muted-foreground">
            Đang khởi tạo Spot Trading Terminal...
          </div>
        }
      >
        <TradeTerminal />
      </Suspense>
    </LayoutComponents>
  );
}
