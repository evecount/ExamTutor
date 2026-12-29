// Entry point: node src/server/main.mjs
// Health and static files work with no Stripe env at all; checkout fails
// clearly (503, naming the missing vars) until Stripe is configured.
// Quiz generation fails closed until QUIZ_AI_API_KEY is set. There is no
// template-card fallback.
// Turso is used when TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are set;
// otherwise DATA_FILE or in-memory.

import { createServer } from 'node:http';
import * as core from '../core/index.mjs';
import { createApp } from './app.mjs';
import { configFromEnv, missingStripeEnv } from './config.mjs';
import { missingEmailEnv } from './email.mjs';
import { createQuizAiFromConfig, missingAiEnv } from './ai.mjs';
import { createStoreFromEnv } from './store.mjs';

const config = configFromEnv();
const store = await createStoreFromEnv(process.env);
if (config.tursoDatabaseUrl && config.tursoAuthToken) {
  console.log('Using Turso HTTP store for orders and webhook events.');
} else if (!config.dataFile) {
  console.warn('DATA_FILE is not set: orders live in memory and vanish on restart.');
}
const missing = missingStripeEnv(config);
if (missing.length) console.warn(`Stripe not configured yet (missing: ${missing.join(', ')}). Checkout will return 503.`);
const missingMail = missingEmailEnv(config);
if (missingMail.length) {
  console.warn(`Download email not configured yet (missing: ${missingMail.join(', ')}). Payment can still unlock the in-browser pack.`);
}
const missingAi = missingAiEnv(config);
if (missingAi.length) {
  console.warn(`Quiz AI not configured yet (missing: ${missingAi.join(', ')}). Preview and checkout will return 503.`);
}

const quizAi = createQuizAiFromConfig(config);
const wiredCore = {
  ...core,
  generatePack: (answers, opts = {}) => core.generatePack(answers, { ...opts, completeQuiz: quizAi.completeQuiz }),
  generatePreview: (answers, opts = {}) => core.generatePreview(answers, { ...opts, completeQuiz: quizAi.completeQuiz }),
};

const server = createServer(createApp({ store, core: wiredCore, config }));
server.listen(config.port, () => console.log(`ExamTutor listening on port ${config.port}`));
