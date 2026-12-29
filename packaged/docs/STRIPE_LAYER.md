# ExamTutor server and Stripe layer

One reusable shape for Eve Count single-use tools: **Checkout Session +
signature-verified webhook + confirmed-payment fulfilment + HMAC-signed
download email + Turso persistence**. One-time payment only.

Node 24 ESM, zero npm dependencies. Stripe, Turso and Resend are called
over HTTP; fetch is injectable, which is how the tests run with no network
and no live keys.

Nothing here has been deployed. No Stripe webhook has been registered and
no real email has been sent. Dashboard steps below are for later, test
mode first, and only with Gwen's go.

## Architecture

```
browser ── POST /api/preview ──────────────► 2 sample questions, rate limited
        ── POST /api/checkout {answers} ───► validate → adult/own-notes gate
                                              → order (US$5)
                                              → Stripe Checkout Session
                                              ◄─ {orderId, amountUsd,
                                                  checkoutUrl, accessToken}
        ── (pays on Stripe's hosted page)
Stripe  ── POST /api/stripe/webhook ───────► verify signature → mark paid
                                              → email HMAC download link
browser ── GET /api/order-status (Bearer) ─► poll until paid
        ── GET /api/pack      (Bearer) ────► full pack, generated server-side
        ── GET /api/pack.html (Bearer) ────► printable HTML
        ── POST /api/retry    (Bearer) ────► rebuild pack after a paid failure
        ── GET /?orderId=&sig=             ► emailed signed link opens the pack
        ── GET /api/download  (?orderId&sig)► printable HTML while paid
```

Rules the code enforces:

- **Paid generation is server-side only.** Notes are stored on the server
  at checkout time. Stripe receives the `orderId` and nothing else about
  the buyer.
- **Confirmation gate before money.** Adults only, own notes only. Failed
  confirmation or exam-dump notes create no order and never call Stripe.
- **One active price.** Checkout uses `STRIPE_PRICE_EXAMTUTOR` at
  `EXAMTUTOR_AMOUNT_CENTS` (default 500, USD). Quantity 1. Promo codes
  stay off. Payment methods are left to the Stripe Dashboard.
- **Webhook trust.** Raw body, HMAC SHA-256, 5-minute tolerance,
  timing-safe compare, idempotent by event id. Grant only when
  `payment_status` is `paid` and amount/currency match the order.
- **Delivery.** After confirmed payment, email an HMAC-signed link. The
  signature is over the order ID only. A full refund turns the link off.
- **Retry.** If pack generation fails after payment, `/api/pack` and
  `/api/retry` can rebuild it without a second charge.
- **AI adapter.** Cards are written by a capped Gemini adapter
  (`QUIZ_AI_API_KEY`, optional `QUIZ_AI_MODEL` / `QUIZ_AI_BASE_URL`).
  Checkout does not generate the full pack. Missing key returns 503.
  Template cards are never sold as a fallback.

## Environment (names only)

See `.env.example`.

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`
- `STRIPE_PRICE_EXAMTUTOR` — US$5 one-time price ID
- `EXAMTUTOR_AMOUNT_CENTS` — must match that price; default 500
- `PUBLIC_BASE_URL`
- `TURSO_DATABASE_URL`
- `TURSO_AUTH_TOKEN`
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `DOWNLOAD_LINK_SECRET`
- `QUIZ_AI_API_KEY`
- `QUIZ_AI_MODEL` (default `gemini-3.5-flash-lite`)
- `QUIZ_AI_BASE_URL` (optional)

Live catalogue IDs already created: product `prod_VtiwepeyAwXncd`, price
`price_1UrvUNJX7P4FcFtYMLkw639u`. Confirm live/test mode before copying IDs
into the host. This coding pass does not create Stripe objects, register a
webhook, or take a payment.

## Honest limits

- Tests use locally signed events and fake Stripe/Resend/Turso.
- Email needs a verified Resend domain (owner step).
- Refund-policy wording is an owner placeholder.
- Not proven against real Stripe or real Resend.
