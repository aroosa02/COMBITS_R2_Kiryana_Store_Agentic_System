# Kiryana Order Agent — Frontend Design Spec, Component Inventory & API Contract

## 1. Design Tokens (CSS Variables)

All tokens live in `src/styles/kiryana-tokens.css` (light-first, WCAG AA verified).

| Token | Value | Role / Contrast Note |
|---|---|---|
| `--k-bg` | `#FFF8EC` | Warm cream page background |
| `--k-surface` | `#FFFDF8` | Off-white elevated cards & panels |
| `--k-surface-muted` | `#F7EFE1` | Subtle inset containers & chat composer |
| `--k-primary` | `#F4A21E` | Warm amber primary buttons & active indicators |
| `--k-primary-hover` | `#E08E0B` | Amber hover/pressed state |
| `--k-ink` | `#3B2A1A` | Deep warm brown primary text (**9.8:1** on `#FFFDF8`, **4.9:1+** on `#F4A21E` amber!) |
| `--k-ink-muted` | `#6E5A47` | Secondary text (**5.8:1** on `#FFF8EC`) |
| `--k-sage-bg` / `--k-sage-fg` | `#E4F2E7` / `#1D5B31` | In stock / Delivered / Approved (**7.4:1**) |
| `--k-peach-bg` / `--k-peach-fg` | `#FFE8DC` / `#8F3214` | Needs your decision / Attention (**6.4:1**) |
| `--k-butter-bg` / `--k-butter-fg` | `#FFF0C2` / `#6E4B00` | Pending / Needs clarification / Changed (**7.1:1**) |
| `--k-blue-bg` / `--k-blue-fg` | `#E3F0FC` / `#184B7A` | Info / Packed / Delivered status (**7.8:1**) |
| `--k-red-bg` / `--k-red-fg` | `#FDE4E1` / `#9A1F18` | Danger / Out of stock / Blocked / Removed (**6.8:1**) |
| `--k-border` | `#EADBC8` | Warm hairline card borders |
| `--k-radius-card` | `20px` | Cards (16–24px range) |
| `--k-radius-pill` | `9999px` | Pill buttons & badges |
| `--k-shadow` | `0 8px 24px -8px rgba(59, 42, 26, 0.08)` | Soft tactile elevation |
| `--k-font-display` | `Fredoka`, `Plus Jakarta Sans`, sans-serif | Chunky rounded display headings |
| `--k-font-sans` | `Plus Jakarta Sans`, system-ui, sans-serif | Readable 16px+ body, 18px+ money |
| `--k-font-urdu` | `Noto Nastaliq Urdu`, `Noto Naskh Arabic`, serif | Urdu script with `line-height: 1.9` |

---

## 2. Component Inventory (`src/components/kiryana/`)

