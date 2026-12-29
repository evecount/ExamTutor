// Quiz AI adapter tests. Fake fetch only; never calls a paid API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQuizAi, missingAiEnv } from '../src/server/ai.mjs';
import { SAMPLE_NOTES, stubQuizCards } from './fixtures.mjs';
import { CAPS } from '../src/core/caps.mjs';

test('missing AI env names the key and never a value', () => {
  assert.deepEqual(missingAiEnv({ quizAiApiKey: '' }), ['QUIZ_AI_API_KEY']);
  assert.deepEqual(missingAiEnv({ quizAiApiKey: 'quiz_fake' }), []);
});

test('adapter posts a capped Gemini request and returns model text', async () => {
  const calls = [];
  const cards = stubQuizCards(SAMPLE_NOTES, 2);
  const ai = createQuizAi({
    apiKey: 'quiz_fake_for_tests_only',
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ cards }) }] } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    },
  });
  const text = await ai.completeQuiz({
    notes: SAMPLE_NOTES,
    prompt: 'Write cards from the notes.',
    maxOutputTokens: 99999,
  });
  assert.equal(JSON.parse(text).cards.length, 2);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /gemini-3.5-flash-lite:generateContent/);
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'quiz_fake_for_tests_only');
  assert.ok(!String(calls[0].url).includes('quiz_fake_for_tests_only'));
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.generationConfig.maxOutputTokens, CAPS.packMaxOutputTokens);
  assert.equal(body.generationConfig.responseMimeType, 'application/json');
});

test('adapter fails closed when the key is unset and does not call fetch', async () => {
  let called = 0;
  const ai = createQuizAi({
    apiKey: '',
    fetchImpl: async () => { called += 1; return new Response('{}'); },
  });
  await assert.rejects(() => ai.completeQuiz({ notes: SAMPLE_NOTES, prompt: 'x' }), /not configured/);
  assert.equal(called, 0);
});
