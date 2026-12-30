(function () {
  const UNLOCK_TOKEN = 'et5-7q2m9x';
  const UNLOCK_KEY = 'examtutor-unlock';
  const PROGRESS_KEY = 'examtutor-progress';
  const NOTES_KEY = 'examtutor-notes-cards';
  const STRIPE_URL = 'https://buy.stripe.com/dRm7sM8P38dGgcu550efC09';
  const FREE_DECK_CARDS = 3;
  const FREE_NOTE_CARDS = 2;
  const SUPPORT = 'gwen@evecount.com';

  const state = {
    decks: [],
    challenge: [],
    route: '/',
    selectedLevel: 'all',
    selectedSubject: 'all',
    quiz: null,
    challengeState: null,
    notesInput: '',
    generatedNotes: [],
  };

  const main = document.getElementById('main');
  const banner = document.getElementById('banner');
  const unlockBadge = document.getElementById('unlock-badge');
  const headerBuy = document.getElementById('header-buy');

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isUnlocked() {
    try {
      return localStorage.getItem(UNLOCK_KEY) === UNLOCK_TOKEN;
    } catch (err) {
      return false;
    }
  }

  function setUnlocked() {
    localStorage.setItem(UNLOCK_KEY, UNLOCK_TOKEN);
  }

  function showBanner(message, isError) {
    banner.hidden = false;
    banner.textContent = message;
    banner.classList.toggle('error', Boolean(isError));
  }

  function hideBanner() {
    banner.hidden = true;
    banner.textContent = '';
    banner.classList.remove('error');
  }

  function applyUnlockFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('unlock')) return;
    const token = params.get('unlock') || '';
    if (token === UNLOCK_TOKEN) {
      setUnlocked();
      showBanner('Full access is unlocked on this browser. All decks and the notes maker are available.');
    } else {
      showBanner('Invalid unlock token. Full access was not granted.', true);
    }
    params.delete('unlock');
    const next = window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash;
    window.history.replaceState({}, '', next);
  }

  function visibleQuestionCount(deck) {
    if (isUnlocked() || deck.freeFull) return deck.questions.length;
    return Math.min(FREE_DECK_CARDS, deck.questions.length);
  }

  function visibleNoteCount(cards) {
    if (isUnlocked()) return cards.length;
    return Math.min(FREE_NOTE_CARDS, cards.length);
  }

  function loadProgress() {
    try {
      return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    } catch (err) {
      return {};
    }
  }

  function saveProgress(progress) {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  }

  function recordAttempt(deckId, deckName, score, total) {
    const progress = loadProgress();
    if (!progress[deckId]) {
      progress[deckId] = { name: deckName, attempts: 0, best: 0, lastScore: 0, lastTotal: 0, correct: 0, total: 0 };
    }
    const row = progress[deckId];
    row.attempts += 1;
    row.lastScore = score;
    row.lastTotal = total;
    row.correct += score;
    row.total += total;
    const pct = total ? Math.round((score / total) * 100) : 0;
    if (pct > row.best) row.best = pct;
    saveProgress(progress);
  }

  function parseRoute() {
    const hash = (window.location.hash || '#/').replace(/^#/, '');
    return hash.startsWith('/') ? hash : '/' + hash;
  }

  function setActiveNav(route) {
    document.querySelectorAll('.nav a').forEach((link) => {
      const href = link.getAttribute('href').replace('#', '');
      const active = route === href || (href !== '/' && route.startsWith(href));
      link.classList.toggle('active', active);
    });
  }

  function updateChrome() {
    const unlocked = isUnlocked();
    unlockBadge.hidden = !unlocked;
    headerBuy.hidden = unlocked;
  }

  function paywallHtml(kind) {
    const detail = kind === 'notes'
      ? 'Notes-to-cards shows 2 cards free. Unlock the full generated set with a one-time payment.'
      : 'This deck shows 3 cards free. Unlock every remaining card, rationale, and printable sheet.';
    return (
      '<section class="paywall card" data-testid="paywall">' +
        '<h2>Unlock full access</h2>' +
        '<p>' + detail + '</p>' +
        '<p>Primary 1 Maths, including the 21-question Maths Challenge, stays free in full. Other decks show 3 cards free. Notes-to-cards shows 2 cards free.</p>' +
        '<p><strong>US$5 one-time.</strong> After payment, Stripe returns you to this site to unlock the browser.</p>' +
        '<p><a class="btn btn-primary" data-testid="stripe-link" href="' + STRIPE_URL + '">Pay US$5 with Stripe</a></p>' +
        '<p class="meta">Questions about payment or access? Email <a href="mailto:' + SUPPORT + '">' + SUPPORT + '</a>.</p>' +
      '</section>'
    );
  }

  function renderHome() {
    main.innerHTML =
      '<section class="hero">' +
        '<div>' +
          '<h1>Study cards that stay in your browser.</h1>' +
          '<p class="lede">Exam Tutor includes 16 quiz decks and 400 questions with full rationales, level and subject filters, a 21-question Primary 1 Maths Challenge, results review, progress tracking, printable cards, and a notes-to-cards maker.</p>' +
          '<div class="note-box" data-testid="local-note">' +
            '<strong>Runs locally in the browser.</strong> Quizzes, progress, printing, and notes-to-cards all work on this page. No server-side AI is required, and no API keys are used.' +
          '</div>' +
          '<p><a class="btn btn-primary" href="#/decks">Browse quiz decks</a> <a class="btn" href="#/challenge">Try Primary 1 Maths free</a></p>' +
        '</div>' +
        '<div class="hero-image"><img src="images/hero-section.png" alt="A student studying with books and a laptop"></div>' +
      '</section>' +
      '<section class="panel legal">' +
        '<h2>What you can use for free</h2>' +
        '<ul>' +
          '<li>Primary 1 Maths is free in full, including the drag-and-match challenge.</li>' +
          '<li>Every other deck shows 3 cards free, with rationales.</li>' +
          '<li>Notes-to-cards shows 2 cards free. The maker turns sentences from pasted notes into fill-in-the-blank cards that quote the source sentence.</li>' +
        '</ul>' +
        '<p>Full unlock is US$5 one-time. See the <a href="#/refund">refund policy</a>.</p>' +
      '</section>';
  }

  function uniqueSorted(values) {
    return Array.from(new Set(values));
  }

  function renderDecks() {
    const levels = uniqueSorted(state.decks.map((d) => d.level));
    const subjects = uniqueSorted(state.decks.map((d) => d.subject));
    const levelOrder = ['p1','p2','p3','p4','p5','p6','s1','s2','s3','s4','adv'];
    levels.sort((a, b) => levelOrder.indexOf(a) - levelOrder.indexOf(b));
    const filtered = state.decks.filter((deck) => {
      const levelOk = state.selectedLevel === 'all' || deck.level === state.selectedLevel;
      const subjectOk = state.selectedSubject === 'all' || deck.subject === state.selectedSubject;
      return levelOk && subjectOk;
    });

    const levelOptions = ['<option value="all">All levels</option>'].concat(levels.map((level) => {
      const label = (state.decks.find((d) => d.level === level) || {}).levelLabel || level;
      return '<option value="' + level + '"' + (state.selectedLevel === level ? ' selected' : '') + '>' + escapeHtml(label) + '</option>';
    })).join('');
    const subjectOptions = ['<option value="all">All subjects</option>'].concat(subjects.map((subject) => {
      const label = (state.decks.find((d) => d.subject === subject) || {}).subjectLabel || subject;
      return '<option value="' + subject + '"' + (state.selectedSubject === subject ? ' selected' : '') + '>' + escapeHtml(label) + '</option>';
    })).join('');

    const cards = filtered.map((deck) => {
      const freeLabel = deck.freeFull || isUnlocked()
        ? '<span class="pill">Free in full</span>'
        : '<span class="pill lock">3 cards free</span>';
      const shown = visibleQuestionCount(deck);
      return (
        '<article class="card deck-card" data-deck-id="' + deck.id + '">' +
          '<img src="' + deck.image + '" alt="">' +
          '<div class="deck-body">' +
            '<h3>' + escapeHtml(deck.name) + '</h3>' +
            '<p class="meta">' + escapeHtml(deck.levelLabel) + ' · ' + escapeHtml(deck.subjectLabel) + '</p>' +
            '<p class="meta">' + deck.questions.length + ' cards · showing ' + shown + '</p>' +
            freeLabel +
            '<p><a class="btn btn-primary" href="#/quiz/' + deck.id + '">Start quiz</a> ' +
            '<a class="btn" href="#/print/' + deck.id + '">Print cards</a></p>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    main.innerHTML =
      '<div class="section-head"><div><h2>Quiz decks</h2><p class="meta">Filter by level and subject. Each card includes the original rationale.</p></div></div>' +
      '<div class="filters">' +
        '<label>Level <select id="filter-level" data-testid="filter-level">' + levelOptions + '</select></label>' +
        '<label>Subject <select id="filter-subject" data-testid="filter-subject">' + subjectOptions + '</select></label>' +
      '</div>' +
      '<p class="meta" data-testid="deck-count">' + filtered.length + ' deck' + (filtered.length === 1 ? '' : 's') + ' shown · ' + state.decks.length + ' decks in the library</p>' +
      (filtered.length ? '<div class="deck-grid" data-testid="deck-grid">' + cards + '</div>' : '<p>No decks match those filters.</p>');

    document.getElementById('filter-level').addEventListener('change', function (event) {
      state.selectedLevel = event.target.value;
      renderDecks();
    });
    document.getElementById('filter-subject').addEventListener('change', function (event) {
      state.selectedSubject = event.target.value;
      renderDecks();
    });
  }

  function startQuiz(deckId) {
    const deck = state.decks.find((item) => item.id === deckId);
    if (!deck) {
      main.innerHTML = '<p>Deck not found.</p>';
      return;
    }
    const limit = visibleQuestionCount(deck);
    state.quiz = {
      deck: deck,
      limit: limit,
      index: 0,
      answers: [],
      selected: null,
      finished: false,
      lockedRemainder: limit < deck.questions.length,
    };
    renderQuiz();
  }

  function renderQuiz() {
    const quiz = state.quiz;
    if (!quiz) return;
    if (quiz.finished) {
      renderResults();
      return;
    }
    const question = quiz.deck.questions[quiz.index];
    const answered = quiz.selected !== null;
    const answers = question.answers.map((answer, idx) => {
      let cls = 'btn answer-btn';
      if (answered && idx === question.correctAnswerIndex) cls += ' correct';
      if (answered && idx === quiz.selected && idx !== question.correctAnswerIndex) cls += ' wrong';
      return '<button class="' + cls + '" data-answer="' + idx + '"' + (answered ? ' disabled' : '') + '>' +
        String.fromCharCode(65 + idx) + '. ' + escapeHtml(answer) + '</button>';
    }).join('');

    const rationale = answered
      ? '<aside class="card rationale-card" data-testid="rationale"><h3>Rationale</h3><p>' + escapeHtml(question.rationale) + '</p>' +
        '<button class="btn btn-primary" id="next-question">Next</button></aside>'
      : '<aside class="card rationale-card"><p class="meta">Choose an answer to see the rationale.</p></aside>';

    main.innerHTML =
      '<p><a href="#/decks">Back to decks</a></p>' +
      '<h1>' + escapeHtml(quiz.deck.name) + '</h1>' +
      '<p class="meta">Question ' + (quiz.index + 1) + ' of ' + quiz.limit +
        (quiz.lockedRemainder ? ' free cards' : '') + '</p>' +
      '<div class="progress-bar"><span style="width:' + ((quiz.index / quiz.limit) * 100) + '%"></span></div>' +
      '<div class="quiz-layout">' +
        '<section class="card question-card">' +
          '<h2>' + escapeHtml(question.question) + '</h2>' +
          '<div class="answers">' + answers + '</div>' +
        '</section>' +
        rationale +
      '</div>';

    main.querySelectorAll('[data-answer]').forEach((button) => {
      button.addEventListener('click', function () {
        quiz.selected = Number(button.getAttribute('data-answer'));
        quiz.answers[quiz.index] = quiz.selected;
        renderQuiz();
      });
    });
    const next = document.getElementById('next-question');
    if (next) {
      next.addEventListener('click', function () {
        if (quiz.index < quiz.limit - 1) {
          quiz.index += 1;
          quiz.selected = null;
          renderQuiz();
        } else {
          quiz.finished = true;
          const score = quiz.answers.reduce((sum, answer, idx) => {
            return sum + (quiz.deck.questions[idx].correctAnswerIndex === answer ? 1 : 0);
          }, 0);
          recordAttempt(quiz.deck.id, quiz.deck.name, score, quiz.limit);
          renderResults();
        }
      });
    }
  }

  function renderResults() {
    const quiz = state.quiz;
    const score = quiz.answers.reduce((sum, answer, idx) => {
      return sum + (quiz.deck.questions[idx].correctAnswerIndex === answer ? 1 : 0);
    }, 0);
    const items = quiz.deck.questions.slice(0, quiz.limit).map((question, idx) => {
      const user = quiz.answers[idx];
      const ok = user === question.correctAnswerIndex;
      return (
        '<article class="card result-item ' + (ok ? 'ok' : 'bad') + '">' +
          '<h3>Question ' + (idx + 1) + '</h3>' +
          '<p>' + escapeHtml(question.question) + '</p>' +
          '<p>Your answer: ' + escapeHtml(question.answers[user] || 'None') + '</p>' +
          '<p>Correct answer: ' + escapeHtml(question.answers[question.correctAnswerIndex]) + '</p>' +
          '<p><strong>Rationale:</strong> ' + escapeHtml(question.rationale) + '</p>' +
        '</article>'
      );
    }).join('');

    main.innerHTML =
      '<section class="panel legal" data-testid="results">' +
        '<h1>Results review</h1>' +
        '<p>' + escapeHtml(quiz.deck.name) + ': ' + score + ' / ' + quiz.limit + '</p>' +
        '<p><button class="btn" id="retry-quiz">Retry</button> <a class="btn" href="#/progress">View progress</a> <a class="btn" href="#/print/' + quiz.deck.id + '">Print cards</a></p>' +
      '</section>' +
      '<div class="results-list">' + items + '</div>' +
      (quiz.lockedRemainder ? paywallHtml('deck') : '');

    document.getElementById('retry-quiz').addEventListener('click', function () {
      startQuiz(quiz.deck.id);
    });
  }

  function renderPrint(deckId) {
    const deck = state.decks.find((item) => item.id === deckId);
    if (!deck) {
      main.innerHTML = '<p>Deck not found.</p>';
      return;
    }
    const limit = visibleQuestionCount(deck);
    const cards = deck.questions.slice(0, limit).map((question, idx) => {
      return (
        '<article class="card print-card">' +
          '<p class="meta">' + escapeHtml(deck.name) + ' · Card ' + (idx + 1) + '</p>' +
          '<h2>' + escapeHtml(question.question) + '</h2>' +
          '<p><strong>Answer:</strong> ' + escapeHtml(question.answers[question.correctAnswerIndex]) + '</p>' +
          '<p><strong>Rationale:</strong> ' + escapeHtml(question.rationale) + '</p>' +
        '</article>'
      );
    }).join('');
    main.innerHTML =
      '<div class="no-print section-head"><div><h1>Printable cards</h1><p class="meta">' + escapeHtml(deck.name) + '</p></div>' +
      '<button class="btn btn-primary" id="print-now">Print</button></div>' +
      '<div class="print-sheet" data-testid="print-sheet">' + cards + '</div>' +
      (limit < deck.questions.length ? paywallHtml('deck') : '');
    document.getElementById('print-now').addEventListener('click', function () { window.print(); });
  }

  function startChallenge() {
    state.challengeState = {
      index: 0,
      score: 0,
      placed: null,
      selected: null,
      finished: false,
      scored: {},
    };
    renderChallenge();
  }

  function renderChallenge() {
    const cs = state.challengeState;
    if (!cs) startChallenge();
    const current = state.challengeState;
    if (current.finished) {
      main.innerHTML =
        '<section class="panel legal" data-testid="challenge-complete">' +
          '<h1>Challenge complete</h1>' +
          '<p>You scored ' + current.score + ' / ' + state.challenge.length + '.</p>' +
          '<p><button class="btn btn-primary" id="restart-challenge">Try again</button> <a class="btn" href="#/">Home</a></p>' +
        '</section>';
      document.getElementById('restart-challenge').addEventListener('click', startChallenge);
      recordAttempt('p1-math-challenge', 'Primary 1 Maths Challenge', current.score, state.challenge.length);
      return;
    }

    const q = state.challenge[current.index];
    const visual = q.visual
      ? '<div class="challenge-visual">' + Array.from({ length: q.visual.count }).map(function () {
          return '<div class="token">' + escapeHtml(q.visual.content) + '</div>';
        }).join('') + '</div>'
      : '';
    const placedItem = q.items.find(function (item) { return item.id === current.placed; });
    const answered = Boolean(current.placed);
    const correct = answered && current.placed === q.target.correctItemId;
    const items = answered ? '' : q.items.map(function (item) {
      return '<button class="drag-item' + (current.selected === item.id ? ' selected' : '') + '" draggable="true" data-item="' + item.id + '">' + escapeHtml(item.text) + '</button>';
    }).join('');

    main.innerHTML =
      '<section class="panel legal" data-testid="math-challenge">' +
        '<p class="pill">Free in full</p>' +
        '<h1>Primary 1 Maths Challenge</h1>' +
        '<p class="meta">Question ' + (current.index + 1) + ' of ' + state.challenge.length + ' · Drag an answer into the box, or tap an answer and then the box.</p>' +
        '<div class="progress-bar"><span style="width:' + ((current.index / state.challenge.length) * 100) + '%"></span></div>' +
        '<p>' + escapeHtml(q.prompt).replace(/\n/g, '<br>') + '</p>' +
        visual +
        '<div class="drop-target" id="drop-target" data-testid="drop-target">' + (placedItem ? escapeHtml(placedItem.text) : 'Drop or tap answer here') + '</div>' +
        '<div class="drag-row">' + items + '</div>' +
        (answered ? '<p data-testid="challenge-feedback">' + (correct ? "That's right!" : 'Not quite. Try again.') + '</p>' : '') +
        '<div class="challenge-actions">' +
          '<button class="btn" id="challenge-prev"' + (current.index === 0 ? ' disabled' : '') + '>Previous</button>' +
          (!correct && answered ? '<button class="btn" id="challenge-retry">Try again</button>' : '') +
          '<button class="btn btn-primary" id="challenge-next"' + (correct ? '' : ' disabled') + '>Next</button>' +
        '</div>' +
      '</section>';

    const target = document.getElementById('drop-target');
    function place(itemId) {
      if (current.placed) return;
      current.placed = itemId;
      current.selected = null;
      renderChallenge();
    }
    target.addEventListener('dragover', function (event) {
      event.preventDefault();
      target.classList.add('over');
    });
    target.addEventListener('dragleave', function () { target.classList.remove('over'); });
    target.addEventListener('drop', function (event) {
      event.preventDefault();
      place(event.dataTransfer.getData('text/plain'));
    });
    target.addEventListener('click', function () {
      if (current.selected) place(current.selected);
    });
    main.querySelectorAll('[data-item]').forEach(function (button) {
      button.addEventListener('click', function () {
        current.selected = button.getAttribute('data-item');
        renderChallenge();
      });
      button.addEventListener('dragstart', function (event) {
        event.dataTransfer.setData('text/plain', button.getAttribute('data-item'));
      });
    });
    document.getElementById('challenge-prev').addEventListener('click', function () {
      if (current.index > 0) {
        current.index -= 1;
        current.placed = null;
        current.selected = null;
        renderChallenge();
      }
    });
    const retry = document.getElementById('challenge-retry');
    if (retry) {
      retry.addEventListener('click', function () {
        current.placed = null;
        renderChallenge();
      });
    }
    document.getElementById('challenge-next').addEventListener('click', function () {
      if (current.placed === q.target.correctItemId && !current.scored[q.id]) {
        current.score += 1;
        current.scored[q.id] = true;
      }
      if (current.index < state.challenge.length - 1) {
        current.index += 1;
        current.placed = null;
        current.selected = null;
        renderChallenge();
      } else {
        current.finished = true;
        renderChallenge();
      }
    });
  }

  function renderNotes() {
    const cards = state.generatedNotes;
    const shown = cards.slice(0, visibleNoteCount(cards));
    const cardHtml = shown.map(function (card, idx) {
      return (
        '<article class="card flashcard" data-testid="note-card">' +
          '<p class="meta">Card ' + (idx + 1) + '</p>' +
          '<p class="blank">' + escapeHtml(card.prompt) + '</p>' +
          '<p><strong>Answer:</strong> ' + escapeHtml(card.answer) + '</p>' +
          '<p class="source-quote">Source sentence: "' + escapeHtml(card.source) + '"</p>' +
        '</article>'
      );
    }).join('');

    main.innerHTML =
      '<section class="panel legal notes-form">' +
        '<h1>Notes to cards</h1>' +
        '<p>Paste your notes. This maker splits the text into sentences and builds fill-in-the-blank cards that quote the source sentence. It runs locally in the browser with no server-side AI required and no API keys.</p>' +
        '<label for="notes-input">Your notes</label>' +
        '<textarea id="notes-input" data-testid="notes-input" placeholder="Paste complete sentences from your notes.">' + escapeHtml(state.notesInput) + '</textarea>' +
        '<p><button class="btn btn-primary" id="make-cards" data-testid="make-cards">Make cards</button></p>' +
      '</section>' +
      (cards.length
        ? '<p class="meta" data-testid="note-count">Showing ' + shown.length + ' of ' + cards.length + ' generated cards.</p><div class="results-list">' + cardHtml + '</div>'
        : '') +
      (cards.length > shown.length ? paywallHtml('notes') : '');

    document.getElementById('make-cards').addEventListener('click', function () {
      state.notesInput = document.getElementById('notes-input').value;
      state.generatedNotes = window.ExamTutorNotes.generateCardsFromNotes(state.notesInput);
      try { localStorage.setItem(NOTES_KEY, JSON.stringify({ notes: state.notesInput, cards: state.generatedNotes })); } catch (err) {}
      renderNotes();
    });
  }

  function renderProgress() {
    const progress = loadProgress();
    const rows = Object.keys(progress).sort().map(function (id) {
      const row = progress[id];
      const avg = row.total ? Math.round((row.correct / row.total) * 100) : 0;
      return '<tr><td>' + escapeHtml(row.name) + '</td><td>' + row.attempts + '</td><td>' + row.lastScore + ' / ' + row.lastTotal + '</td><td>' + row.best + '%</td><td>' + avg + '%</td></tr>';
    }).join('');
    main.innerHTML =
      '<section class="panel legal">' +
        '<h1>Progress</h1>' +
        '<p>Scores stay in this browser using local storage. Nothing is sent to a server.</p>' +
        (rows
          ? '<table class="progress-table" data-testid="progress-table"><thead><tr><th>Deck</th><th>Attempts</th><th>Last score</th><th>Best</th><th>Average</th></tr></thead><tbody>' + rows + '</tbody></table>'
          : '<p data-testid="progress-empty">No quizzes finished yet. Complete a deck to see progress here.</p>') +
      '</section>';
  }

  function renderRefund() {
    main.innerHTML =
      '<article class="panel legal" data-testid="refund-policy">' +
        '<h1>Refund policy</h1>' +
        '<p>Exam Tutor full access is a digital product delivered immediately in the browser after unlock.</p>' +
        '<p>Because the product is digital and access is granted as soon as the unlock is applied, <strong>no refunds are available after download or unlock</strong>.</p>' +
        '<p>If you paid and the unlock did not apply, contact <a href="mailto:' + SUPPORT + '">' + SUPPORT + '</a> with your Stripe receipt. We will restore access when the payment can be confirmed.</p>' +
        '<p>This policy does not affect any rights you may have under applicable consumer law.</p>' +
      '</article>';
  }

  function render() {
    updateChrome();
    const route = parseRoute();
    state.route = route;
    setActiveNav(route);
    if (route === '/' || route === '') renderHome();
    else if (route === '/decks') renderDecks();
    else if (route.startsWith('/quiz/')) startQuiz(route.slice('/quiz/'.length));
    else if (route.startsWith('/print/')) renderPrint(route.slice('/print/'.length));
    else if (route === '/challenge') startChallenge();
    else if (route === '/notes') renderNotes();
    else if (route === '/progress') renderProgress();
    else if (route === '/refund') renderRefund();
    else main.innerHTML = '<p>Page not found. <a href="#/">Go home</a>.</p>';
  }

  async function boot() {
    applyUnlockFromUrl();
    const [deckRes, challengeRes] = await Promise.all([
      fetch('data/decks.json'),
      fetch('data/math-challenge.json'),
    ]);
    if (!deckRes.ok || !challengeRes.ok) {
      main.innerHTML = '<p>Could not load study content.</p>';
      return;
    }
    const deckData = await deckRes.json();
    const challengeData = await challengeRes.json();
    state.decks = deckData.decks;
    state.challenge = challengeData.questions;
    try {
      const stored = JSON.parse(localStorage.getItem(NOTES_KEY) || 'null');
      if (stored && stored.notes) {
        state.notesInput = stored.notes;
        state.generatedNotes = stored.cards || [];
      }
    } catch (err) {}
    render();
  }

  window.addEventListener('hashchange', render);
  boot();
})();
