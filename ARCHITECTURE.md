# ProductIntel AI — Production SaaS Architecture
## AI-Powered Ecommerce Product Intelligence Platform

> **Version:** 1.0  
> **Date:** 2026-07-29  
> **Audience:** Engineering Team, DevOps, Product

---

## Table of Contents

1. [System Overview](#system-overview)
2. [Folder Structure](#folder-structure)
3. [Backend Architecture (FastAPI)](#backend-architecture)
4. [Frontend Architecture (Next.js)](#frontend-architecture)
5. [Database Schema (PostgreSQL)](#database-schema)
6. [API Architecture](#api-architecture)
7. [Authentication Flow](#authentication-flow)
8. [AI Architecture (Gemini)](#ai-architecture)
9. [Queue System (Redis + Bull)](#queue-system)
10. [Cache Strategy (Redis)](#cache-strategy)
11. [Security Strategy](#security-strategy)
12. [Deployment Strategy (Docker)](#deployment-strategy)
13. [Scaling Strategy](#scaling-strategy)

---

## 1. System Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        PRODUCTINTEL AI PLATFORM                          │
│                                                                           │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐                │
│  │  Next.js  │  │   Expo   │  │ Admin UI  │  │  Public  │                │
│  │  Web App  │  │  Mobile  │  │  (React) │  │  Site    │                │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘                │
│       └─────────────┴─────────────┴──────────────┘                       │
│                                   │                                       │
│                          ┌────────▼────────┐                             │
│                          │  API Gateway     │  (Kong / Nginx)             │
│                          │  Rate Limiting   │                             │
│                          │  Auth Middleware │                             │
│                          └────────┬────────┘                             │
│                                   │                                       │
│          ┌────────────────────────┼──────────────────────┐               │
│          ▼                        ▼                       ▼               │
│  ┌──────────────┐    ┌─────────────────────┐   ┌────────────────┐       │
│  │  FastAPI     │    │   FastAPI AI Service │   │  FastAPI       │       │
│  │  Core API    │    │   (Gemini/ML)        │   │  Data Crawler  │       │
│  │  :8000       │    │   :8001              │   │  :8002         │       │
│  └──────┬───────┘    └──────────┬──────────┘   └───────┬────────┘       │
│         │                       │                       │                 │
│         └───────────────────────┼───────────────────────┘                │
│                                 │                                         │
│         ┌───────────────────────▼───────────────────────┐                │
│         │              Data Layer                        │                │
│         │  ┌──────────┐  ┌──────────┐  ┌───────────┐  │                │
│         │  │PostgreSQL │  │  Redis   │  │Elasticsearch│  │                │
│         │  │ Primary  │  │ Cache+Q  │  │  Search   │  │                │
│         │  │ + Replica│  │          │  │           │  │                │
│         │  └──────────┘  └──────────┘  └───────────┘  │                │
│         │  ┌──────────┐  ┌──────────┐                  │                │
│         │  │Cloudflare│  │ TimescaleDB│                 │                │
│         │  │    R2    │  │  (metrics)│                  │                │
│         │  └──────────┘  └──────────┘                  │                │
│         └───────────────────────────────────────────────┘                │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Folder Structure

### Root Monorepo

```
productintel/
├── apps/
│   ├── web/                        # Next.js 15 web application
│   ├── mobile/                     # Expo React Native app
│   └── admin/                      # Internal admin dashboard
│
├── services/
│   ├── api/                        # FastAPI core API service
│   ├── ai/                         # FastAPI AI/ML service
│   ├── crawler/                    # FastAPI data crawler service
│   └── scheduler/                  # Celery task scheduler
│
├── packages/
│   ├── database/                   # Shared DB schemas & migrations
│   ├── types/                      # Shared TypeScript types
│   ├── ui/                         # Shared UI component library
│   └── config/                     # Shared configuration
│
├── infrastructure/
│   ├── docker/                     # Dockerfiles per service
│   ├── k8s/                        # Kubernetes manifests
│   ├── terraform/                  # Cloud infrastructure as code
│   └── nginx/                      # Nginx config
│
├── scripts/
│   ├── seed/                       # Database seed scripts
│   ├── migrate/                    # Migration helpers
│   └── deploy/                     # Deployment scripts
│
├── .github/
│   └── workflows/                  # CI/CD pipelines
│
├── docker-compose.yml              # Local development
├── docker-compose.prod.yml         # Production overrides
├── turbo.json                      # Turborepo config
└── pnpm-workspace.yaml             # Workspace config
```

### FastAPI Core API (`services/api/`)

```
services/api/
├── app/
│   ├── main.py                     # FastAPI app entrypoint
│   ├── config.py                   # Settings (pydantic-settings)
│   ├── dependencies.py             # Shared DI: db session, auth, cache
│   │
│   ├── api/
│   │   └── v1/
│   │       ├── __init__.py
│   │       ├── router.py           # Aggregates all routers
│   │       ├── auth/
│   │       │   ├── router.py
│   │       │   ├── service.py
│   │       │   └── schemas.py
│   │       ├── products/
│   │       │   ├── router.py
│   │       │   ├── service.py
│   │       │   ├── schemas.py
│   │       │   └── filters.py      # 100+ filter params
│   │       ├── ads/
│   │       │   ├── router.py
│   │       │   ├── service.py
│   │       │   └── schemas.py
│   │       ├── competitors/
│   │       │   ├── router.py
│   │       │   ├── service.py
│   │       │   └── schemas.py
│   │       ├── analytics/
│   │       │   ├── router.py
│   │       │   ├── service.py
│   │       │   └── schemas.py
│   │       ├── suppliers/
│   │       │   ├── router.py
│   │       │   ├── service.py
│   │       │   └── schemas.py
│   │       ├── notifications/
│   │       │   ├── router.py
│   │       │   └── service.py
│   │       ├── reports/
│   │       │   ├── router.py
│   │       │   └── service.py
│   │       ├── billing/
│   │       │   ├── router.py
│   │       │   ├── service.py
│   │       │   └── webhooks.py     # Stripe webhooks
│   │       └── admin/
│   │           ├── router.py
│   │           └── service.py
│   │
│   ├── core/
│   │   ├── security.py             # JWT, password hashing
│   │   ├── middleware.py           # Rate limiting, CORS, logging
│   │   ├── exceptions.py           # Custom exception handlers
│   │   └── pagination.py          # Cursor-based pagination
│   │
│   ├── models/
│   │   ├── base.py                 # SQLAlchemy base
│   │   ├── user.py
│   │   ├── product.py
│   │   ├── ad.py
│   │   ├── competitor.py
│   │   ├── subscription.py
│   │   └── audit_log.py
│   │
│   ├── db/
│   │   ├── session.py              # Async SQLAlchemy session factory
│   │   ├── migrations/             # Alembic migrations
│   │   └── repositories/          # Repository pattern per entity
│   │       ├── base.py
│   │       ├── product_repo.py
│   │       ├── user_repo.py
│   │       └── ...
│   │
│   ├── cache/
│   │   ├── client.py               # Redis async client
│   │   ├── keys.py                 # Key namespacing constants
│   │   └── decorators.py          # @cache_response decorator
│   │
│   ├── queue/
│   │   ├── client.py               # Celery app config
│   │   └── tasks/
│   │       ├── product_tasks.py
│   │       ├── crawl_tasks.py
│   │       └── notification_tasks.py
│   │
│   └── integrations/
│       ├── stripe/
│       │   ├── client.py
│       │   └── plans.py
│       ├── aliexpress/
│       │   └── client.py
│       ├── alibaba/
│       │   └── client.py
│       └── social/
│           ├── facebook.py
│           └── tiktok.py
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── conftest.py
│
├── alembic.ini
├── requirements.txt
├── requirements-dev.txt
└── Dockerfile
```

### FastAPI AI Service (`services/ai/`)

```
services/ai/
├── app/
│   ├── main.py
│   ├── config.py
│   │
│   ├── api/v1/
│   │   ├── scoring/
│   │   │   ├── router.py           # POST /score/product
│   │   │   └── service.py
│   │   ├── prediction/
│   │   │   ├── router.py           # POST /predict/trend
│   │   │   └── service.py
│   │   ├── chat/
│   │   │   ├── router.py           # POST /chat/stream (SSE)
│   │   │   └── service.py
│   │   └── recommendation/
│   │       ├── router.py
│   │       └── service.py
│   │
│   ├── ml/
│   │   ├── scoring/
│   │   │   ├── model.py            # XGBoost scoring model
│   │   │   ├── features.py         # Feature engineering
│   │   │   └── training.py
│   │   ├── prediction/
│   │   │   ├── model.py            # LightGBM trend predictor
│   │   │   ├── features.py
│   │   │   └── training.py
│   │   └── nlp/
│   │       ├── sentiment.py        # Review sentiment analysis
│   │       └── categorizer.py      # Product categorization
│   │
│   ├── gemini/
│   │   ├── client.py               # Google Gemini client
│   │   ├── prompts.py              # Prompt templates
│   │   └── streaming.py           # SSE streaming helper
│   │
│   └── models/                     # Serialized ML models (.joblib)
│       ├── scorer_v1.joblib
│       └── predictor_v1.joblib
│
└── Dockerfile
```

### Next.js Web App (`apps/web/`)

```
apps/web/
├── src/
│   ├── app/                        # Next.js 15 App Router
│   │   ├── (marketing)/            # Public-facing pages (no auth)
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx            # Landing page
│   │   │   ├── pricing/page.tsx
│   │   │   └── blog/
│   │   │
│   │   ├── (auth)/                 # Auth pages
│   │   │   ├── layout.tsx
│   │   │   ├── login/page.tsx
│   │   │   ├── register/page.tsx
│   │   │   └── forgot-password/
│   │   │
│   │   ├── (dashboard)/            # Protected app pages
│   │   │   ├── layout.tsx          # Dashboard shell w/ sidebar
│   │   │   ├── page.tsx            # /dashboard — main dashboard
│   │   │   ├── discover/
│   │   │   │   ├── page.tsx        # Product discovery + filters
│   │   │   │   └── [id]/page.tsx   # Product detail
│   │   │   ├── ads/
│   │   │   │   ├── page.tsx        # Ads intelligence feed
│   │   │   │   └── [id]/page.tsx   # Ad detail
│   │   │   ├── competitors/
│   │   │   │   ├── page.tsx        # Competitor tracker
│   │   │   │   └── [domain]/page.tsx
│   │   │   ├── analytics/
│   │   │   │   └── page.tsx        # Product analytics deep-dive
│   │   │   ├── suppliers/
│   │   │   │   └── page.tsx        # Supplier finder
│   │   │   ├── ai-assistant/
│   │   │   │   └── page.tsx        # AI chat (SSE streaming)
│   │   │   ├── saved/
│   │   │   │   └── page.tsx        # Saved products / watchlist
│   │   │   ├── reports/
│   │   │   │   └── page.tsx        # Report generator
│   │   │   ├── notifications/
│   │   │   │   └── page.tsx
│   │   │   └── settings/
│   │   │       ├── page.tsx
│   │   │       ├── billing/page.tsx
│   │   │       └── team/page.tsx
│   │   │
│   │   ├── admin/                  # Super-admin (separate role)
│   │   │   └── layout.tsx
│   │   │
│   │   ├── api/                    # Next.js API routes (thin BFF only)
│   │   │   ├── auth/[...nextauth]/route.ts
│   │   │   └── stripe/webhook/route.ts
│   │   │
│   │   ├── layout.tsx              # Root layout
│   │   └── globals.css
│   │
│   ├── components/
│   │   ├── ui/                     # Shadcn/ui base components
│   │   ├── charts/                 # Recharts wrappers
│   │   │   ├── TrendChart.tsx
│   │   │   ├── RevenueChart.tsx
│   │   │   └── ScoreGauge.tsx
│   │   ├── product/
│   │   │   ├── ProductCard.tsx
│   │   │   ├── ProductGrid.tsx
│   │   │   ├── ProductFilters.tsx  # 100+ filter sidebar
│   │   │   └── AIScoreBadge.tsx
│   │   ├── ads/
│   │   │   ├── AdCard.tsx
│   │   │   └── AdPlayer.tsx
│   │   ├── dashboard/
│   │   │   ├── MetricCard.tsx
│   │   │   ├── TrendingFeed.tsx
│   │   │   └── AIPicksCarousel.tsx
│   │   └── shared/
│   │       ├── Sidebar.tsx
│   │       ├── Header.tsx
│   │       ├── SearchBar.tsx
│   │       └── FilterSheet.tsx
│   │
│   ├── hooks/
│   │   ├── useProducts.ts          # React Query hooks
│   │   ├── useAds.ts
│   │   ├── useAIScore.ts
│   │   ├── useAIChat.ts            # SSE streaming hook
│   │   ├── useFilters.ts
│   │   └── useAuth.ts
│   │
│   ├── lib/
│   │   ├── api.ts                  # Axios client w/ interceptors
│   │   ├── auth.ts                 # NextAuth config
│   │   ├── queryClient.ts          # TanStack Query config
│   │   └── stripe.ts
│   │
│   ├── store/
│   │   ├── filterStore.ts          # Zustand: active filter state
│   │   └── uiStore.ts             # Zustand: UI state
│   │
│   └── types/                      # Zod schemas + inferred types
│       ├── product.ts
│       ├── ad.ts
│       └── api.ts
│
├── public/
├── tailwind.config.ts
├── next.config.ts
└── Dockerfile
```

---

## 3. Backend Architecture

### Service Decomposition

| Service | Port | Responsibility | Tech |
|---------|------|---------------|------|
| `api` | 8000 | Core CRUD, auth, billing, user data | FastAPI + SQLAlchemy |
| `ai` | 8001 | Scoring, predictions, AI chat | FastAPI + Gemini + XGBoost |
| `crawler` | 8002 | Data ingestion, scraping, sync | FastAPI + Playwright/httpx |
| `scheduler` | — | Cron jobs, scheduled crawls | Celery + Redis |
| `web` | 3000 | Next.js SSR frontend | Next.js |
| `nginx` | 80/443 | Reverse proxy, SSL termination | Nginx |

### Core API Design Principles

```python
# Repository Pattern — services never touch ORM directly
class ProductRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_paginated(self, filters: ProductFilters, cursor: str | None) -> Page[Product]:
        q = select(Product).where(self._build_where_clause(filters))
        ...

# Service Layer — orchestrates repositories + cache
class ProductService:
    def __init__(self, repo: ProductRepository, cache: RedisCache, ai: AIClient):
        ...

    async def get_trending(self, country: str, category: str) -> list[TrendingProduct]:
        cache_key = f"trending:{country}:{category}"
        if cached := await self.cache.get(cache_key):
            return cached
        products = await self.repo.get_trending(country, category)
        await self.cache.set(cache_key, products, ttl=300)
        return products

# Dependency Injection via FastAPI
async def get_product_service(
    db: AsyncSession = Depends(get_db),
    cache: RedisCache = Depends(get_cache),
) -> ProductService:
    repo = ProductRepository(db)
    return ProductService(repo, cache, ai_client)
```

---

## 4. Frontend Architecture

### Next.js 15 App Router Architecture

```typescript
// Streaming Server Components for initial data
// app/(dashboard)/discover/page.tsx
export default async function DiscoverPage({ searchParams }) {
  const filters = parseFilters(searchParams);
  // Server-side initial fetch (no loading flash)
  const initialProducts = await apiServer.products.search(filters);

  return (
    <Suspense fallback={<ProductGridSkeleton />}>
      <ProductDiscovery initialData={initialProducts} filters={filters} />
    </Suspense>
  );
}

// Client component handles interactive state
// components/product/ProductDiscovery.tsx
'use client';
export function ProductDiscovery({ initialData, filters }) {
  const { data, fetchNextPage } = useInfiniteQuery({
    queryKey: ['products', filters],
    queryFn: ({ pageParam }) => api.products.search({ ...filters, cursor: pageParam }),
    initialData: { pages: [initialData], pageParams: [undefined] },
  });
  ...
}
```

### State Management Strategy

```
┌─────────────────────────────────────────────────────┐
│                State Management Layers               │
│                                                     │
│  Server State      →   TanStack Query (React Query) │
│  URL/Filter State  →   nuqs (URL search params)     │
│  UI State          →   Zustand (modals, sidebar)    │
│  Form State        →   React Hook Form + Zod        │
│  Auth State        →   NextAuth.js v5               │
└─────────────────────────────────────────────────────┘
```

---

## 5. Database Schema

### Core Schema (PostgreSQL)

```sql
-- =====================================================
-- USERS & AUTH
-- =====================================================
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           TEXT UNIQUE NOT NULL,
    email_verified  BOOLEAN NOT NULL DEFAULT FALSE,
    password_hash   TEXT,                               -- NULL for OAuth users
    full_name       TEXT,
    avatar_url      TEXT,
    role            TEXT NOT NULL DEFAULT 'user'        -- 'user' | 'admin' | 'super_admin'
    locale          TEXT NOT NULL DEFAULT 'en',
    timezone        TEXT NOT NULL DEFAULT 'UTC',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at      TIMESTAMPTZ                         -- soft delete
);

CREATE TABLE oauth_accounts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider        TEXT NOT NULL,                      -- 'google' | 'github'
    provider_id     TEXT NOT NULL,
    access_token    TEXT,
    refresh_token   TEXT,
    expires_at      TIMESTAMPTZ,
    UNIQUE(provider, provider_id)
);

CREATE TABLE sessions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token   TEXT UNIQUE NOT NULL,
    user_agent      TEXT,
    ip_address      INET,
    expires_at      TIMESTAMPTZ NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================
-- SUBSCRIPTIONS & BILLING
-- =====================================================
CREATE TABLE plans (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            TEXT NOT NULL,                      -- 'Starter' | 'Pro' | 'Agency'
    slug            TEXT UNIQUE NOT NULL,
    stripe_price_id TEXT UNIQUE NOT NULL,
    price_monthly   INTEGER NOT NULL,                   -- cents
    price_annual    INTEGER NOT NULL,                   -- cents
    limits          JSONB NOT NULL,                     -- {"searches": 100, "saved_products": 50}
    features        JSONB NOT NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE subscriptions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id             UUID NOT NULL REFERENCES plans(id),
    stripe_customer_id  TEXT UNIQUE NOT NULL,
    stripe_sub_id       TEXT UNIQUE NOT NULL,
    status              TEXT NOT NULL,                  -- 'active' | 'past_due' | 'canceled'
    current_period_start TIMESTAMPTZ NOT NULL,
    current_period_end   TIMESTAMPTZ NOT NULL,
    canceled_at         TIMESTAMPTZ,
    trial_end           TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE usage_records (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id),
    action      TEXT NOT NULL,                          -- 'product_search' | 'ai_query' | 'export'
    count       INTEGER NOT NULL DEFAULT 1,
    period      DATE NOT NULL,                          -- billing period date
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, action, period)
);

-- =====================================================
-- PRODUCTS
-- =====================================================
CREATE TABLE products (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    external_id         TEXT,                           -- AliExpress/Amazon product ID
    platform            TEXT NOT NULL,                  -- 'aliexpress' | 'amazon' | 'shopify'
    title               TEXT NOT NULL,
    description         TEXT,
    images              JSONB NOT NULL DEFAULT '[]',
    category_id         UUID REFERENCES categories(id),
    price_usd           NUMERIC(10, 2),
    price_min           NUMERIC(10, 2),
    price_max           NUMERIC(10, 2),
    currency            TEXT NOT NULL DEFAULT 'USD',
    supplier_id         UUID REFERENCES suppliers(id),
    shipping_days_min   INTEGER,
    shipping_days_max   INTEGER,
    country_origin      TEXT,
    weight_grams        INTEGER,
    tags                TEXT[],
    attributes          JSONB,                          -- {'color': ['red','blue'], 'size': ['S','M']}

    -- Metrics (refreshed by crawler)
    total_orders        BIGINT DEFAULT 0,
    monthly_orders      INTEGER DEFAULT 0,
    weekly_orders       INTEGER DEFAULT 0,
    revenue_estimate    NUMERIC(15, 2),
    review_count        INTEGER DEFAULT 0,
    review_avg          NUMERIC(3, 2),
    store_count         INTEGER DEFAULT 0,             -- # stores selling this
    competitor_count    INTEGER DEFAULT 0,

    -- AI Scores (refreshed by AI service)
    ai_score            INTEGER,                        -- 0-100
    trend_score         INTEGER,                        -- 0-100
    saturation_score    INTEGER,                        -- 0-100 (lower = less saturated)
    profit_margin_est   NUMERIC(5, 2),
    market_size_est     NUMERIC(15, 2),
    growth_percent      NUMERIC(8, 2),
    score_updated_at    TIMESTAMPTZ,

    -- Metadata
    first_seen_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_crawled_at     TIMESTAMPTZ,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX products_ai_score_idx ON products (ai_score DESC);
CREATE INDEX products_platform_idx ON products (platform);
CREATE INDEX products_category_idx ON products (category_id);
CREATE INDEX products_first_seen_idx ON products (first_seen_at DESC);

-- Full-text search
ALTER TABLE products ADD COLUMN search_vector tsvector
    GENERATED ALWAYS AS (
        to_tsvector('english', coalesce(title, '') || ' ' || coalesce(description, ''))
    ) STORED;
CREATE INDEX products_search_idx ON products USING GIN (search_vector);

-- =====================================================
-- PRODUCT HISTORY (TimescaleDB hypertable)
-- =====================================================
CREATE TABLE product_metrics_history (
    product_id      UUID NOT NULL REFERENCES products(id),
    recorded_at     TIMESTAMPTZ NOT NULL,
    price           NUMERIC(10, 2),
    orders_count    INTEGER,
    revenue_est     NUMERIC(15, 2),
    ai_score        INTEGER,
    trend_score     INTEGER,
    review_count    INTEGER,
    review_avg      NUMERIC(3, 2),
    store_count     INTEGER
);
-- SELECT create_hypertable('product_metrics_history', 'recorded_at');
CREATE INDEX product_metrics_product_idx ON product_metrics_history (product_id, recorded_at DESC);

-- =====================================================
-- CATEGORIES
-- =====================================================
CREATE TABLE categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL,
    slug        TEXT UNIQUE NOT NULL,
    parent_id   UUID REFERENCES categories(id),
    icon        TEXT,
    sort_order  INTEGER DEFAULT 0
);

-- =====================================================
-- ADS INTELLIGENCE
-- =====================================================
CREATE TABLE ads (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    platform            TEXT NOT NULL,                  -- 'facebook' | 'tiktok' | 'instagram'
    external_ad_id      TEXT,
    advertiser_id       UUID REFERENCES advertisers(id),
    product_id          UUID REFERENCES products(id),
    ad_type             TEXT NOT NULL,                  -- 'image' | 'video' | 'carousel'
    headline            TEXT,
    body_text           TEXT,
    cta_text            TEXT,
    landing_url         TEXT,
    media_urls          JSONB NOT NULL DEFAULT '[]',    -- [{url, type, thumbnail}]
    
    -- Performance metrics
    estimated_spend     NUMERIC(12, 2),
    estimated_impressions BIGINT,
    estimated_reach     BIGINT,
    likes_count         INTEGER DEFAULT 0,
    shares_count        INTEGER DEFAULT 0,
    comments_count      INTEGER DEFAULT 0,
    engagement_rate     NUMERIC(5, 4),
    
    -- Timing
    first_seen_at       TIMESTAMPTZ NOT NULL,
    last_seen_at        TIMESTAMPTZ NOT NULL,
    is_still_running    BOOLEAN NOT NULL DEFAULT TRUE,
    running_days        INTEGER,
    
    -- Targeting
    target_countries    TEXT[],
    target_age_min      INTEGER,
    target_age_max      INTEGER,
    target_genders      TEXT[],
    target_interests    TEXT[],

    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX ads_platform_idx ON ads (platform);
CREATE INDEX ads_first_seen_idx ON ads (first_seen_at DESC);
CREATE INDEX ads_spend_idx ON ads (estimated_spend DESC NULLS LAST);

-- =====================================================
-- ADVERTISERS / COMPETITOR STORES
-- =====================================================
CREATE TABLE advertisers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            TEXT NOT NULL,
    domain          TEXT UNIQUE,
    platform        TEXT,                               -- 'shopify' | 'woocommerce'
    shopify_theme   TEXT,
    logo_url        TEXT,
    country         TEXT,
    
    -- Traffic & revenue estimates
    monthly_traffic_est     BIGINT,
    monthly_revenue_est     NUMERIC(15, 2),
    product_count           INTEGER,
    best_seller_ids         UUID[],
    
    -- Tech stack
    tracking_pixels         JSONB,                      -- {facebook: 'xxx', tiktok: 'xxx'}
    apps_installed          TEXT[],
    email_platform          TEXT,
    
    -- Growth metrics
    traffic_growth_30d      NUMERIC(8, 2),
    revenue_growth_30d      NUMERIC(8, 2),
    
    last_analyzed_at        TIMESTAMPTZ,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================
-- SUPPLIERS
-- =====================================================
CREATE TABLE suppliers (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                TEXT NOT NULL,
    platform            TEXT NOT NULL,                  -- 'aliexpress' | 'alibaba' | 'cj' | 'zendrop'
    external_id         TEXT,
    url                 TEXT,
    country             TEXT,
    rating              NUMERIC(3, 2),
    review_count        INTEGER,
    fulfillment_rate    NUMERIC(5, 4),
    dispute_rate        NUMERIC(5, 4),
    response_time_hours INTEGER,
    min_order_qty       INTEGER DEFAULT 1,
    is_verified         BOOLEAN DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================
-- USER ACTIVITY
-- =====================================================
CREATE TABLE saved_products (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id  UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    notes       TEXT,
    tags        TEXT[],
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, product_id)
);

CREATE TABLE watched_competitors (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    advertiser_id   UUID NOT NULL REFERENCES advertisers(id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, advertiser_id)
);

CREATE TABLE notification_alerts (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type        TEXT NOT NULL,                          -- 'product_trending' | 'price_change' | 'ad_viral'
    entity_type TEXT NOT NULL,                          -- 'product' | 'advertiser' | 'ad'
    entity_id   UUID NOT NULL,
    title       TEXT NOT NULL,
    body        TEXT,
    metadata    JSONB,
    is_read     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================
-- AI CONVERSATIONS
-- =====================================================
CREATE TABLE ai_conversations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title       TEXT,
    model       TEXT NOT NULL DEFAULT 'gemini-3-flash-preview',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ai_messages (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    role            TEXT NOT NULL,                      -- 'user' | 'assistant'
    content         TEXT NOT NULL,
    metadata        JSONB,                              -- {tokens_used, latency_ms, products_referenced}
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- =====================================================
-- AUDIT LOG
-- =====================================================
CREATE TABLE audit_logs (
    id          BIGSERIAL PRIMARY KEY,
    user_id     UUID REFERENCES users(id),
    action      TEXT NOT NULL,
    entity_type TEXT,
    entity_id   UUID,
    ip_address  INET,
    user_agent  TEXT,
    metadata    JSONB,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX audit_logs_user_idx ON audit_logs (user_id, created_at DESC);
```

---

## 6. API Architecture

### Versioning & Structure

```
Base URL: https://api.productintel.ai/v1

Authentication:   Bearer JWT in Authorization header
Rate Limiting:    Per-plan limits (X-RateLimit-* headers)
Pagination:       Cursor-based (next_cursor, prev_cursor, has_more)
Errors:           RFC 7807 Problem Details JSON
```

### Key Endpoints

```
# Auth
POST   /v1/auth/register
POST   /v1/auth/login
POST   /v1/auth/refresh
POST   /v1/auth/logout
POST   /v1/auth/forgot-password
POST   /v1/auth/reset-password
GET    /v1/auth/me

# Products
GET    /v1/products                 # Search + 100+ filters
GET    /v1/products/{id}            # Full product detail
GET    /v1/products/{id}/history    # Price/order history
GET    /v1/products/{id}/suppliers  # Available suppliers
GET    /v1/products/{id}/ads        # Ads for this product
GET    /v1/products/trending        # Trending feed
GET    /v1/products/daily-picks     # AI-curated picks

# AI Scoring
POST   /v1/ai/score                 # Score arbitrary product
GET    /v1/ai/score/{product_id}    # Get cached score
POST   /v1/ai/predict/trend         # Predict product trend
POST   /v1/ai/recommend             # Personalized recommendations

# AI Assistant
GET    /v1/ai/conversations
POST   /v1/ai/conversations
GET    /v1/ai/conversations/{id}/messages
POST   /v1/ai/conversations/{id}/messages  # Returns SSE stream

# Ads
GET    /v1/ads                      # Filter ads across platforms
GET    /v1/ads/{id}
GET    /v1/ads/trending             # Viral ads right now

# Competitors
GET    /v1/competitors
GET    /v1/competitors/{id}
GET    /v1/competitors/{id}/products
GET    /v1/competitors/{id}/ads
POST   /v1/competitors/analyze      # Analyze a store URL

# Analytics
GET    /v1/analytics/dashboard      # User's dashboard stats
GET    /v1/analytics/market/{category}
GET    /v1/analytics/google-trends/{keyword}
GET    /v1/analytics/tiktok-trends/{keyword}

# Suppliers
GET    /v1/suppliers
GET    /v1/suppliers/find           # Find best supplier for product

# User
GET    /v1/user/saved-products
POST   /v1/user/saved-products
DELETE /v1/user/saved-products/{id}
GET    /v1/user/notifications
PATCH  /v1/user/notifications/{id}/read

# Billing
GET    /v1/billing/plans
GET    /v1/billing/subscription
POST   /v1/billing/checkout         # Stripe Checkout session
POST   /v1/billing/portal           # Stripe Customer Portal
POST   /v1/billing/webhook          # Stripe webhook (unauthed)

# Reports
POST   /v1/reports/generate         # Async — returns job_id
GET    /v1/reports/{job_id}/status
GET    /v1/reports/{job_id}/download

# Admin (requires super_admin role)
GET    /v1/admin/users
GET    /v1/admin/metrics
POST   /v1/admin/crawl/trigger
```

### Response Envelope

```json
{
  "data": { ... },
  "meta": {
    "request_id": "req_abc123",
    "version": "1.0"
  }
}

// Paginated
{
  "data": [ ... ],
  "pagination": {
    "next_cursor": "eyJpZCI6...",
    "prev_cursor": null,
    "has_more": true,
    "total": 12847
  }
}

// Error (RFC 7807)
{
  "type": "https://productintel.ai/errors/validation",
  "title": "Validation Error",
  "status": 422,
  "detail": "Invalid filter value for 'price_min'",
  "errors": [ { "field": "price_min", "message": "Must be a positive number" } ]
}
```

---

## 7. Authentication Flow

### JWT Strategy

```
Access Token:   15 minutes TTL, signed RS256
Refresh Token:  30 days TTL, stored in httpOnly cookie + DB
Token Rotation: Refresh token is rotated on every use (prevents replay attacks)
```

### Auth Flow Diagram

```
┌──────────┐          ┌──────────────┐         ┌────────────────┐
│  Client  │          │  API Server  │         │   PostgreSQL   │
└────┬─────┘          └──────┬───────┘         └───────┬────────┘
     │                       │                         │
     │  POST /auth/login      │                         │
     │ {email, password}      │                         │
     ├──────────────────────►│                         │
     │                       │  SELECT user WHERE email │
     │                       ├────────────────────────►│
     │                       │◄────────────────────────┤
     │                       │                         │
     │                       │  bcrypt.verify(password) │
     │                       │  (constant-time compare) │
     │                       │                         │
     │                       │  Generate access_token  │
     │                       │  Generate refresh_token │
     │                       │  INSERT sessions        │
     │                       ├────────────────────────►│
     │◄──────────────────────┤                         │
     │ {access_token}         │                         │
     │ Set-Cookie: rt=...;    │                         │
     │ httpOnly; Secure;SameSite=Strict                │
     │                       │                         │
     │  GET /products         │                         │
     │  Authorization: Bearer {access_token}           │
     ├──────────────────────►│                         │
     │                       │  Verify JWT (RS256)     │
     │                       │  Check claims: exp, iss │
     │                       │  Extract user_id        │
     │◄──────────────────────┤                         │
     │  200 OK               │                         │

// Refresh Flow
     │  POST /auth/refresh    │                         │
     │  Cookie: rt={token}    │                         │
     ├──────────────────────►│                         │
     │                       │  Verify refresh_token   │
     │                       │  (DB lookup + expiry)   │
     │                       │  Rotate: delete old,    │
     │                       │  insert new             │
     │◄──────────────────────┤                         │
     │  {new_access_token}    │                         │
     │  Set-Cookie: new_rt    │                         │
```

### Plan Enforcement Middleware

```python
# FastAPI dependency — checks plan limits before any protected operation
async def enforce_plan_limit(
    action: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    plan = await get_user_plan(db, user.id)
    usage = await get_usage_this_period(db, user.id, action)
    limit = plan.limits.get(action)
    
    if limit is not None and usage >= limit:
        raise HTTPException(
            status_code=429,
            detail=f"Plan limit reached for '{action}'. Upgrade to continue."
        )
    await increment_usage(db, user.id, action)
```

---

## 8. AI Architecture

### Scoring Engine (0-100)

```
Input Signals (21 dimensions):
┌─────────────────────────────────────────────────────────┐
│  Signal Group        │ Signals                          │
├──────────────────────┼──────────────────────────────────┤
│  Demand Signals      │ search_volume, google_trend,     │
│                      │ tiktok_growth, social_engagement │
│                      │ review_growth, order_growth      │
├──────────────────────┼──────────────────────────────────┤
│  Supply Signals      │ store_count, competition_level,  │
│                      │ market_saturation, supplier_count│
├──────────────────────┼──────────────────────────────────┤
│  Financials          │ profit_margin, price_stability,  │
│                      │ revenue_growth, sales_velocity   │
├──────────────────────┼──────────────────────────────────┤
│  Risk Signals        │ supplier_stability, refund_rate, │
│                      │ seasonality, product_quality     │
├──────────────────────┼──────────────────────────────────┤
│  Trend Signals       │ historical_trend, market_vel,    │
│                      │ prediction_confidence            │
└──────────────────────┴──────────────────────────────────┘

Model: XGBoost (trained on 50k+ historical product outcomes)
Output: score ∈ [0, 100], confidence ∈ [0, 1], signals breakdown
```

### Trend Prediction Pipeline

```
Raw Time Series Data
        │
        ▼
┌──────────────────┐
│ Feature           │  Lag features (7d, 30d, 90d)
│ Engineering       │  Rolling means, std deviations
│                  │  Seasonal decomposition (STL)
│                  │  Google Trends integration
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ LightGBM Model   │  Trained on 12-month sliding window
│ (per category)   │  SMAPE loss function
│                  │  Predicts: direction + magnitude
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│ Gemini Synthesis │  Interprets ML output in natural language
│                  │  "This product is likely to 3x in 60 days
│                  │   based on TikTok signal + low saturation"
└──────────────────┘
```

### AI Chat Architecture (SSE Streaming)

```
Client                    Next.js             FastAPI AI Service
  │                          │                       │
  │  POST /ai/conversations/{id}/messages            │
  │  {role: "user", content: "Find winning products"} │
  ├────────────────────────►│                       │
  │                          │  Forward + auth       │
  │                          ├──────────────────────►│
  │                          │                       │ Build system prompt
  │                          │                       │ with user context:
  │                          │                       │ - subscription plan
  │                          │                       │ - recent searches
  │                          │                       │ - business type
  │                          │                       │
  │                          │                       │ Gemini generateContentStream
  │◄─────────────────────────┼───────────────────────┤ (SSE chunks)
  │ data: {"content": "I"}   │                       │
  │ data: {"content": "'ve"} │                       │
  │ data: {"content": " "}   │                       │
  │ ...                      │                       │
  │ data: {"done": true}     │                       │
```

### System Prompt Context Injection

```python
SYSTEM_PROMPT = """
You are ProductIntel AI, an expert ecommerce product research analyst.
You help {business_type} sellers find winning products.

User's subscription: {plan_name}
User's focus markets: {countries}
User's target platforms: {platforms}

You have access to real-time data on:
- 2M+ products across AliExpress, Amazon, and Shopify
- 500K+ active ads on Facebook, TikTok, Instagram
- Store intelligence for 100K+ Shopify stores
- Supplier data from AliExpress, CJ, Zendrop, Spocket

When recommending products, always include:
1. AI Score (0-100)
2. Estimated profit margin
3. Competition level
4. Trend direction
5. Top supplier option

Do not use emojis. Be precise, data-driven, and actionable.
"""
```

---

## 9. Queue System

### Celery + Redis Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        QUEUE ARCHITECTURE                        │
│                                                                  │
│  Producers                    Queues              Consumers      │
│                                                                  │
│  API Server ────────────► [high_priority] ───► Worker Pool (2)  │
│  (notifications, exports)                                        │
│                                                                  │
│  Scheduler  ────────────► [crawl_queue]   ───► Worker Pool (4)  │
│  (cron jobs)              [scoring_queue] ───► Worker Pool (2)  │
│                           [low_priority]  ───► Worker Pool (2)  │
│                                                                  │
│  Dead Letter Queue: [dlq] ─────────────────► Manual review      │
└─────────────────────────────────────────────────────────────────┘
```

### Scheduled Jobs

```python
# celery beat schedule
CELERYBEAT_SCHEDULE = {
    # Crawl trending products every 6 hours
    "crawl-trending-products": {
        "task": "tasks.crawl.crawl_trending",
        "schedule": crontab(minute=0, hour="*/6"),
    },
    # Refresh AI scores for top 10k products daily
    "refresh-ai-scores": {
        "task": "tasks.scoring.batch_score_top_products",
        "schedule": crontab(minute=0, hour=2),
        "kwargs": {"limit": 10000},
    },
    # Check for viral ads every 30 minutes
    "detect-viral-ads": {
        "task": "tasks.ads.detect_viral",
        "schedule": crontab(minute="*/30"),
    },
    # Send trending alerts hourly
    "send-trend-notifications": {
        "task": "tasks.notifications.send_trend_alerts",
        "schedule": crontab(minute=0),
    },
    # Generate daily market digest
    "daily-market-digest": {
        "task": "tasks.reports.daily_digest",
        "schedule": crontab(minute=0, hour=7),
    },
    # Refresh Google Trends data
    "refresh-google-trends": {
        "task": "tasks.analytics.refresh_google_trends",
        "schedule": crontab(minute=0, hour="*/4"),
    },
}
```

---

## 10. Cache Strategy

### Redis Cache Layers

```
Layer 1: Hot data (TTL: 1-5 minutes)
├── trending:products:{country}:{category}  → Trending product list
├── trending:ads:{platform}                 → Viral ads feed
└── dashboard:stats:{user_id}              → User dashboard KPIs

Layer 2: Warm data (TTL: 30-60 minutes)
├── product:{id}                           → Full product object
├── product:score:{id}                     → AI score breakdown
├── competitor:{id}                        → Competitor profile
└── supplier:{id}                          → Supplier details

Layer 3: Cold data (TTL: 4-24 hours)
├── product:history:{id}                   → Historical chart data
├── analytics:google_trends:{keyword}      → Google Trends data
├── analytics:market:{category}            → Market size data
└── categories:tree                        → Category hierarchy

Layer 4: Session data (TTL: 15 minutes)
└── session:{token}                        → JWT claim cache

Layer 5: Rate limiting (TTL: rolling window)
└── ratelimit:{user_id}:{action}:{window}  → Request counters
```

### Cache Invalidation Strategy

```python
# Event-driven invalidation using Redis Pub/Sub
# When a product is updated by the crawler:

async def on_product_updated(product_id: str):
    pipe = redis.pipeline()
    pipe.delete(f"product:{product_id}")
    pipe.delete(f"product:score:{product_id}")
    pipe.delete(f"product:history:{product_id}")
    # Invalidate all trending caches (they may reference this product)
    keys = await redis.keys("trending:products:*")
    if keys:
        pipe.delete(*keys)
    await pipe.execute()
    
    # Publish event for any subscribers
    await redis.publish("cache:invalidated", json.dumps({
        "entity": "product",
        "id": product_id,
        "timestamp": datetime.utcnow().isoformat()
    }))
```

---

## 11. Security Strategy

### Threat Model & Mitigations

```
┌──────────────────┬────────────────────────┬──────────────────────────────┐
│ Threat           │ Impact                 │ Mitigation                   │
├──────────────────┼────────────────────────┼──────────────────────────────┤
│ Brute force auth │ Account takeover       │ - 5 attempts/15min lockout   │
│                  │                        │ - CAPTCHA on repeated fails  │
│                  │                        │ - Argon2id password hashing  │
├──────────────────┼────────────────────────┼──────────────────────────────┤
│ JWT theft        │ Session hijacking      │ - Short-lived access tokens  │
│                  │                        │ - httpOnly refresh cookie    │
│                  │                        │ - Token rotation on refresh  │
│                  │                        │ - RS256 (asymmetric)         │
├──────────────────┼────────────────────────┼──────────────────────────────┤
│ SQL Injection    │ Data breach            │ - SQLAlchemy ORM only        │
│                  │                        │ - Parameterized queries      │
│                  │                        │ - Pydantic input validation  │
├──────────────────┼────────────────────────┼──────────────────────────────┤
│ API scraping     │ Data theft/cost        │ - Per-user rate limits       │
│                  │                        │ - Plan-based quotas          │
│                  │                        │ - Fingerprinting + blocking  │
├──────────────────┼────────────────────────┼──────────────────────────────┤
│ SSRF             │ Internal network access│ - Validate all user URLs     │
│                  │                        │ - Allowlist of crawl targets │
│                  │                        │ - Network policy in k8s      │
├──────────────────┼────────────────────────┼──────────────────────────────┤
│ Secret leakage   │ Full system compromise │ - Vault (HashiCorp) / Replit │
│                  │                        │ - No secrets in source code  │
│                  │                        │ - Env var injection at runtime│
├──────────────────┼────────────────────────┼──────────────────────────────┤
│ XSS              │ Session theft          │ - Next.js CSP headers        │
│                  │                        │ - DOMPurify for user content │
│                  │                        │ - SameSite cookie policy     │
├──────────────────┼────────────────────────┼──────────────────────────────┤
│ CORS abuse       │ Cross-origin requests  │ - Strict CORS allowlist      │
│                  │                        │ - Origin validation          │
└──────────────────┴────────────────────────┴──────────────────────────────┘
```

### Security Headers (Nginx)

```nginx
add_header Strict-Transport-Security  "max-age=63072000; includeSubDomains; preload" always;
add_header X-Frame-Options            "DENY" always;
add_header X-Content-Type-Options     "nosniff" always;
add_header Referrer-Policy            "strict-origin-when-cross-origin" always;
add_header Permissions-Policy         "camera=(), microphone=(), geolocation=()" always;
add_header Content-Security-Policy    "default-src 'self'; script-src 'self' 'nonce-{nonce}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://api.productintel.ai;" always;
```

### Data Encryption

```
At Rest:
  - PostgreSQL: Transparent Data Encryption (TDE) via pgcrypto
  - Sensitive columns (PII): encrypted at application layer (AES-256-GCM)
  - Cloudflare R2: Server-side encryption enabled
  - Redis: AUTH + TLS required

In Transit:
  - TLS 1.3 minimum everywhere
  - Internal service communication: mTLS (Kubernetes service mesh)
  - No HTTP anywhere in production
```

---

## 12. Deployment Strategy

### Docker Compose (Development)

```yaml
# docker-compose.yml
version: "3.9"
services:
  postgres:
    image: timescale/timescaledb:latest-pg16
    volumes: [postgres_data:/var/lib/postgresql/data]
    environment:
      POSTGRES_DB: productintel
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}

  redis:
    image: redis:7-alpine
    command: redis-server --requirepass ${REDIS_PASSWORD}
    volumes: [redis_data:/data]

  elasticsearch:
    image: elasticsearch:8.13.0
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=true

  api:
    build: ./services/api
    depends_on: [postgres, redis]
    environment:
      DATABASE_URL: postgresql+asyncpg://${DB_USER}:${DB_PASSWORD}@postgres/productintel
      REDIS_URL: redis://:${REDIS_PASSWORD}@redis:6379/0
    ports: ["8000:8000"]

  ai:
    build: ./services/ai
    depends_on: [redis]
    environment:
      GEMINI_API_KEY: ${GEMINI_API_KEY}
      REDIS_URL: redis://:${REDIS_PASSWORD}@redis:6379/1
    ports: ["8001:8001"]

  crawler:
    build: ./services/crawler
    depends_on: [postgres, redis]
    ports: ["8002:8002"]

  celery-worker:
    build: ./services/api
    command: celery -A app.queue.client worker -Q high_priority,crawl_queue,scoring_queue,low_priority -c 8
    depends_on: [redis, postgres]

  celery-beat:
    build: ./services/api
    command: celery -A app.queue.client beat --scheduler redbeat.RedBeatScheduler
    depends_on: [redis]

  web:
    build: ./apps/web
    ports: ["3000:3000"]
    environment:
      NEXT_PUBLIC_API_URL: http://api:8000
      NEXTAUTH_URL: http://localhost:3000
      NEXTAUTH_SECRET: ${NEXTAUTH_SECRET}

  nginx:
    image: nginx:alpine
    ports: ["80:80", "443:443"]
    volumes:
      - ./infrastructure/nginx:/etc/nginx/conf.d
      - ./certs:/etc/ssl/certs
    depends_on: [api, web]
```

### Kubernetes Production Layout

```yaml
# Production namespaces
namespaces:
  - productintel-core      # api, ai, crawler services
  - productintel-data      # postgres, redis, elasticsearch
  - productintel-web       # Next.js frontend
  - productintel-workers   # Celery workers
  - productintel-ingress   # Nginx ingress controller
  - monitoring             # Prometheus, Grafana, Loki

# Key k8s resources per service
api-service:
  Deployment:    3 replicas minimum, HPA up to 20
  Service:       ClusterIP
  PodDisruptionBudget: minAvailable: 2
  Resources:     requests: 0.5 CPU / 512Mi | limits: 2 CPU / 2Gi
  LivenessProbe: GET /v1/healthz
  ReadinessProbe: GET /v1/healthz

celery-workers:
  Deployment:    5 replicas, HPA based on queue depth
  KEDA ScaledObject: scale on Redis list length
```

### CI/CD Pipeline (GitHub Actions)

```
Push to feature branch:
  ├── Lint (ruff, eslint)
  ├── Type check (mypy, tsc)
  └── Unit tests

Push to main:
  ├── All above
  ├── Integration tests (Docker Compose)
  ├── Security scan (Snyk, Trivy)
  ├── Build Docker images
  ├── Push to registry (ghcr.io)
  └── Deploy to staging (auto)

Tag vX.Y.Z:
  ├── All above
  ├── E2E tests against staging
  ├── Performance tests (k6)
  └── Deploy to production (manual approval)
```

---

## 13. Scaling Strategy

### Horizontal Scaling

```
Service          | Min | Max | Scale Trigger
─────────────────┼─────┼─────┼──────────────────────────────
API Service      │  3  │  20 │ CPU > 70% for 2 minutes
AI Service       │  2  │  10 │ Request queue depth > 50
Crawler Service  │  2  │  8  │ Queue depth > 200
Celery Workers   │  5  │  30 │ Queue depth (KEDA, Redis)
Next.js Web      │  2  │  10 │ CPU > 70%
```

### Database Scaling

```
PostgreSQL:
  Primary:        1x large instance (writes)
  Read Replicas:  2x medium instances (read-heavy queries)
  Connection:     PgBouncer pooler (pool_mode=transaction)
  Partitioning:   product_metrics_history by month (TimescaleDB auto)
  Archiving:      Data > 2 years → cold storage (S3)

Redis:
  Mode:           Redis Cluster (3 masters, 3 replicas)
  Sharding:       Automatic by key hash slot
  Persistence:    AOF + RDB snapshots to S3

Elasticsearch:
  Cluster:        3-node (all master-eligible)
  Shards:         5 primary, 1 replica per index
  Index lifecycle: Hot (0-7d) → Warm (7-30d) → Cold (30d+)
```

### CDN & Edge

```
Cloudflare:
  - Static assets: 1-year cache (immutable hashes)
  - API responses: Edge cache with cache tags for invalidation
  - Images from R2: Cloudflare Image Resizing on demand
  - DDoS protection: Always-on (Cloudflare Magic Transit)
  - Bot management: JavaScript challenge for suspicious traffic

Next.js:
  - ISR (Incremental Static Regeneration) for marketing pages
  - RSC streaming for authenticated dashboard pages
  - Route segment caching: product pages 60s
```

### Observability Stack

```
Metrics:    Prometheus + Grafana
Logs:       Loki + Grafana (structured JSON logs from all services)
Traces:     OpenTelemetry → Tempo (distributed tracing)
Errors:     Sentry (both Next.js and FastAPI)
Uptime:     Checkly (synthetic monitoring, user-flow tests every 5m)
Alerts:     PagerDuty integration via Alertmanager

Key Dashboards:
  - API latency p50/p95/p99 per endpoint
  - Error rate by service
  - Queue depth over time (per queue)
  - Active users & feature usage
  - AI service cost per request (Gemini token tracking)
  - Crawler success rate & freshness
  - Revenue metrics (MRR, churn, conversion)
```

---

## Summary: Technology Choices

| Concern | Choice | Reason |
|---------|--------|--------|
| Frontend framework | Next.js 15 | App Router, RSC, ISR |
| Mobile | Expo (React Native) | Cross-platform, fast iteration |
| API framework | FastAPI | Async, typed, Pydantic |
| ORM | SQLAlchemy 2.0 (async) | Async-native, typed |
| Database | PostgreSQL 16 + TimescaleDB | ACID, time-series, FTS |
| Cache / Queue broker | Redis 7 | Versatile, fast, mature |
| Search | Elasticsearch 8 | Full-text + vector search |
| File storage | Cloudflare R2 | S3-compatible, zero egress |
| Styling | Tailwind CSS + Shadcn | Utility-first, accessible |
| AI chat | Gemini 3 Flash Preview | Speed + multimodal |
| AI scoring | XGBoost + LightGBM | Tabular data, interpretable |
| Payments | Stripe | Best-in-class SaaS billing |
| Auth | JWT (RS256) + NextAuth | Industry standard |
| Task queue | Celery + Redis Beat | Mature, battle-tested |
| Container | Docker + Docker Compose | Dev/prod parity |
| Orchestration | Kubernetes | Industry standard at scale |
| CI/CD | GitHub Actions | Integrated, free tier |
| Monitoring | Prometheus + Grafana + Loki | Open source, powerful |
| CDN | Cloudflare | Global, DDoS protection |
