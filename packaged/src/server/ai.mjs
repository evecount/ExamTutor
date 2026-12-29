// Small server-side quiz adapter. Calls Gemini over HTTP; fetch is injectable
// so tests never touch a paid API. Caps input notes and output tokens.
// If the key is unset, callers must fail closed rather than sell template cards.

import { CAPS } from '../core/caps.mjs';
import { COST_ESTIMATE } from '../core/generate.mjs';

const DEFAULT_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export function missingAiEnv(config) {
  const missing = [];
  if (!config.quizAiApiKey) missing.push('QUIZ_AI_API_KEY');
  return missing;
}

export function createQuizAi({
  apiKey, model = DEFAULT_MODEL, baseUrl = DEFAULT_BASE, fetchImpl = globalThis.fetch,
  timeoutMs = 20000, log = console,
} = {}) {
  async function completeQuiz({ notes, prompt, maxOutputTokens }) {
    if (!apiKey) {
      const err = new Error('Quiz generation is not configured.');
      err.status = 503;
      err.code = 'ai_not_configured';
      throw err;
    }
    const body = {
      contents: [{ role: 'user', parts: [{ text: String(prompt || '') }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: Math.min(Number(maxOutputTokens) || CAPS.packMaxOutputTokens, CAPS.packMaxOutputTokens),
        responseMimeType: 'application/json',
      },
    };
    const url = `${String(baseUrl).replace(/\/+$/, '')}/models/${encodeURIComponent(model)}:generateContent`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(data?.error?.message || `Quiz model request failed (${res.status})`);
        err.status = 502;
        err.code = 'ai_error';
        throw err;
      }
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
      if (!text) {
        const err = new Error('Quiz model returned an empty response.');
        err.status = 502;
        err.code = 'ai_error';
        throw err;
      }
      return text;
    } catch (err) {
      if (err?.code) throw err;
      log.error?.(`Quiz model request failed: ${err?.message || err}`);
      const wrapped = new Error('Quiz model request failed.');
      wrapped.status = 502;
      wrapped.code = 'ai_error';
      throw wrapped;
    } finally {
      clearTimeout(timer);
    }
  }

  return { completeQuiz, costEstimate: COST_ESTIMATE, model };
}

export function createQuizAiFromConfig(config, { fetchImpl, log } = {}) {
  return createQuizAi({
    apiKey: config.quizAiApiKey,
    model: config.quizAiModel,
    baseUrl: config.quizAiBaseUrl,
    ...(fetchImpl ? { fetchImpl } : {}),
    ...(log ? { log } : {}),
  });
}
