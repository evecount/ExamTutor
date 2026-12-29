// Note normalisation, exam-dump refusal, and unit splitting.
// Deterministic, zero dependencies.

import { CAPS } from './caps.mjs';

const EXAM_DUMP_PATTERNS = [
  /\bexam\s*dumps?\b/i,
  /\bpast[- ]year\s+(exam|paper|questions?)\b/i,
  /\b(psle|o[- ]levels?|a[- ]levels?|gcse|sat|act)\s+(paper|exam|questions?)\b/i,
  /\btopical\s+assessment\b/i,
  /\bend of (the )?paper\b/i,
  /\btotal\s+score\s*:\s*\d+/i,
  /\bduration\s*:\s*\d+\s*(minutes|mins|hours)\b/i,
  /\bmark\s*scheme\b/i,
  /\bofficial\s+(exam|examination)\s+paper\b/i,
];

export function stripMarkup(text) {
  return String(text ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~]{1,3}/g, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '');
}

export function normalizeNotes(text) {
  return stripMarkup(text)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function looksLikeExamDump(text) {
  const notes = String(text ?? '');
  if (EXAM_DUMP_PATTERNS.some((re) => re.test(notes))) return true;
  const tickBoxes = notes.match(/\[[ xX]?\]/g) || [];
  const numbered = notes.match(/^\s*\d+[.)]\s+\S+/gm) || [];
  return tickBoxes.length >= 6 && numbered.length >= 6;
}

export function splitUnits(notes) {
  const chunks = [];
  for (const block of String(notes).split(/\n+/)) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    const sentences = trimmed.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/);
    for (const sentence of sentences) {
      const unit = sentence.replace(/\s+/g, ' ').trim();
      if (unit.length >= CAPS.minUnitChars && unit.length <= CAPS.maxUnitChars) {
        chunks.push(unit);
      }
    }
  }
  const seen = new Set();
  const unique = [];
  for (const unit of chunks) {
    const key = unit.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(unit);
  }
  return unique;
}

export function notesFingerprint(notes) {
  return normalizeNotes(notes).toLowerCase();
}
