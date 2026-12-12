# YoSell — Chat. Order. Verified. Delivered.

> Built for **Zura Hack: Beta Edition** (Dec 2026)  
> Turn chaotic WhatsApp & Instagram DMs into structured orders, server-verified Naira bank transfers, multi-branch inventory locks, tamper-proof QR receipts, and PIN-protected rider deliveries.

---

## The Real-World Problem

Millions of African merchants sell via WhatsApp and Instagram DMs—and get wrecked by **four daily friction points**:
1. **Fake Transfer Alert & Edited Receipt Scams:** Scammers edit OPay/bank transfer screenshots and rush riders out before bank SMS delays resolve.
2. **Messy English & Pidgin DMs:** *"Abeg I want 2 black joggers XL to Lekki"* requires manual quoting, stock checking across branches, and delivery-fee calculation.
3. **Oversold Inventory Across Branches:** Staff at Lekki, Ikeja, and Abuja sell the same last unit simultaneously.
4. **Disputed Deliveries:** Buyers claim packages weren't delivered or riders hand off to the wrong recipient.

---

## How YoSell Solves It

1. **Pidgin & English Chat-to-Cart Engine (`server/orderParser.ts`):** Understands casual buyer DMs, resolves products/variants/quantities, selects the nearest stocked branch (`Lekki Phase 1`, `Ikeja City Mall`, `Wuse II Abuja`), reserves stock, and generates a dedicated 10-digit virtual bank account per order.
2. **Zero-Trust Server Webhook Gate (`server/payments.ts`):** Rejects screenshot claims in chat. Only settles orders when **Paystack (`x-paystack-signature`)** or **Monnify (`monnify-signature`)** HMAC-SHA512 webhooks pass `crypto.timingSafeEqual` AND match the exact Naira total (underpayments and forged signatures are blocked and logged in `webhook_events`).
3. **Cryptographic QR Receipts (`HMAC-SHA256`) + 4-Digit Delivery PIN:** Every settled order mints a public verifiable receipt (`/receipt/:code`) with a scannable QR code and an anti-tamper verifier, plus a 4-digit PIN required to close rider dispatch.
4. **Full Merchant Console (`/dashboard`) + Public Storefront (`/store/zuri-lagos`):** Real-time revenue analytics, multi-branch stock management, order dispatch, webhook security audit log, and **1-Tap Human Takeover** to pause the AI bot in any thread.

---

## Quickstart (One Command)

### Prerequisites
- **Node.js v22+** (uses Node's built-in `node:sqlite`, zero C++ native build tools required)

### Run Locally

```bash
npm install
npm run dev
```

- **Frontend (Vite):** `http://localhost:5173`
- **Backend API (Express + SQLite):** `http://localhost:4000`

### Production Build & Run

```bash
npm run build
npm start
```

### Run Automated Tests (Unit + E2E + 20x WhatsApp Stress Suite)

```bash
npm test
```

Individual suites:
- `npm run test:unit` — Pidgin/English NLP, interactive list/button flows, screenshot shield, Meta `X-Hub-Signature-256`, Paystack/Monnify HMAC-SHA512, receipt HMAC-SHA256
- `npm run test:e2e` — Full REST + webhook + PIN lifecycle checks
- `npm run test:stress` — 20 consecutive signed WhatsApp Cloud API full-lifecycle iterations + exact 3-branch stock conservation checks

---

## Running Live End-to-End on Real WhatsApp (Zero Sandbox Needed!)

### Recommended — Direct Real WhatsApp Link (10 Seconds, Zero API Keys)
1. Start YoSell (`npm run dev` or `npm start`) and open **Merchant Console** (`/dashboard`) → **Connect WhatsApp** (or **Security & Settings**).
2. Click **Generate WhatsApp QR Code** and scan it with your phone (**WhatsApp → Settings → Linked Devices → Link a Device**), **OR** enter your WhatsApp phone number (`234809...`) to get an **8-Digit Pairing Code**.
3. Once connected (**LIVE ON REAL WHATSAPP**), text your linked WhatsApp number from any buyer phone:
   - `"Show me what you sell"` → numbered catalog (`1`–`8`) → reply `"2"` → reply `"A"` (Lekki) → instant virtual transfer account!
   - `"Abeg I want 2 black joggers XL to Lekki"` → instant structured order!
   - Send any bank transfer screenshot image → **Screenshot Shield** blocks it immediately!
   - When Paystack/Monnify (or Console webhook verify) settles the order, YoSell automatically sends a **real scannable PNG QR receipt image** + **4-digit Delivery PIN** straight into the buyer's WhatsApp chat!

### Alternative Production Webhook Options
- **Twilio WhatsApp Sandbox:** Set Twilio's webhook (`POST`) to `https://<your-domain>/api/webhooks/twilio-whatsapp` and add `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` in `.env`.
- **Meta WhatsApp Cloud API v22.0:** Fill `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, and `PUBLIC_BASE_URL` in `.env`, and point Meta Webhooks to `GET/POST https://<your-domain>/api/webhooks/whatsapp`.

### One-Click Cloud Deploy (Render / Docker)
Includes [Dockerfile](Dockerfile) and [render.yaml](render.yaml) with persistent `/app/data` SQLite storage.

---

## Key Routes & Endpoints

- `/` — Product landing page & architecture showcase
- `/demo` — **Interactive Live Sandbox** (WhatsApp buyer phone ↔ real-time Merchant Ops & Webhook Simulator)
- `/dashboard` — Merchant Console (KPIs, Orders & PIN Dispatch, Inbox & Human Takeover, Multi-Branch Catalog, Webhook Security Audit)
- `/store/zuri-lagos` — Mobile-first Public Storefront with cart & instant virtual-account checkout
- `/receipt/YS-8401` — Public Cryptographic QR Receipt & interactive Anti-Tamper Check
- `POST /api/webhooks/paystack` & `POST /api/webhooks/monnify` — Production HMAC-SHA512 payment webhooks
- `GET/POST /api/webhooks/whatsapp` — WhatsApp Cloud API verification & inbound message handler

---

## 2-Minute X Demo Script (`#zurahack` `@zura_hack`)

1. Open `/demo`: tap *"Abeg I want 2 black joggers XL to Lekki Phase 1"* → watch YoSell lock Lekki stock and mint a dedicated Moniepoint virtual account.
2. Tap *"I don pay via OPay oh, see my alert!"* → watch YoSell refuse unverified chat claims.
3. Click **Simulate Fake Alert / Forged Signature** → blocked with `401` in the Webhook Audit Feed.
4. Click **Simulate Verified Transfer (HMAC-SHA512)** → order settles instantly, Lekki stock drops by 2, and QR Receipt + 4-digit Delivery PIN unlock inside the WhatsApp chat.
5. Open `/receipt/...` and click **Test Anti-Tamper Check** → watch the cryptographic seal catch a ₦50,000 fake receipt edit immediately.
