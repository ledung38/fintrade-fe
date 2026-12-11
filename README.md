# FinTrade Terminal Frontend (`fintrade-fe`)

Giao diện giao dịch thuật toán & quản trị danh mục theo phong cách **Institutional Trading Terminal** (Obsidian Slate Dark `#0B0E14` / Light theme, OKLCH palette, số liệu tài chính `BigNumber.js` + `tabular-nums`), kết nối thời gian thực với [`fintrade-be`](../fintrade-be) và Centrifugo v5.

---

## 1. Tính năng chính theo màn hình

- **`/trade` — Spot Trading Terminal**:
  - Biểu đồ nến TradingView **Lightweight Charts v5** (`1s`, `1m`, `5m`, `15m`, `1h`, `4h`, `1d`) hỗ trợ **Hybrid Optimistic Tick + Authoritative Kline Sync**, tải nến On-Demand cho ~400 altcoin, và **Infinite Historical Scroll** (kéo trái tải thêm lịch sử không nhảy khung nhìn).
  - **Dual-Mode OrderBook**: chuyển đổi `Binance + Int` (hợp nhất thanh khoản Binance L2 và lệnh nội bộ) và `Internal` (chỉ sổ lệnh hệ thống).
  - **Timezone Sync**: chuyển đổi mượt `UTC+7 (Asia/Ho_Chi_Minh)` $\leftrightarrow$ `UTC` đồng bộ cả trục thời gian Chart, Crosshair và mọi bảng lệnh/khớp lệnh (backend luôn chuẩn hóa UTC).
  - Đặt lệnh `LIMIT` / `MARKET` với `Idempotency-Key` tự sinh, hỗ trợ chọn chế độ `PAPER`, `BINANCE_TESTNET` hoặc `BINANCE_LIVE`.
- **`/markets` — Dynamic Market Screener & Universe Explorer**:
  - Theo dõi ~400 cặp Spot USDT theo các rổ thanh khoản `TOP10`, `TOP20`, `TOP30`, `TOP50`, `TOP100`, `ALL` đồng bộ từ `UniverseService`.
- **`/bots` — Algorithmic & Multi-Alpha Portfolio Bots**:
  - Tạo, khởi chạy, tạm dừng và xóa 3 loại Bot (`PORTFOLIO_REBALANCE`, `GRID_TRADING`, `ALPHA_SIGNAL`) cho cả chế độ `PAPER` và `BINANCE_TESTNET` / `BINANCE_LIVE`.
  - **Bot Detail Drawer (3 Tabs)**:
    1. **Profit Chart & Metrics**: Biểu đồ `BaselineSeries` (xanh/đỏ quanh mốc `0`) cho `PnL (USDT)` / `ROI (%)`, overlay đường **BTCUSDT Benchmark**, 4 chỉ số Quant (`Net PnL`, `ROI %`, `Max Drawdown`, `Peak Equity`) và **Client-Side 1s Mark-to-Market Streaming** (cập nhật $O(1)$ không re-mount chart).
    2. **Positions (`bot_position`)**: Sổ vị thế cô lập từng Bot kèm Mark Price & Unrealized PnL realtime.
    3. **Trades & Self-Audit**: Lịch sử khớp lệnh truy vết theo `bot_id` + nút 1-click **Run Bot Self-Audit** đối soát với bảng `trade` gốc.
  - **Performance Compare**: So sánh đường cong ROI% tối đa 6 Bot cùng lúc.
  - **Live Bot Execution Feed**: Lắng nghe Centrifugo `personal:<userId>` (`BOT_STATUS`, `BOT_POSITION_UPDATE`, `BOT_EQUITY_POINT`, `BOT_EXECUTION`) cập nhật trạng thái & log thực thi tức thì không cần reload.
  - **Pipeline Health**: Giám sát độ trễ Binance Ingestion, Kafka, RabbitMQ (`orders.queue`, `trading.signals`, `trading.rebalance`) và Centrifugo.
