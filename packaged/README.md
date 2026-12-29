# ExamTutor (packaged), local build

One-time Eve Count product: an adult student or teacher pastes or uploads
their own notes, taps **Quiz me**, and gets a printable quiz-card pack of
about 20 questions. Each card has an answer and a short rationale grounded
in those notes. Price is US$5 one-time. No accounts, no sharing, no
subscription.

**Not launched.** No deploy, no public push, no live webhook.

The original Next.js ExamTutor app stays at the repository root, untouched.

## Run locally

Node 24, zero npm dependencies, nothing to install.

```sh
cd packaged
npm test          # core + server + integration
npm start         # http://localhost:3000, preview works, checkout 503s
                  # clearly until Stripe env vars are set (names in .env.example)
```

Set `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` for persistent orders, or
`DATA_FILE` for a local JSON store. Without either, orders are in memory
only. Download email is skipped until `RESEND_API_KEY`, `EMAIL_FROM` and
`DOWNLOAD_LINK_SECRET` are set.

## Shape

- `src/core/` note caps, exam-dump refusal, AI-backed quiz-card generation,
  quality checks, printable HTML. Server-side only.
- `src/server/ai.mjs` capped Gemini adapter. Tests stub the model.
- `src/server/` one Node service: static frontend, `/api/preview`,
  `/api/checkout`, signature-verified `/api/stripe/webhook`, token-gated
  `/api/pack` and `/api/pack.html`, HMAC-signed `/api/download`.
- `public/` paste/upload notes, own-notes and adult confirmation, free
  preview of two cards, paid pack, print stylesheet.
- `docs/` STRIPE_LAYER, HOSTING.

## Render

Set the Render **root directory** to `packaged`. Start command: `npm start`.
Node 24. No build step.

## Cost

A paid order uses one unpaid preview call (2 cards) and one paid pack call
(about 20 cards). With Gemini 3.5 Flash-Lite list prices of US$0.30 / US$2.50
per million input/output tokens, and caps of 12,000 note characters plus
3,500 output tokens, the worst-case model cost is about **US$0.015 per
order**. Hosting target is Render free tier, Turso free tier, and Resend
free tier.

Preview is rate-limited to 6 requests per IP per 10 minutes, plus a process
cap of 40 unpaid model calls per 10 minutes. Checkout does not generate the
full pack. If `QUIZ_AI_API_KEY` is unset, preview and checkout return 503.
There is no template-card fallback.

## Caps and guardrails

- Notes: 600 to 12,000 characters.
- Buyer must confirm the notes are their own and that they are an adult.
- Exam dumps and published papers are refused.
- Notes need at least 12 distinct sentences. Thin notes are refused before
  checkout; the pack is not padded with filler.
- Every kept card must be non-empty, unique, well-formed, cite a supporting
  excerpt from the notes, and must not give the answer away in the question.
- Unpaid preview is rate-limited and returns two questions only.

Refund wording is an owner placeholder. This pass does not invent a policy.
