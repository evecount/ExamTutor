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

- `src/core/` note caps, exam-dump refusal, grounded quiz-card generation,
  quality checks, printable HTML. Server-side only. No paid model.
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

Generation is deterministic and does not call an AI model. Expected
per-order model cost: **US$0**. Hosting target is Render free tier, Turso
free tier, and Resend free tier.

## Caps and guardrails

- Notes: 600 to 12,000 characters.
- Buyer must confirm the notes are their own and that they are an adult.
- Exam dumps and published papers are refused.
- Every kept card must be non-empty, unique, well-formed, and grounded in
  the submitted notes.
- Unpaid preview is rate-limited and returns two questions only.

Refund wording is an owner placeholder. This pass does not invent a policy.
