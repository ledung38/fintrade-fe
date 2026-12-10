import LayoutComponents from "@/components/layouts/LayoutComponents";
import { buildMetadata } from "@/lib/seo/metadata";
import { WalletDashboard } from "@/modules/wallet/WalletDashboard";

export const metadata = buildMetadata({
  title: "Wallet & Ledger",
  description:
    "FinTrade Multi-Asset Wallet, Sandbox Faucet & Double-Entry Ledger Self-Audit",
  path: "/wallet",
});

export default function WalletPage() {
  return (
    <LayoutComponents>
      <WalletDashboard />
    </LayoutComponents>
  );
}