- **`/wallet` — Multi-Asset Wallet, Double-Entry Audit & Real Binance Wallet**:
  - Tách biệt 2 tab: **Paper Wallet (Sandbox)** (kèm **Personal Equity Curve**, Sandbox Faucet đa tài sản, Ledger History phân trang, 1-click Account Self-Audit) và **Binance Wallet (Testnet / Live)** (quản lý API Key mã hóa AES-256-GCM, Kill Switch, giới hạn Max Order Notional, xem số dư thật & Allocation % tính bằng `BigNumber.js`).

---

## 2. Tech Stack

- **Framework**: Next.js 15 (App Router + Turbopack), React 19, TypeScript Strict.
- **Styling & UI**: Tailwind CSS v4 (OKLCH theme variables), Radix UI, Lucide React, `next-themes`, `sonner`.
- **Financial & Realtime**: `bignumber.js`, `lightweight-charts` v5, `centrifuge` v5 (singleton reference-counted client), Zustand v5, Axios, Zod v4.
- **Testing**: Jest + React Testing Library (`11` suites, `47` tests).

---

## 3. Khởi chạy nhanh (Quick Start)

> Package manager: **Yarn** (trên Windows PowerShell dùng `yarn.cmd`, không trộn `npm install`).

```bash
# 1. Cấu hình biến môi trường
copy .env.example .env.local

# 2. Cài đặt dependencies & chạy Dev Server (port 3038)
yarn.cmd install
yarn.cmd dev
```

Mở trình duyệt tại `http://localhost:3038` (yêu cầu `fintrade-be` đang chạy ở `http://localhost:8000/api` và Centrifugo ở `ws://localhost:8001/connection/websocket`).

---

## 4. Biến môi trường (`.env.example`)

| Biến                            | Mặc định                                   | Mô tả                                |
| :------------------------------ | :----------------------------------------- | :----------------------------------- |
| `NEXT_PUBLIC_SITE_URL`          | `http://localhost:3038`                    | Origin của Frontend (SEO / Sitemap)  |
| `NEXT_PUBLIC_BASE_URL`          | `http://localhost:8000/api`                | REST API Base URL của `fintrade-be`  |
| `NEXT_PUBLIC_CENTRIFUGO_WS_URL` | `ws://localhost:8001/connection/websocket` | WebSocket URL của Centrifugo v5      |
| `REVALIDATION_SECRET`           | _(tùy chọn)_                               | Secret cho webhook `/api/revalidate` |

---

## 5. Lệnh kiểm thử & Build

```bash
yarn.cmd typecheck   # Kiểm tra TypeScript (tsc --noEmit)
yarn.cmd test        # Chạy toàn bộ 11 Jest suites (47 tests)
yarn.cmd build       # Production build (Next.js 15 + Turbopack)
yarn.cmd lint        # ESLint check
```

---

## 6. Cấu trúc thư mục chính

```text
src/
├── app/                   # App Router pages (/, /trade, /markets, /bots, /wallet, /login)
├── config/                # env.ts (Zod-validated), site.ts
├── lib/utils/             # financial.ts (BigNumber.js), datetime.ts (UTC/UTC+7)
├── modules/
│   ├── trade/             # TradeTerminal, CandlestickChart, OrderBookPanel, OrderFormPanel, candle-sync.ts
│   ├── markets/           # MarketsDashboard (Universe tiers & screener)
│   ├── bots/              # BotsDashboard, BotProfitChart, MultiBotComparePanel, BotPositionsDrawer, LiveExecutionFeed, bot-live-mtm.ts
│   ├── wallet/            # WalletDashboard, PersonalEquityPanel, BinanceLiveWalletView, ExchangeCredentialsPanel, AuditResultDialog
│   └── auth/              # LoginForm
├── services/
│   ├── fintrade/          # Typed API clients (account, market, order, matching, bot, exchange, realtime)
│   └── realtime/          # centrifugo-client.ts (reference-counted WS singleton)
├── stores/                # Zustand slices (user, market, trading)
├── types/                 # trading.ts (1:1 contract với fintrade-be)
└── test/                  # Jest unit & component test suites
```
