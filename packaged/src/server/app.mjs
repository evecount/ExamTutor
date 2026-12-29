// ExamTutor packaged server: preview, one-time Stripe Checkout,
// signature-verified webhook, token-gated pack, HMAC-signed download,
// static files. Node built-ins only.
//
// Paid generation happens HERE, server-side, from notes stored at checkout
// time. The browser never receives the full pack without a token whose
// order a verified webhook has marked paid, or a valid signed download
// link. Buyer notes stay on this server; Stripe receives the orderId only.
//
// createApp({ store, stripe, fetchImpl, core, config, now, log })
//   -> (req, res) handler.

import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULTS, missingStripeEnv } from './config.mjs';
import { createMemoryStore } from './store.mjs';
import { createStripeClient, verifyWebhookSignature } from './stripe.mjs';
import { downloadUrl, sendDownloadEmail, verifyDownloadToken } from './email.mjs';
import { missingAiEnv } from './ai.mjs';

const DEFAULT_PUBLIC_DIR = resolve(fileURLToPath(new URL('../../public', import.meta.url)));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

export const sha256Hex = (s) => createHash('sha256').update(s).digest('hex');

function securityHeaders(res, { api }) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', api
    ? "default-src 'none'; frame-ancestors 'none'"
    : "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
}

function sendJson(res, status, body) {
  securityHeaders(res, { api: true });
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

const fail = (res, status, error, message, extra = {}) =>
  sendJson(res, status, { error, message, ...extra });

async function readBody(req, maxBytes) {
  const chunks = [];
  let size = 0;
  let tooLarge = false;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      tooLarge = true;
      chunks.length = 0;
      if (size > maxBytes + 4 * 1024 * 1024) { req.destroy(); break; }
      continue;
    }
    chunks.push(chunk);
  }
  if (tooLarge) {
    const err = new Error('body too large');
    err.code = 'BODY_TOO_LARGE';
    throw err;
  }
  return Buffer.concat(chunks);
}

function sessionEmail(session) {
  const email = session?.customer_details?.email || session?.customer_email || '';
  return typeof email === 'string' && email.includes('@') ? email.trim() : '';
}