1. **`Button`**: Variants `primary | secondary | sage | peach | danger | ghost`, sizes `md (min 48px) | lg (54px)`, supports `loading`, `icon`, bilingual label, visible focus ring.
2. **`Card`**: Tactile off-white/pastel surface (`20px` radius), optional pastel `tone` (`default | sage | peach | butter | blue`), padding scale.
3. **`StatTile`**: Pastel dashboard KPI card with icon badge, large numeric figure (`18px–28px` tabular-nums), label, and optional subtext.
4. **`StatusBadge`**: Icon + text label pill (`New / نیا`, `Needs clarification / وضاحت درکار`, `Packed / پیک ہو گیا`, `Delivered / پہنچ گیا`, `Out of stock / ختم`, `Changed / تبدیل`, `Removed / ہٹایا گیا`) — never color alone.
5. **`ChatBubble`**: Customer (right/amber-cream) vs Shop Bot (left/off-white) bubble; renders voice-note waveform + transcript underneath, photo thumbnail + side-by-side extracted list with confidence (`High / Check this`), or plain text.
6. **`OrderLineItem`**: Displays SKU, bilingual name, quantity + normalized unit, unit price (`Rs`), line total, bulk tier badge, and confidence pill (`High` >= 0.85, `Check this` < 0.85).
7. **`DiffLine`**: Renders `v2` invoice line changes with explicit label + color + strikethrough on removed items (`Changed / تبدیل`, `Added / نیا`, `Removed / ہٹایا گیا`).
8. **`DecisionCard`**: Peach-tinted `"Needs Your Decision"` card showing customer phone/name, plain-language reason, key numbers (`Rs` / qty), original message/media preview, and three big 48px+ buttons: `[Approve]`, `[Correct]` (inline SKU/qty override with `"Saved, I will remember this"` feedback), `[Reject]`.
9. **`OrderTimeline`**: 4-step commerce progress tracker (`Confirmed -> Packed -> Out / Ready -> Delivered`) with timestamps and packed-lock state.
10. **`Toast`**: `aria-live="polite"` transient confirmation banner (e.g., `"Saved, I will remember this"`, `"Copied WhatsApp confirmation"`).
11. **`EmptyState`**: Friendly illustration/icon, plain bilingual hint, and clear CTA button (never blank screens).
12. **`Skeleton`**: Shimmering cream placeholder blocks for loading states (`prefers-reduced-motion` respected).
13. **`LanguageToggle` & `AccessibilityBar`**: Always-visible `EN / اردو` toggle (switches `dir="rtl"` and `lang="ur"`), `Large Text` (`A+`) toggle, and quick navigation.
14. **`BottomTabBar` & `OwnerShell`**: Desktop pastel sidebar (`icon + label`) collapsing to a 5-item mobile bottom tab bar (`min 48x48px` targets, `8px` gaps) on `< 640px`.

---

## 3. Screens & States (Priority Order)

1. **`/chat` — Customer WhatsApp Simulator (Mobile-First):**
   - **11-Digit WhatsApp Validation:** Validates Pakistani mobile input (`11 digits` starting with `03`, e.g., `03005550192`, normalizing `+92-3XX-XXXXXXX` -> `03XXXXXXXXX`) and verifies WhatsApp registration status (`POST /api/chat/validate-phone` / backend check); rejects invalid length or non-WhatsApp numbers with a clear bilingual error banner.
   - **States:** Empty (illustrated welcome + quick hint), Loading (`"Understanding your voice note..."` / `"Reading your photo..."`), Error (friendly retry preserving message), Success (one-question-at-a-time buttons, substitute diff card, sanity/duplicate cards, `v1`/`v2` diff invoice card, order timeline, PDF download, WhatsApp copy).
2. **`/owner` — Owner Dashboard Home:**
   - **Top:** Greeting with shopkeeper avatar, search input, notification bell count, `EN / اردو` + `A+` toggles.
   - **Hero Priority:** `"Needs Your Decision"` peach panel with 1-tap `[Approve] [Correct] [Reject]`.
   - **KPIs:** 4 pastel stat tiles (Orders today, Sales today `Rs`, Low-stock items, Credit outstanding).
   - **Orders Board:** 4 columns on desktop / swipeable tabs on mobile (`New`, `Needs clarification`, `Packed`, `Delivered`) with 2.5s live polling and 1-tap `Mark Packed` / `Mark Delivered`.
   - **Low-Stock Alerts + Daily Summary Charts:** Accessible SVG bar chart & donut chart with full numeric text/table alternatives.
3. **`/owner/orders/[id]` — Order Detail & Highlighted `v1`/`v2` Invoice:**
   - Line-by-line breakdown, `v1` vs `v2` version switcher with `DiffLine`, packed-lock warning banner, English/Urdu PDF download button, and WhatsApp confirmation preview + copy.
4. **`/owner/customers` — Customer Memory & Credit Profiles:**
   - Credit limit vs balance progress bar, customer type (`Household` / `Wholesale`), usual brands/items, past orders, and `"Send usual"` / quick open in `/chat`.
