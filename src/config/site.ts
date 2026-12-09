import { env } from "@/config/env";
import { Routes } from "@/lib/enum/routes";

export interface NavItem {
  key: string;
  label: string;
  children?: {
    key: string;
    label: string;
  }[];
}

export const siteConfig = {
  name: "FinTrade",
  shortName: "FinTrade",
  titleTemplate: "%s | FinTrade",
  description:
    "High-Throughput Algorithmic Trading & Paper-Trading Terminal powered by Binance Live Market Data, Double-Entry Ledger, and Multi-Alpha Bots.",
  url: env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, ""),
  locale: "vi_VN",
  lang: "vi",
  ogImage: "/og-image.png",
  keywords: [
    "FinTrade",
    "Algorithmic Trading",
    "Paper Trading",
    "Crypto Exchange",
    "Quant",
  ] as string[],
  creator: "FinTrade",
  contact: {
    email: "ops@fintrade.local",
    phone: "",
    address: "Ho Chi Minh City, Vietnam",
  },
  socials: {
    facebook: "",
    instagram: "",
    linkedin: "",
  },
  navItems: [
    {
      key: Routes.TRADE,
      label: "Trade",
    },
    {
      key: Routes.MARKETS,
      label: "Markets",
    },
    {
      key: Routes.BOTS,
      label: "Bots",
    },
    {
      key: Routes.WALLET,
      label: "Wallet",
    },
  ] as NavItem[],
} as const;

export type SiteConfig = typeof siteConfig;
