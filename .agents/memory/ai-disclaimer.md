---
name: AI disclaimer component
description: Where and how AI-estimated data disclaimers are shown across the mobile app.
---

`artifacts/mobile/components/AIDisclaimerNote.tsx` is a shared component with two variants:
- `inline` — small single-line note (icon + "AI-estimated · not guaranteed market data")
- `banner` — bordered box with fuller disclaimer text, used before AI-heavy sections

Placed on:
- `ProductCard.tsx` — inline in the card footer (above sparkline/save row)
- `product/[id].tsx` — banner in AI Recommendation section; inline in Performance Metrics header
- `app/(tabs)/index.tsx` — inline below the stats row
- `app/(tabs)/intel.tsx` — banner at the top of the Market Overview section
- `app/(tabs)/ads.tsx` — inline in the screen header

**Why:** Gemini returns AI-estimated market data (orders, revenue, margins, ad spend) that is not sourced from real market feeds. Users need to see this before acting on the numbers.

**How to apply:** Any new screen that displays AI-generated numeric metrics should include an AIDisclaimerNote. Use `banner` for section intros, `inline` for compact contexts.
