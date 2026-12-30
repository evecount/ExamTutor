/* Deterministic notes-to-cards generator. Browser only. No network calls. */
(function (global) {
  const STOP = new Set([
    'a','an','the','and','or','but','if','then','so','as','at','by','for','from','in','into',
    'of','on','to','with','without','about','after','before','over','under','between','through',
    'is','are','was','were','be','been','being','am','do','does','did','have','has','had',
    'this','that','these','those','it','its','they','them','their','we','our','you','your',
    'he','she','his','her','i','me','my','not','no','yes','can','may','might','will','would',
    'should','could','than','too','very','also','just','only','each','every','some','any',
    'there','here','when','where','which','who','whom','what','why','how','because','while'
  ]);

  function normalizeNotes(text) {
    return String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  function splitSentences(notes) {
    const normalized = normalizeNotes(notes);
    if (!normalized) return [];
    const chunks = [];
    for (const block of normalized.split(/\n+/)) {
      const trimmed = block.trim();
      if (!trimmed) continue;
      const parts = trimmed.split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/);
      for (const part of parts) {
        const sentence = part.replace(/\s+/g, ' ').trim();
        if (sentence.length >= 20) chunks.push(sentence);
      }
    }
    const seen = new Set();
    const unique = [];
    for (const sentence of chunks) {
      const key = sentence.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(sentence);
    }
    return unique;
  }

  function pickBlankWord(sentence) {
    const words = sentence.match(/[A-Za-z][A-Za-z'-]{2,}/g) || [];
    const candidates = words.filter((word) => {
      const lower = word.toLowerCase();
      return !STOP.has(lower) && lower.length >= 4;
    });
    if (!candidates.length) return null;
    candidates.sort((a, b) => b.length - a.length || a.localeCompare(b));
    return candidates[0];
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function makeCard(sentence) {
    const word = pickBlankWord(sentence);
    if (!word) return null;
    const pattern = new RegExp('\\b' + escapeRegExp(word) + '\\b');
    if (!pattern.test(sentence)) return null;
    const prompt = sentence.replace(pattern, '______');
    return {
      prompt,
      answer: word,
      source: sentence,
      rationale: 'Quoted from your notes: "' + sentence + '"',
    };
  }

  function generateCardsFromNotes(notes) {
    const cards = [];
    for (const sentence of splitSentences(notes)) {
      const card = makeCard(sentence);
      if (card) cards.push(card);
    }
    return cards;
  }

  global.ExamTutorNotes = {
    normalizeNotes,
    splitSentences,
    generateCardsFromNotes,
  };
})(window);
