# VANNI product decisions (locked)

One product. Two engines. One login. Menu follows payment.

## Plans (locked 2026-11-22 — founder: affordable GEO)
- FREE: Home, Billing, Settings. No fake calls, invoices, or gateway-online.
- VOICE_STARTER (₹4,999): **AI Employee** — Calls, Leads, Appointments, industry ops, Knowledge. No AI search. No Meta campaigns.
- VOICE_GROWTH (₹14,999): AI Employee + Campaigns / Meta autodial. No AI search.
- GEO_SHIELD (₹2,999): **Search Assist** — Schema.org + `/llms.txt` shield only. No dialer.
- BUNDLE (₹16,999): Voice Growth AI Employee + GEO Search Assist (save vs ₹17,998 separate).

### Naming (do not blur)
- Voice product = **AI Employee** (receptionist / telecaller that works the phone).
- GEO product = **Search Assist / Shield** (helps AI engines cite the business — not a phone employee).
- Never call GEO an “employee.” Never call Voice a “plugin.”

## Industry
- HEALTHCARE / DENTAL: Doctors roster. Persona Kavya.
- REAL_ESTATE: Plots + site visits. Persona Aditya.
- AGENCY: Clients hub. Persona Priya.
- Never show the other vertical's nav.

## Honesty rules
- No sample call rows when API returns empty.
- No invoice rows without Razorpay.
- Gateway pill = No phone line / Phone line not connected until Exotel is real.
- GEO score and Armed stay blank/off until shield is paid + live.
- Slug only after confirmed Razorpay HMAC (`/api/geo/:slug/activate`).
- WhatsApp status = PENDING when Meta API keys missing (never fake DELIVERED).
- Escalation copy = staff will call back (no live Exotel transfer claim yet).
- Medical 108 path only for healthcare industries.

## UI
- Marketing + console stay light/white. No dark navy product panels.
- Do not drop React UI kits from crazy-ai-stack into vanilla HTML; borrow clarity only.
- Human feel = voice fillers and barge-in, not landing-page animation theater.
- Marketing HTML: edit `build-all-pages.mjs` (+ `generator.mjs`), then `node apps/web/build-all-pages.mjs`.

## Launch order
1. ~~API live~~ — monorepo deploy at **https://vaani-si.vercel.app** (GEO bundle via `scripts/bundle-geo-api.mjs`). Old `vaani-si-web` static site still 404s `/api/*` — point traffic / domain here.
2. Razorpay live (`rzp_live_*`) on this Vercel project + GEO Search Assist onboard at ₹2,999 for first clinic.
3. One Kavya AI Employee call for Punarvaas.
4. Bundle sell (Employee + Search Assist ₹16,999).

## Code-complete as of 2026-11-05 (evening)

### Security / honesty (done)
- `POST /api/voice/turn` + `GET /api/handoffs` require session + org membership.
- GEO kill-switch requires session or `x-vanni-kill-switch` / `GEO_KILL_SWITCH_SECRET`; cannot set `subscriptionStatus`.
- Unpaid GEO audit/status/extract hide embed slug.
- `POST /api/geo/:slug/checkout` creates Razorpay order when keys exist; otherwise honest lead-capture.
- Homepage claim modal opens Razorpay Checkout or “slug still locked” — never fake activate.
- Contact form posts to `POST /api/contact` (logged inquiry; optional founder WhatsApp).
- Footer Privacy / Terms / Telemetry → `/security#privacy|terms|telemetry`.
- Bundle price locked at ₹16,999 (Voice Growth + GEO Search Assist).
- Console WhatsApp slip defaults to PENDING.

### Still needs your secrets (cannot finish in code)
1. `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` (`rzp_live_*`) on Vercel + local `.env`, then redeploy.
2. Optional: `GEO_KILL_SWITCH_SECRET` for agency kill-switch automation.
3. Local already has `SARVAM_API_KEY`. Still need `EXOTEL_*` + `GEMINI_API_KEY` for first live Kavya call.
4. Deploy voice-gateway: `railway login` then from repo root `railway up -y` (see `railway.toml`). Register Meta webhook URL after.
5. Optional: `FOUNDER_WHATSAPP` so `/api/contact` and GEO lead-capture ping you on WhatsApp.

### Founder check
```bash
curl http://127.0.0.1:4000/api/launch/readiness
```
Live snapshot 2026-11-05: Sarvam ✅ · Razorpay ❌ · Exotel ❌ · Gemini ❌ · WhatsApp ❌

### Verify commands
```bash
npx vitest run apps/server/src/__tests__/geo-engine-entitlements.test.ts
npx tsc --noEmit -p apps/server
node apps/web/build-all-pages.mjs
```
