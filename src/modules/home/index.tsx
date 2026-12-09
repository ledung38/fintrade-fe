"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bot,
  CandlestickChart,
  Globe,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Routes } from "@/lib/enum/routes";
import { marketApi, realtimeApi } from "@/services/fintrade";
import type {
  PipelineStatusResponse,
  RealtimeGatewayStatus,
} from "@/types/trading";

const QUICK_MODULES = [
  {
    href: Routes.TRADE,
    title: "Spot Trading Terminal",
    description:
      "Biểu đồ nến TradingView 60fps, L2 Orderbook Depth, đặt lệnh LIMIT/MARKET với Idempotency-Key.",
    icon: CandlestickChart,
    badge: "Bước FE-2",
  },
  {
    href: Routes.MARKETS,
    title: "Markets & Universes",
    description:
      "Toàn cảnh giá live Spot USDT (!miniTicker@arr) và các rổ thanh khoản TOP10..TOP100 đồng bộ BQSim.",
    icon: Globe,
    badge: "Bước FE-2",
  },
  {
    href: Routes.BOTS,
    title: "Algorithmic & Combo Bots",
    description:
      "Quản lý Grid, Alpha Signal & Portfolio Rebalance Bot, theo dõi bot_position và độ trễ pipeline.",
    icon: Bot,
    badge: "Bước FE-3",
  },
  {
    href: Routes.WALLET,
    title: "Wallet, Faucet & Ledger Audit",
    description:
      "Ví đa tài sản, nạp thử nghiệm Sandbox Faucet, tự kiểm toán Sổ Cái Kép (CREDIT - DEBIT = 0 lệch).",
    icon: Wallet,
    badge: "Bước FE-4",
  },
];

export default function Home() {
  const [pipeline, setPipeline] = useState<PipelineStatusResponse | null>(null);
  const [realtime, setRealtime] = useState<RealtimeGatewayStatus | null>(null);
  const [backendReachable, setBackendReachable] = useState<boolean | null>(
    null,
  );

  useEffect(() => {
    let mounted = true;
    Promise.allSettled([
      marketApi.getPipelineStatus(),
      realtimeApi.getStatus(),
    ]).then(([pipeRes, rtRes]) => {
      if (!mounted) return;
      if (pipeRes.status === "fulfilled") {
        setPipeline(pipeRes.value);
        setBackendReachable(true);
      } else {
        setBackendReachable(false);
      }
      if (rtRes.status === "fulfilled") {
        setRealtime(rtRes.value);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="space-y-8 py-4">
      <section className="rounded-2xl border border-border bg-card p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
              <Activity className="h-3.5 w-3.5" />
              <span>FinTrade Engine • Multi-Asset Paper Trading & Quant</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
              Algorithmic Trading & Paper-Trading Terminal
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Kết nối trực tiếp tới FinTrade Backend (NestJS + PostgreSQL
              Double-Entry Ledger + Kafka + RabbitMQ + Centrifugo v5) và Python{" "}
              <code className="font-mono text-foreground">quant-worker</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href={Routes.TRADE}>
              <Button color="primary" size="lg">
                <span>Mở Sàn Giao Dịch</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href={Routes.LOGIN}>
              <Button variant="outline" color="default" size="lg">
                <span>Đăng nhập Sandbox</span>
              </Button>
            </Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-border pt-6 sm:grid-cols-3">
          <div className="rounded-xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">FinTrade API</p>
            <p className="mt-1 font-mono text-sm font-semibold text-foreground">
              {backendReachable === null
                ? "Checking..."
                : backendReachable
                  ? "ONLINE (localhost:8000)"
                  : "OFFLINE (chạy fintrade-be để kết nối)"}
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">
              Binance WS & Universe
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-foreground">
              {pipeline
                ? `${pipeline.binanceIngestion.status} • ${pipeline.universe?.supportedSymbolsCount ?? 3} symbols`
                : "Chưa có dữ liệu"}
            </p>
          </div>

          <div className="rounded-xl border border-border/70 bg-background/60 p-4">
            <p className="text-xs text-muted-foreground">
              Centrifugo Gateway
            </p>
            <p className="mt-1 font-mono text-sm font-semibold text-foreground">
              {realtime
                ? `${realtime.connected ? "CONNECTED" : "DISCONNECTED"} • ${realtime.totalPublished} events`
                : "Chưa có dữ liệu"}
            </p>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {QUICK_MODULES.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group rounded-2xl border border-border bg-card p-6 transition-all hover:border-primary/50 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {item.badge}
                </span>
              </div>
              <h2 className="mt-4 flex items-center gap-2 text-lg font-semibold text-foreground group-hover:text-primary">
                <span>{item.title}</span>
                <ArrowRight className="h-4 w-4 opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            </Link>
          );
        })}
      </section>

      <section className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
        <span>
          Mọi tính toán giá trị lệnh và số dư trên Frontend đều dùng{" "}
          <code className="font-mono text-foreground">BigNumber.js</code> và tự
          động gắn{" "}
          <code className="font-mono text-foreground">Idempotency-Key</code>{" "}
          chống click đúp.
        </span>
      </section>
    </div>
  );
}
