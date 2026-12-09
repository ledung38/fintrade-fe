import LayoutComponents from "@/components/layouts/LayoutComponents";
import { buildMetadata } from "@/lib/seo/metadata";

export const metadata = buildMetadata({
  title: "Wallet & Ledger",
  description: "FinTrade Multi-Asset Wallet, Sandbox Faucet & Double-Entry Audit",
  path: "/wallet",
});

export default function WalletPage() {
  return (
    <LayoutComponents>
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <h1 className="text-2xl font-bold text-foreground">
          Wallet, Sandbox Faucet & Ledger Audit
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Ví đa tài sản, Faucet, Self-Audit Sổ Cái Kép và lịch sử Ledger sẽ được
          triển khai ở Bước FE-4.
        </p>
      </div>
    </LayoutComponents>
  );
}
