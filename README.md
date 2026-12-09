# Base FE — Next.js SEO / SSR / Marketing Starter

Production-ready Next.js 15 App Router starter built for **SEO, SSR, and Marketing** web applications.

## Tech Stack

- **Framework:** Next.js 15 (App Router + Turbopack, `output: "standalone"`)
- **UI & Styling:** React 19, Tailwind CSS v4 (OKLCH theme variables), Radix UI + shadcn/ui + CVA, `next-themes`, Lucide React, Motion
- **Forms & Validation:** React Hook Form + Zod v4
- **State:** Zustand v5
- **Data Fetching:**
  - **Server Components / ISR:** `serverFetch` & `createServerClient` (`src/services/http/server-fetch.ts`) on native Next.js `fetch` (`revalidate`, `tags`, timeout) + on-demand ISR webhook (`/api/revalidate`)
  - **Client Mutations:** `apiClient` (`src/services/http/api-client.ts`) with in-memory access token (`tokenStore`), HttpOnly cookie refresh (`/api/auth/refresh`), and single-flight 401 retry queue
- **SEO:** `buildMetadata()` (`src/lib/seo/metadata.ts`), JSON-LD builders (`src/lib/seo/json-ld.ts`), `<JsonLd />`, dynamic `robots.ts` & `sitemap.ts`
- **Quality & DevOps:** TypeScript strict mode, ESLint 9, Prettier, Husky + lint-staged, Jest + Testing Library, GitHub Actions CI, multi-stage Dockerfile + `/api/health`

## Quick Start

> Package manager: **Yarn** (do not mix `npm install`).

```bash
cp .env.example .env.local
yarn install
yarn dev
```

App runs at `http://localhost:3038`.

## Scripts

```bash
yarn dev          # Start dev server (Turbopack, port 3038)
yarn build        # Production build (Turbopack)
yarn start        # Start production server
yarn typecheck    # TypeScript check (tsc --noEmit)
yarn lint         # ESLint check
yarn test         # Run Jest test suite
yarn prettier:fix # Format codebase with Prettier
```

## Checklist When Starting a New Project from This Base

1. **Environment:** Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_BASE_URL`, and `REVALIDATION_SECRET`.
2. **Site & Branding:** Update `src/config/site.ts` (brand name, description, OG image, contact info, social links, navigation items).
3. **Theme & Colors:** Customize OKLCH CSS variables in `src/app/globals.css`.
4. **Images:** Add trusted CMS/CDN domains to `images.remotePatterns` in `next.config.ts`.
5. **Auth (if needed):** Adapt upstream refresh URL and response mapping in `src/app/api/auth/refresh/route.ts`.
6. **i18n (optional):** Add `next-intl` if the project requires multiple locales.
7. **Extra UI components:** Install only what you need via shadcn CLI (do not add barrel `src/components/ui/index.ts`).

## Key Structure

```text
src/
├── config/
│   ├── env.ts                     # Zod-validated environment variables
│   └── site.ts                    # Centralized brand, SEO, contact & nav config
├── app/
│   ├── layout.tsx                 # Fonts, ThemeProvider, NextTopLoader, Toaster, JsonLd
│   ├── page.tsx                   # Home page with buildMetadata()
│   ├── robots.ts / sitemap.ts     # Dynamic SEO routes
│   └── api/
│       ├── health/route.ts        # Container healthcheck
│       ├── revalidate/route.ts    # On-demand ISR webhook (revalidateTag/revalidatePath)
│       └── auth/refresh/route.ts  # BFF HttpOnly refresh token handler
├── services/
│   ├── http/
│   │   ├── server-fetch.ts        # Backend-agnostic native fetch for RSC/ISR
│   │   ├── client-api.ts          # Axios wrapper with single-flight refresh queue
│   │   └── api-client.ts          # Shared client instance wired to tokenStore
│   ├── auth/token-store.ts        # In-memory access token store
│   └── example.service.ts         # Reference React.cache() + serverFetch pattern
├── lib/
│   ├── seo/                       # buildMetadata() & Schema.org JSON-LD builders
│   ├── constants/
│   ├── enum/
│   ├── helpers/
│   └── utils/                     # cn() & shared utilities
├── components/
│   ├── ui/                        # Direct-import shadcn/Radix components
│   ├── common/                    # Animate, JsonLd, ModeToggle
│   ├── icons/                     # Modular SVG icons
│   └── layouts/                   # Header, Footer, LayoutComponents
├── modules/                       # Screen-level feature modules
├── stores/                        # Zustand stores
├── hooks/                         # Custom React hooks
└── test/                          # Jest unit/component/a11y tests
```
