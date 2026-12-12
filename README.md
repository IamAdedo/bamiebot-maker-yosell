# YoSell — From Hello to Paid in Seconds

> **Live Production App:** https://yosell.bamietech.com.ng  
> **Built for Zura Hack: Beta Edition (Dec 2026)** · Tracks: **Fintech & Payments** · **AI & Agents**  
> **The WhatsApp Social Commerce OS for African Merchants:** turn chaotic English & Pidgin DMs into structured orders, HMAC-SHA512 verified Naira bank transfers, multi-branch stock locks, tamper-proof PNG QR receipts, 4-digit Rider Delivery PINs, and automated Hybrid Split-Fee payouts.

---

## Live Links (Judge Quick Access)

| Surface | Live URL |
|---|---|
| **Landing Page** | https://yosell.bamietech.com.ng |
| **Verified Stores Directory** | https://yosell.bamietech.com.ng/stores |
| **Hybrid Pricing & Naira Calculator** | https://yosell.bamietech.com.ng/pricing |
| **Merchant Signup → 5-Step Onboarding** | https://yosell.bamietech.com.ng/signup |
| **Merchant Sign In** | https://yosell.bamietech.com.ng/login |
| **Merchant Console** | https://yosell.bamietech.com.ng/dashboard |
| **Public Storefront Example** | https://yosell.bamietech.com.ng/store/zuri-lagos |
| **Cryptographic QR Receipt & Anti-Tamper** | https://yosell.bamietech.com.ng/receipt/YS-8401 |
| **Interactive Sandbox Demo** | https://yosell.bamietech.com.ng/demo |

*Sample Merchant Account on `/login`:* `merchant@zurilagos.com` / `Merchant123!` (or create a brand-new store at `/signup` in 60 seconds).

---

## The Real-World Problem

Millions of Nigerian and African merchants sell via WhatsApp and Instagram DMs—and lose revenue daily to **four painful leaks**:
1. **Fake Bank Alert & Edited OPay Screenshot Scams:** Scammers send photoshopped transfer receipts and pressure staff to dispatch riders before real bank settlement clears.
2. **Messy English & Pidgin DMs:** *"Abeg I want 2 black joggers XL to Lekki"* forces manual quoting, stock checks, and delivery-fee math.
3. **Oversold Multi-Branch Inventory:** Staff in Lekki, Ikeja, and Abuja accidentally sell the same last item twice.
4. **Disputed Rider Handovers:** Buyers claim packages never arrived, or riders hand off items to the wrong person.

---

## How YoSell Solves It (Full Multi-Tenant Business)

1. **Direct Real WhatsApp Bridge (`server/whatsappLive.ts`):** Link any real WhatsApp phone in 10 seconds via **QR Code** or **8-Digit Pairing Code** (no Meta Business approval needed). Also supports **Meta WhatsApp Cloud API v22.0** (`X-Hub-Signature-256`) and **Twilio WhatsApp Sandbox** (TwiML XML).
2. **Pidgin & English Order AI (`server/orderParser.ts`):** Understands casual DMs and numbered `1`–`8` + `A`/`B`/`C` menus, selects the nearest stocked branch with automatic fallback, locks inventory, and mints a dedicated 10-digit virtual bank account per order.
3. **Zero-Trust Screenshot Shield & HMAC-SHA512 Payment Gate (`server/payments.ts`):** Rejects image screenshots and *"I don pay"* chat claims automatically. Orders settle **only** when Paystack (`x-paystack-signature`) or Monnify (`monnify-signature`) HMAC-SHA512 webhooks pass `crypto.timingSafeEqual` for the exact Naira amount (forged signatures → `401`, underpayments → `422`).
4. **Tamper-Proof PNG QR Receipts (`HMAC-SHA256`) + 4-Digit Rider PIN:** Every settled order sends a real scannable PNG QR receipt image directly into the buyer's WhatsApp chat, links to `/receipt/:code`, and enforces a 4-digit buyer PIN before riders can mark orders `DELIVERED`.
5. **Hybrid Split-Fee + SaaS Monetization (`server/pricing.ts`):**
   - **Starter:** ₦0/mo + **1.0%** per verified order (capped at ₦1,500) · 1 branch · 25 SKUs
   - **Growth:** ₦12,500/mo + **0.5%** per verified order (capped at ₦1,000) · 3 branches · 500 SKUs
   - **Scale:** ₦35,000/mo + **0.25%** per verified order (capped at ₦750) · 25 branches · 5,000 SKUs
6. **Multi-Tenant Onboarding, Founder Super-Admin Panel & Supabase Cloud:**
   - 5-step merchant onboarding wizard (`/onboarding`), searchable verified directory (`/stores`), and a role-protected **Founder Super-Admin Panel** (`/admin`) tracking Platform GMV, Split-Fee Revenue, SaaS MRR, merchant verification/suspension, Global Split-Fee Ledger, and Global Fraud Radar.
   - Backed by **Supabase** (Postgres 17 + Row-Level Security + Supabase Auth) with **automatic local SQLite fallback** (`node:sqlite`) so anyone can clone and run locally with zero external keys.

---

## Quickstart (One Command)

### Prerequisites
- **Node.js v22+** (uses Node's built-in `node:sqlite` and `node:crypto.scryptSync` — zero native C++ addons)

### Run Locally

```bash
npm install
npm run dev
```

- **Frontend (Vite + React 19):** `http://localhost:5173`
- **Backend API (Express 5):** `http://localhost:4000`

### Production Build & Run

```bash
npm run build
npm start
```

### Run Automated Verification Suite (53 Checks)

```bash
npm test
```

- **Unit Suite (`npm run test:unit`):** **17/17 checks** — Pidgin/English NLP, numbered `1`–`8` + `A`/`B`/`C` checkout, Screenshot Shield, Meta `X-Hub-Signature-256`, Paystack/Monnify HMAC-SHA512, Receipt HMAC-SHA256, Hybrid Split Fee caps, and `scryptSync` auth.
- **E2E Suite (`npm run test:e2e`):** **16/16 checks** — full REST + webhook + 4-digit PIN lifecycle, Twilio TwiML, signup → 5-step onboarding → `/api/stores`, RBAC (`403` vs `200` on `/api/admin/overview`), and admin merchant governance.
- **WhatsApp Stress Suite (`npm run test:stress`):** **20/20 consecutive** signed WhatsApp Cloud API full-lifecycle iterations with exact 3-branch stock conservation.

---

## Tech Stack & Credits

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS 3, React Router 7, Recharts, Lucide Icons, `Black Ops One` + `Satoshi` + `JetBrains Mono`
- **Backend:** Node.js 24, Express 5, `node:sqlite`, `node:crypto`, `@whiskeysockets/baileys` (real WhatsApp multi-device bridge), `qrcode` (PNG QR receipts)
- **Cloud & Deployment:** Supabase (`@supabase/supabase-js`, Postgres 17 + RLS), Docker + Render (`yosell.bamietech.com.ng`)
