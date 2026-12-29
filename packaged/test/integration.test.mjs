// End-to-end local integration: real core + real server + fake Stripe fetch.
// No network beyond localhost, no real secrets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import * as core from '../src/core/index.mjs';
import { createApp } from '../src/server/app.mjs';
import { createMemoryStore } from '../src/server/store.mjs';
import { createStripeClient } from '../src/server/stripe.mjs';
import { signDownloadToken } from '../src/server/email.mjs';
import { SAMPLE_NOTES, validAnswers, EXAM_DUMP, stubCompleteQuiz } from './fixtures.mjs';

const SECRET = 'whsec_fake_integration_only';
const DOWNLOAD_SECRET = 'download_fake_integration_only';

test('real preview -> checkout -> signed webhook -> pack + printable download + refund revoke', async () => {
  const clock = { t: 1_800_000_000_000 };
  const stripeCalls = [];
  const resendCalls = [];
  const fakeFetch = async (url, init) => {
    if (String(url).includes('api.resend.com')) {
      resendCalls.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ id: 'email_fake_int' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    stripeCalls.push({ url, init });
    return new Response(JSON.stringify({ id: 'cs_fake_int', url: 'https://checkout.stripe.test/int' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const store = createMemoryStore();
  const wiredCore = {
    ...core,
    generatePack: (answers, opts = {}) => core.generatePack(answers, { ...opts, completeQuiz: stubCompleteQuiz }),
    generatePreview: (answers, opts = {}) => core.generatePreview(answers, { ...opts, completeQuiz: stubCompleteQuiz }),
  };
  const handler = createApp({
    store, core: wiredCore, now: () => clock.t, fetchImpl: fakeFetch,
    log: { warn() {}, error() {} },
    config: {
      stripeSecretKey: 'sk_test_fake_only', stripeWebhookSecret: SECRET,
      priceExamTutor: 'price_fake_examtutor',
      publicBaseUrl: 'https://example.test', downloadLinkSecret: DOWNLOAD_SECRET,
      resendApiKey: 're_fake_only', emailFrom: 'ExamTutor <noreply@example.test>',
      quizAiApiKey: 'quiz_fake_for_tests_only',
      amountCents: 500,
    },
    stripe: createStripeClient({ secretKey: 'sk_test_fake_only', fetchImpl: fakeFetch }),
  });
  const server = createServer(handler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body, headers = {}) => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  try {
    const home = await (await fetch(base + '/')).text();
    assert.match(home, /ExamTutor/);
    assert.match(home, /US\$5 one-time/);
    assert.doesNotMatch(home, /Primary 1/);
    const js = await (await fetch(base + '/app.js')).text();
    assert.ok(!js.includes('SENTINEL'), 'no sentinel needed');
    assert.match(js, /OWNER PLACEHOLDER/);

    const preview = await (await post('/api/preview', { answers: validAnswers() })).json();
    assert.equal(preview.screening.status, 'ok');
    assert.equal(preview.preview.cards.length, 2);
    assert.equal(preview.preview.cards[0].answer, null);
    assert.ok(preview.preview.totalCards >= 12);

    const dump = await post('/api/checkout', { answers: validAnswers({ notes: EXAM_DUMP }) });
    assert.equal(dump.status, 400);
    assert.equal(stripeCalls.length, 0);

    const underAge = await post('/api/checkout', { answers: validAnswers({ adult: false }) });
    assert.equal(underAge.status, 400);
    assert.equal(stripeCalls.length, 0);

    const co = await (await post('/api/checkout', { answers: validAnswers() })).json();
    assert.equal(co.amountUsd, 5);
    assert.equal(co.amountCents, 500);
    const form = new URLSearchParams(stripeCalls[0].init.body);
    assert.equal(form.get('line_items[0][price]'), 'price_fake_examtutor');
    assert.ok(!stripeCalls[0].init.body.includes('Photosynthesis'));
    assert.equal((await fetch(base + '/api/pack', { headers: { Authorization: `Bearer ${co.accessToken}` } })).status, 402);

    const order = await store.getOrder(co.orderId);
    const event = { id: 'evt_fake_int_1', type: 'checkout.session.completed', data: { object: {
      id: order.checkoutSessionId, client_reference_id: order.id, metadata: { orderId: order.id },
      payment_status: 'paid', payment_intent: 'pi_fake_int', amount_total: 500, currency: 'usd',
      customer_details: { email: 'buyer@example.test' },
    } } };
    const raw = JSON.stringify(event);
    const t = Math.floor(clock.t / 1000);
    const sig = createHmac('sha256', SECRET).update(`${t}.${raw}`).digest('hex');
    assert.equal((await post('/api/stripe/webhook', raw, { 'Stripe-Signature': `t=${t},v1=${sig}` })).status, 200);
    assert.equal((await post('/api/stripe/webhook', raw, { 'Stripe-Signature': `t=${t},v1=${sig}` })).status, 200);
    assert.equal(resendCalls.length, 1);

    const paid = await (await fetch(base + '/api/pack', { headers: { Authorization: `Bearer ${co.accessToken}` } })).json();
    assert.ok(paid.pack.cardCount >= 12);
    assert.ok(paid.pack.cards.every((c) => c.question && c.answer && c.rationale));
    assert.ok(paid.pack.cards.every((c) => SAMPLE_NOTES.toLowerCase().includes(c.source.toLowerCase())));
    assert.ok(paid.pack.cards.every((c) => !c.question.toLowerCase().includes(c.answer.toLowerCase())));

    const htmlRes = await fetch(base + '/api/pack.html', { headers: { Authorization: `Bearer ${co.accessToken}` } });
    assert.equal(htmlRes.status, 200);
    assert.match(await htmlRes.text(), /quiz-card pack/);

    const downloadSig = signDownloadToken(co.orderId, DOWNLOAD_SECRET);
    const signedPack = await fetch(`${base}/api/download/pack?orderId=${encodeURIComponent(co.orderId)}&sig=${encodeURIComponent(downloadSig)}`);
    assert.equal(signedPack.status, 200);
    assert.ok((await signedPack.json()).pack.cardCount >= 12);

    const refund = { id: 'evt_fake_int_refund', type: 'charge.refunded', data: { object: {
      payment_intent: 'pi_fake_int', refunded: true, amount: 500, amount_refunded: 500,
    } } };
    const refundRaw = JSON.stringify(refund);
    const refundSig = createHmac('sha256', SECRET).update(`${t}.${refundRaw}`).digest('hex');
    assert.equal((await post('/api/stripe/webhook', refundRaw, { 'Stripe-Signature': `t=${t},v1=${refundSig}` })).status, 200);
    assert.equal((await fetch(`${base}/api/download/pack?orderId=${encodeURIComponent(co.orderId)}&sig=${encodeURIComponent(downloadSig)}`)).status, 403);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
