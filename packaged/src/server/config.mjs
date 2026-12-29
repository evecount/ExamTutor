// Configuration. Values come from environment variables only; no secret
// values live in code. See .env.example for the names.

export const DEFAULTS = Object.freeze({
  amountCents: 500,
  currency: 'usd',
  checkoutSessionTtlMs: 31 * 60 * 1000, // Stripe requires >= 30 minutes
  webhookToleranceSec: 300,
  maxBodyBytes: 48 * 1024,
  maxWebhookBodyBytes: 512 * 1024,
  trustProxy: false,
  successPath: '/success.html',
  cancelPath: '/?checkout=cancelled',
  rateLimits: Object.freeze({
    preview: Object.freeze({ limit: 6, windowMs: 10 * 60 * 1000 }),
    previewAi: Object.freeze({ limit: 40, windowMs: 10 * 60 * 1000 }),
    checkout: Object.freeze({ limit: 10, windowMs: 10 * 60 * 1000 }),
    download: Object.freeze({ limit: 30, windowMs: 10 * 60 * 1000 }),
  }),
});

function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function configFromEnv(env = process.env) {
  return {
    ...DEFAULTS,
    stripeSecretKey: env.STRIPE_SECRET_KEY || '',
    stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET || '',
    priceExamTutor: env.STRIPE_PRICE_EXAMTUTOR || '',
    amountCents: positiveInt(env.EXAMTUTOR_AMOUNT_CENTS, DEFAULTS.amountCents),
    publicBaseUrl: (env.PUBLIC_BASE_URL || '').replace(/\/+$/, ''),
    port: Number(env.PORT || 3000),
    dataFile: env.DATA_FILE || '',
    trustProxy: env.TRUST_PROXY === '1',
    tursoDatabaseUrl: env.TURSO_DATABASE_URL || '',
    tursoAuthToken: env.TURSO_AUTH_TOKEN || '',
    resendApiKey: env.RESEND_API_KEY || '',
    emailFrom: env.EMAIL_FROM || '',
    downloadLinkSecret: env.DOWNLOAD_LINK_SECRET || '',
    quizAiApiKey: env.QUIZ_AI_API_KEY || '',
    quizAiModel: env.QUIZ_AI_MODEL || 'gemini-3.5-flash-lite',
    quizAiBaseUrl: env.QUIZ_AI_BASE_URL || '',
  };
}

// Names (never values) of the env vars checkout needs but does not have.
export function missingStripeEnv(config) {
  const missing = [];
  if (!config.stripeSecretKey) missing.push('STRIPE_SECRET_KEY');
  if (!config.stripeWebhookSecret) missing.push('STRIPE_WEBHOOK_SECRET');
  if (!config.priceExamTutor) missing.push('STRIPE_PRICE_EXAMTUTOR');
  if (!config.publicBaseUrl) missing.push('PUBLIC_BASE_URL');
  return missing;
}
