# ExamTutor packaged hosting notes

Nothing in this pass is deployed.

## Render

- Root directory: `packaged`
- Runtime: Node 24
- Start command: `npm start`
- No install or build step is required (zero npm dependencies)
- Health check: `GET /api/health`

Use Turso for orders so a free-tier restart does not lose paid packs.
`DATA_FILE` is single-instance only.

## Secrets

Put real values in the host secret store. Names are in `.env.example`.
Never commit `.env` files.

## Owner steps still open

- Stripe test-mode then live keys, webhook endpoint, and the existing
  US$5 price
- `QUIZ_AI_API_KEY` for the capped Gemini adapter
- Resend domain verification
- Refund policy wording
- Deploy / publish, only with an explicit go