5. **`/owner/stock` — Stock, Pricing & Data Import:**
   - Live SKU inventory table/cards with bulk rules, inline price/stock edit (`PATCH /api/products/{sku}`), CSV/JSON import (`POST /api/admin/import`), message batch replay (`POST /api/admin/replay`), and safe typed-confirmation Reset (`POST /api/admin/reset`).
6. **`/owner/exports` — Outputs & Reports:**
   - 4 large cards: Order PDF Invoice (EN/UR), WhatsApp Confirmation Preview, Stock Sheet CSV, Daily Sales & Credit Ledger CSV, each showing last-generated timestamp and download trigger.
7. **`/owner/trace` — Judge Traceability Inspector:**
   - Filterable per-message timeline showing pipeline stages, extracted JSON (collapsible monospace), confidence scores, risk flags with compared values, model IDs, real token counts, and latencies.
8. **`/demo` — Live Demo Split View:**
   - Side-by-side Customer `/chat` + Owner `/owner` view with hero banner for the 3-minute live demo.

---

## 4. FastAPI Contract Expected by Frontend (`/api/*` -> `http://localhost:8000/*`)

`next.config.ts` already rewrites `/api/:path*` to `http://localhost:8000/:path*`.

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | `GET` | Backend health (`{db, stt, vision, llm}`) |
| `/api/auth/login` | `POST` | `{pin}` -> `{token, expires_at}` |
| `/api/chat/validate-phone` | `POST` | `{phone}` -> `{valid_11_digit: bool, normalized_phone: str, has_whatsapp: bool, message_en: str, message_ur: str, customer?: CustomerSummary}` |
| `/api/chat/messages` | `POST` | `multipart/form-data` (`phone`, `text?`, `audio?`, `image?`, `client_id?`) -> `MessageResult` |
| `/api/chat/{phone}/messages` | `GET` | `?after_id=` -> `{messages[], customer?, active_order?}` |
| `/api/decisions` | `GET` | `?status=pending` -> `DecisionOut[]` |
| `/api/decisions/{id}/resolve` | `POST` | `{action: "approve"|"reject"|"correct"|"reply", line_id?, sku?, quantity?, unit?, learn_scope?, text?}` |
| `/api/orders` | `GET` | `?status=&date=` -> `OrderOut[]` |
| `/api/orders/{id}` | `GET` | Order detail + `lines[]` + `versions[]` + `diff` |
| `/api/orders/{id}/status` | `POST` | `{status: "packed"|"delivered"|"cancelled"}` |
| `/api/orders/{id}/invoice.pdf` | `GET` | `?version=&lang=en|ur|bilingual` -> PDF binary |
| `/api/customers` | `GET` | `?q=` -> `CustomerSummary[]` |
| `/api/customers/{id}` | `GET` | Profile, credit ledger, past orders, usual items |
| `/api/products` | `GET` | `?low_only=` -> `Product[]` |
| `/api/products/{sku}` | `PATCH` | Update `price`, `bulk_min`, `bulk_price`, `stock`, `reorder_level` |
| `/api/summary/daily` | `GET` | `?date=` -> `{orders_today, sales_today, low_stock_count, credit_outstanding, hourly_sales[], top_items[], cash_total, credit_total}` |
| `/api/exports/stock.csv` | `GET` | UTF-8 BOM CSV |
| `/api/exports/sales.csv` | `GET` | UTF-8 BOM CSV |
| `/api/exports/ledger.csv` | `GET` | UTF-8 BOM CSV |
| `/api/trace` | `GET` | `?phone=&limit=` -> `TraceRecord[]` (steps, JSON, flags, model, tokens_in, tokens_out, ms) |
| `/api/admin/import` | `POST` | `multipart/form-data` (`catalog?`, `customers?`, `history?`, `dry_run?`) |
| `/api/admin/replay` | `POST` | `multipart/form-data` (`messages_file`, `media?`) |
| `/api/admin/reset` | `POST` | `{confirm: "RESET"}` |