export function createApp({
  store = createMemoryStore(), stripe, fetchImpl, core, config = {}, now = () => Date.now(),
  log = console,
} = {}) {
  if (!core) throw new Error('createApp requires an injected core (see src/core/index.mjs)');
  const cfg = { ...DEFAULTS, ...config, rateLimits: { ...DEFAULTS.rateLimits, ...(config.rateLimits ?? {}) } };
  const publicDir = cfg.publicDir ? resolve(cfg.publicDir) : DEFAULT_PUBLIC_DIR;
  let stripeClient = stripe ?? null;
  const getStripe = () => (stripeClient ??= createStripeClient({
    secretKey: cfg.stripeSecretKey,
    ...(fetchImpl ? { fetchImpl } : {}),
  }));

  const buckets = new Map();
  function rateLimited(name, ip) {
    const { limit, windowMs } = cfg.rateLimits[name];
    const key = `${name}:${ip}`;
    const t = now();
    let b = buckets.get(key);
    if (!b || t - b.windowStart >= windowMs) {
      b = { count: 0, windowStart: t };
      buckets.set(key, b);
      if (buckets.size > 10000) {
        for (const [k, v] of buckets) if (t - v.windowStart >= windowMs) buckets.delete(k);
      }
    }
    b.count += 1;
    return b.count > limit;
  }

  const clientIp = (req) => {
    if (cfg.trustProxy) {
      const fwd = req.headers['x-forwarded-for'];
      if (typeof fwd === 'string' && fwd) return fwd.split(',')[0].trim();
    }
    return req.socket?.remoteAddress ?? 'unknown';
  };

  async function readJson(req, res) {
    let raw;
    try {
      raw = await readBody(req, cfg.maxBodyBytes);
    } catch {
      fail(res, 413, 'body_too_large', 'Request body too large.');
      return null;
    }
    try {
      const parsed = JSON.parse(raw.toString('utf8') || '{}');
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
      return parsed;
    } catch {
      fail(res, 400, 'invalid_json', 'Request body must be a JSON object.');
      return null;
    }
  }

  function validateAndScreen(res, input) {
    const result = core.validateAnswers(input?.answers);
    if (!result.ok) {
      fail(res, 400, 'invalid_answers', 'Some answers are missing or invalid.', { errors: result.errors ?? [] });
      return null;
    }
    return { answers: result.answers, screening: core.assessConfirmations(result.answers) };
  }

  async function orderFromToken(req) {
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '');
    if (!m) return { error: [401, 'missing_token', 'An access token is required.'] };
    const order = await store.getOrderByTokenHash(sha256Hex(m[1].trim()));
    if (!order) return { error: [401, 'invalid_token', 'That access token is not recognised.'] };
    return { order };
  }

  async function orderFromSignedLink(url) {
    if (!cfg.downloadLinkSecret) {
      return { error: [503, 'download_not_configured', 'Download links are not configured yet.'] };
    }
    const orderId = url.searchParams.get('orderId') || '';
    const sig = url.searchParams.get('sig') || '';
    if (!orderId || !verifyDownloadToken(orderId, sig, cfg.downloadLinkSecret)) {
      return { error: [403, 'invalid_download_link', 'That download link is not valid.'] };
    }
    const order = await store.getOrder(orderId);
    if (!order) return { error: [404, 'not_found', 'Not found.'] };
    return { order };
  }

  function paidOrReply(res, order) {
    if (order.status === 'refunded') {
      fail(res, 403, 'entitlement_revoked', 'This order was refunded, so the quiz pack is no longer available.');
      return null;
    }
    if (order.status !== 'paid') {
      fail(res, 402, 'payment_required', 'Payment has not been confirmed for this order yet.');
      return null;
    }
    return order;
  }

  async function requirePaidOrder(req, res) {
    const { order, error } = await orderFromToken(req);
    if (error) { fail(res, ...error); return null; }
    return paidOrReply(res, order);
  }

  async function requirePaidSignedOrder(req, res, url) {
    if (rateLimited('download', clientIp(req))) {
      fail(res, 429, 'rate_limited', 'Too many downloads; try again in a few minutes.');
      return null;
    }
    const { order, error } = await orderFromSignedLink(url);
    if (error) { fail(res, ...error); return null; }
    return paidOrReply(res, order);
  }

  async function packForOrder(order) {
    if (order.answers?.pack?.cards?.length) return order.answers.pack;
    const pack = await core.generatePack(order.answers, { preview: false });
    const answers = { ...order.answers, pack };
    await store.updateOrder(order.id, { answers });
    return pack;
  }

  async function sendPackJson(res, order) {
    try {
      const pack = await packForOrder(order);
      return sendJson(res, 200, {
        orderId: order.id,
        pack,
        disclaimer: core.DISCLAIMER,
      });
    } catch (err) {
      log.error?.(`Pack generation failed for ${order.id}: ${err?.message || err}`);
      return fail(res, 503, 'generation_failed',
        'The quiz pack could not be built just now. You can retry without paying again.',
        { retry: true });
    }
  }

  async function sendPackHtml(res, order) {
    try {
      const pack = await packForOrder(order);
      const html = core.packToPrintableHtml(pack);
      const body = Buffer.from(html, 'utf8');
      securityHeaders(res, { api: true });
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': 'attachment; filename="examtutor-quiz-cards.html"',
        'Content-Length': body.length,
        'Cache-Control': 'no-store',
      });
      return res.end(body);
    } catch (err) {
      log.error?.(`Printable pack failed for ${order.id}: ${err?.message || err}`);
      return fail(res, 503, 'generation_failed',
        'The quiz pack could not be built just now. You can retry without paying again.',
        { retry: true });
    }
  }

  async function handlePreview(req, res) {
    if (rateLimited('preview', clientIp(req))) {
      return fail(res, 429, 'rate_limited', 'Too many previews; try again in a few minutes.');
    }
    const input = await readJson(req, res);
    if (!input) return;
    const checked = validateAndScreen(res, input);
    if (!checked) return;
    const { answers, screening } = checked;
    if (screening.status !== 'ok') {
      return sendJson(res, 200, {
        screening,
        preview: null,
        disclaimer: core.DISCLAIMER,
      });
    }
    const missingAi = missingAiEnv(cfg);
    if (missingAi.length) {
      return fail(res, 503, 'ai_not_configured',
        'Quiz generation is not configured yet. No pack has been sold.', { missing: missingAi });
    }
    if (rateLimited('previewAi', 'global')) {
      return fail(res, 429, 'rate_limited', 'Too many previews right now; try again in a few minutes.');
    }
    try {
      const preview = await core.generatePreview(answers);
      return sendJson(res, 200, { screening, preview, disclaimer: core.DISCLAIMER });
    } catch (err) {
      const status = err?.status === 503 ? 503 : 422;
      return fail(res, status, err?.code || 'generation_failed',
        err.message || 'Could not build a preview from these notes.');
    }
  }

  async function handleCheckout(req, res) {
    if (rateLimited('checkout', clientIp(req))) {
      return fail(res, 429, 'rate_limited', 'Too many checkout attempts; try again in a few minutes.');
    }
    const input = await readJson(req, res);
    if (!input) return;
    const checked = validateAndScreen(res, input);
    if (!checked) return;
    const { answers, screening } = checked;
    if (screening.status !== 'ok') {
      return fail(res, 422, 'screening_refused', screening.message || 'ExamTutor is not available for this request.', { screening });
    }
    if (typeof core.notesHaveEnoughMaterial === 'function' && !core.notesHaveEnoughMaterial(answers.notes)) {
      return fail(res, 422, 'generation_failed',
        'These notes do not have enough distinct material for a quiz-card pack.');
    }
    const missingAi = missingAiEnv(cfg);
    if (missingAi.length) {
      return fail(res, 503, 'ai_not_configured',
        'Quiz generation is not configured yet. Nothing has been charged.', { missing: missingAi });
    }
    const missing = missingStripeEnv(cfg);
    if (missing.length) {
      return fail(res, 503, 'stripe_not_configured', 'Payments are not configured yet. Nothing has been charged.', { missing });
    }

    const accessToken = randomBytes(32).toString('base64url');
    const order = await store.createOrder({
      id: `ord_${randomUUID()}`,
      answers,
      amountCents: cfg.amountCents,
      currency: cfg.currency,
      accessTokenHash: sha256Hex(accessToken),
      nowMs: now(),
    });

    let session;
    try {
      session = await getStripe().createCheckoutSession({
        mode: 'payment',
        line_items: [{ price: cfg.priceExamTutor, quantity: 1 }],
        client_reference_id: order.id,
        metadata: { orderId: order.id },
        payment_intent_data: { metadata: { orderId: order.id } },
        allow_promotion_codes: false,
        expires_at: Math.floor((now() + cfg.checkoutSessionTtlMs) / 1000),
        success_url: `${cfg.publicBaseUrl}${cfg.successPath}?orderId=${encodeURIComponent(order.id)}`,
        cancel_url: `${cfg.publicBaseUrl}${cfg.cancelPath}`,
      }, { idempotencyKey: `examtutor-checkout-${order.id}` });
    } catch {
      await store.updateOrder(order.id, { status: 'checkout_failed' });
      return fail(res, 502, 'stripe_error', 'Could not start checkout. Please try again.');
    }
    await store.updateOrder(order.id, { checkoutSessionId: session.id });

    return sendJson(res, 200, {
      orderId: order.id,
      amountUsd: order.amountCents / 100,
      amountCents: order.amountCents,
      currency: order.currency,
      checkoutUrl: session.url,
      accessToken,
    });
  }

  async function emailPaidOrder(order) {
    const to = order?.email || order?.answers?.email;
    if (!to || order.emailSentAt) return;
    if (!cfg.downloadLinkSecret || !cfg.publicBaseUrl) {
      log.warn?.('Download email skipped (DOWNLOAD_LINK_SECRET or PUBLIC_BASE_URL unset).');
      return;
    }
    const url = downloadUrl(cfg.publicBaseUrl, order.id, cfg.downloadLinkSecret, {
      pathname: '/',
    });
    const result = await sendDownloadEmail({
      config: cfg,
      fetchImpl: fetchImpl ?? globalThis.fetch,
      to,
      name: '',
      title: 'your ExamTutor quiz-card pack',
      url,
      productLine: 'Thank you for your purchase. Your quiz-card pack is ready:',
      extraLines: [
        'Each card has a question, an answer, and a short rationale grounded in the notes you submitted.',
        'You can print the pack or save it as a PDF from the download page.',
      ],
      log,
    });
    if (result.sent) await store.updateOrder(order.id, { emailSentAt: now() });
  }

  async function markPaidFromSession(session) {
    const orderId = session.client_reference_id || session.metadata?.orderId;
    const order = orderId ? await store.getOrder(orderId) : null;
    if (!order || order.status === 'refunded') return;
    if (order.status === 'paid') {
      await emailPaidOrder(order);
      return;
    }
    if (session.payment_status !== 'paid') return;
    if (order.checkoutSessionId && session.id && order.checkoutSessionId !== session.id) return;
    if (session.amount_total != null && session.amount_total !== order.amountCents) return;
    if (session.currency && String(session.currency).toLowerCase() !== String(order.currency).toLowerCase()) return;
    const email = sessionEmail(session) || order.email;
    const paid = await store.updateOrder(order.id, {
      status: 'paid',
      paidAt: now(),
      paymentIntentId: typeof session.payment_intent === 'string'
        ? session.payment_intent : session.payment_intent?.id ?? order.paymentIntentId,
      checkoutSessionId: session.id ?? order.checkoutSessionId,
      ...(email ? { email } : {}),
    });
    const ready = paid ?? { ...order, status: 'paid', email };
    try {
      await packForOrder(ready);
    } catch (err) {
      log.error?.(`Paid order ${ready.id} is waiting for a generation retry: ${err?.message || err}`);
    }
    await emailPaidOrder(ready);
  }

  async function applyWebhookEvent(event) {
    const obj = event.data?.object ?? {};
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        await markPaidFromSession(obj);
        break;
      case 'checkout.session.expired': {
        const orderId = obj.client_reference_id || obj.metadata?.orderId;
        const order = orderId ? await store.getOrder(orderId) : null;
        if (order?.status === 'pending') await store.updateOrder(order.id, { status: 'expired' });
        break;
      }
      case 'charge.refunded': {
        const order = await store.getOrderByPaymentIntent(
          typeof obj.payment_intent === 'string' ? obj.payment_intent : obj.payment_intent?.id);
        if (!order) break;
        const fullyRefunded = obj.refunded === true
          || (obj.amount != null && obj.amount_refunded >= obj.amount);
        if (fullyRefunded && order.status === 'paid') {
          await store.updateOrder(order.id, { status: 'refunded', refundedAt: now() });
        }
        break;
      }
      case 'payment_intent.payment_failed': {
        const order = (obj.metadata?.orderId && await store.getOrder(obj.metadata.orderId))
          || await store.getOrderByPaymentIntent(obj.id);
        if (order && order.status === 'pending') {
          await store.updateOrder(order.id, {
            lastPaymentFailure: {
              at: now(),
              code: obj.last_payment_error?.code ?? null,
              message: obj.last_payment_error?.message ?? null,
            },
          });
        }
        break;
      }
      default:
        break;
    }
  }

  async function handleWebhook(req, res) {
    if (!cfg.stripeWebhookSecret) return fail(res, 503, 'stripe_not_configured', 'Webhook secret is not configured.');
    let raw;
    try {
      raw = await readBody(req, cfg.maxWebhookBodyBytes);
    } catch {
      return fail(res, 413, 'body_too_large', 'Webhook body too large.');
    }
    if (!verifyWebhookSignature(raw, req.headers['stripe-signature'], cfg.stripeWebhookSecret,
      { nowMs: now(), toleranceSec: cfg.webhookToleranceSec })) {
      return fail(res, 400, 'invalid_signature', 'Webhook signature verification failed.');
    }
    let event;
    try { event = JSON.parse(raw.toString('utf8')); } catch {
      return fail(res, 400, 'invalid_json', 'Webhook body is not JSON.');
    }
    if (!event?.id || !event?.type) return fail(res, 400, 'invalid_event', 'Webhook event has no id/type.');
    if (!(await store.hasProcessedEvent(event.id))) {
      await applyWebhookEvent(event);
      await store.recordProcessedEvent(event.id);
    }
    sendJson(res, 200, { received: true });
  }

  async function serveStatic(req, res, pathname) {
    let rel;
    try { rel = decodeURIComponent(pathname); } catch { return fail(res, 400, 'bad_path', 'Bad path.'); }
    if (rel === '/') rel = '/index.html';
    if (rel.split('/').some((p) => p.startsWith('.') && p.length > 1)) {
      return fail(res, 404, 'not_found', 'Not found.');
    }
    let filePath = resolve(join(publicDir, normalize(rel)));
    if (filePath !== publicDir && !filePath.startsWith(publicDir + sep)) {
      return fail(res, 404, 'not_found', 'Not found.');
    }
    let info;
    try {
      info = await stat(filePath);
    } catch {
      if (rel !== '/success.html') return fail(res, 404, 'not_found', 'Not found.');
      filePath = join(publicDir, 'index.html');
      try { info = await stat(filePath); } catch { return fail(res, 404, 'not_found', 'Not found.'); }
    }
    if (!info.isFile()) return fail(res, 404, 'not_found', 'Not found.');
    securityHeaders(res, { api: false });
    res.writeHead(200, {
      'Content-Type': MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : await readFile(filePath));
  }

  return async function handler(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');
      const { pathname } = url;
      const route = `${req.method} ${pathname}`;

      if (route === 'GET /api/health') {
        return sendJson(res, 200, {
          ok: true, service: 'examtutor',
          stripeConfigured: missingStripeEnv(cfg).length === 0,
          aiConfigured: missingAiEnv(cfg).length === 0,
        });
      }
      if (route === 'POST /api/preview') return await handlePreview(req, res);
      if (route === 'POST /api/checkout') return await handleCheckout(req, res);
      if (route === 'POST /api/stripe/webhook') return await handleWebhook(req, res);
      if (route === 'GET /api/pack') {
        const order = await requirePaidOrder(req, res);
        if (!order) return;
        return sendPackJson(res, order);
      }
      if (route === 'GET /api/pack.html') {
        const order = await requirePaidOrder(req, res);
        if (!order) return;
        return sendPackHtml(res, order);
      }
      if (route === 'POST /api/retry') {
        const order = await requirePaidOrder(req, res);
        if (!order) return;
        return sendPackJson(res, order);
      }
      if (route === 'GET /api/download') {
        const order = await requirePaidSignedOrder(req, res, url);
        if (!order) return;
        return sendPackHtml(res, order);
      }
      if (route === 'GET /api/download/pack') {
        const order = await requirePaidSignedOrder(req, res, url);
        if (!order) return;
        return sendPackJson(res, order);
      }
      if (route === 'GET /api/order-status') {
        const { order, error } = await orderFromToken(req);
        if (error || order.id !== url.searchParams.get('orderId')) {
          return fail(res, 404, 'not_found', 'Not found.');
        }
        return sendJson(res, 200, { orderId: order.id, status: order.status });
      }
      if (pathname.startsWith('/api/')) return fail(res, 404, 'not_found', 'Not found.');
      if (req.method === 'GET' || req.method === 'HEAD') return await serveStatic(req, res, pathname);
      return fail(res, 405, 'method_not_allowed', 'Method not allowed.');
    } catch {
      if (!res.headersSent) fail(res, 500, 'internal_error', 'Something went wrong.');
      else res.end();
    }
  };
}
