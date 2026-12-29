(() => {
  const TOKEN_KEY = 'examtutor.accessToken';
  const ORDER_KEY = 'examtutor.orderId';
  const ANSWERS_KEY = 'examtutor.answers';

  const screens = {
    hero: document.getElementById('screen-hero'),
    notes: document.getElementById('screen-notes'),
    preview: document.getElementById('screen-preview'),
    status: document.getElementById('screen-status'),
    pack: document.getElementById('screen-pack'),
  };

  const notesEl = document.getElementById('notes');
  const titleEl = document.getElementById('title');
  const fileEl = document.getElementById('file');
  const ownEl = document.getElementById('own-notes');
  const adultEl = document.getElementById('adult');
  const countEl = document.getElementById('notes-count');

  function show(name) {
    for (const [key, el] of Object.entries(screens)) el.classList.toggle('active', key === name);
    window.scrollTo(0, 0);
  }

  function setError(id, message) {
    const el = document.getElementById(id);
    if (!message) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.textContent = message;
  }

  function answersFromForm() {
    return {
      title: titleEl.value.trim(),
      notes: notesEl.value,
      ownNotes: ownEl.checked,
      adult: adultEl.checked,
    };
  }

  function saveAnswers(answers) {
    sessionStorage.setItem(ANSWERS_KEY, JSON.stringify(answers));
  }

  function loadAnswers() {
    try { return JSON.parse(sessionStorage.getItem(ANSWERS_KEY) || 'null'); }
    catch { return null; }
  }

  function saveCheckout(orderId, token) {
    localStorage.setItem(ORDER_KEY, orderId);
    localStorage.setItem(TOKEN_KEY, token);
  }

  function token() { return localStorage.getItem(TOKEN_KEY) || ''; }
  function orderId() { return localStorage.getItem(ORDER_KEY) || ''; }

  async function api(path, { method = 'GET', body, auth = false } = {}) {
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (auth && token()) headers.Authorization = `Bearer ${token()}`;
    const res = await fetch(path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const type = res.headers.get('content-type') || '';
    const data = type.includes('application/json') ? await res.json() : await res.text();
    return { res, data };
  }

  function renderCards(target, cards, { preview }) {
    target.innerHTML = '';
    for (const card of cards) {
      const el = document.createElement('article');
      el.className = 'quiz-card';
      el.innerHTML = `<div class="n">Card ${card.n}</div><h3></h3>`;
      el.querySelector('h3').textContent = card.question;
      if (!preview) {
        const answer = document.createElement('p');
        answer.className = 'answer';
        answer.textContent = `Answer. ${card.answer}`;
        const rationale = document.createElement('p');
        rationale.className = 'rationale';
        rationale.textContent = `Why. ${card.rationale}`;
        el.append(answer, rationale);
        if (card.source) {
          const source = document.createElement('p');
          source.className = 'rationale';
          source.textContent = `From your notes. ${card.source}`;
          el.append(source);
        }
      } else {
        const locked = document.createElement('p');
        locked.className = 'rationale';
        locked.textContent = 'Answer and rationale are in the paid pack.';
        el.append(locked);
      }
      target.append(el);
    }
  }

  async function runPreview() {
    setError('notes-error', '');
    const answers = answersFromForm();
    saveAnswers(answers);
    const { res, data } = await api('/api/preview', { method: 'POST', body: { answers } });
    if (!res.ok) {
      const details = Array.isArray(data.errors) && data.errors.length
        ? data.errors.join(' ')
        : (data.message || 'Could not build a preview.');
      setError('notes-error', details);
      return;
    }
    if (data.screening?.status !== 'ok' || !data.preview) {
      setError('notes-error', data.screening?.message || 'Confirm the notes are yours and that you are an adult.');
      return;
    }
    document.getElementById('preview-summary').textContent =
      `Two sample questions from “${data.preview.title}”. The full pack has about ${data.preview.totalCards} cards.`;
    renderCards(document.getElementById('preview-cards'), data.preview.cards, { preview: true });
    show('preview');
  }

  async function runCheckout() {
    setError('checkout-error', '');
    const answers = loadAnswers() || answersFromForm();
    const { res, data } = await api('/api/checkout', { method: 'POST', body: { answers } });
    if (!res.ok) {
      setError('checkout-error', data.message || 'Could not start checkout.');
      return;
    }
    saveCheckout(data.orderId, data.accessToken);
    window.location.href = data.checkoutUrl;
  }

  async function loadPack() {
    const { res, data } = await api('/api/pack', { auth: true });
    if (res.status === 503 && data.retry) {
      document.getElementById('btn-retry').hidden = false;
      setError('pack-message', data.message);
      show('pack');
      return;
    }
    if (!res.ok) {
      document.getElementById('status-message').textContent = data.message || 'The pack is not ready yet.';
      document.getElementById('btn-status-retry').hidden = false;
      show('status');
      return;
    }
    document.getElementById('btn-retry').hidden = true;
    setError('pack-message', '');
    document.getElementById('pack-summary').textContent =
      `${data.pack.cardCount} cards from your notes. Print them or download the printable file.`;
    renderCards(document.getElementById('pack-cards'), data.pack.cards, { preview: false });
    show('pack');
  }

  async function pollPaid() {
    document.getElementById('status-message').textContent = 'Checking your order.';
    document.getElementById('btn-status-retry').hidden = true;
    show('status');
    for (let i = 0; i < 12; i += 1) {
      const { res, data } = await api(`/api/order-status?orderId=${encodeURIComponent(orderId())}`, { auth: true });
      if (res.ok && data.status === 'paid') {
        await loadPack();
        return;
      }
      if (res.ok && data.status === 'refunded') {
        document.getElementById('status-message').textContent = 'This order was refunded, so the pack is no longer available.';
        return;
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    document.getElementById('status-message').textContent =
      'Payment is not confirmed yet. If you already paid, wait a moment and check again. The email link also opens the pack.';
    document.getElementById('btn-status-retry').hidden = false;
  }

  async function openSignedLink(params) {
    const order = params.get('orderId');
    const sig = params.get('sig');
    show('status');
    document.getElementById('status-message').textContent = 'Opening your pack.';
    const { res, data } = await api(`/api/download/pack?orderId=${encodeURIComponent(order)}&sig=${encodeURIComponent(sig)}`);
    if (!res.ok) {
      document.getElementById('status-message').textContent = data.message || 'That download link is not valid.';
      document.getElementById('btn-status-retry').hidden = true;
      return;
    }
    document.getElementById('pack-summary').textContent =
      `${data.pack.cardCount} cards from your notes. Print them or download the printable file.`;
    renderCards(document.getElementById('pack-cards'), data.pack.cards, { preview: false });
    document.getElementById('btn-download').onclick = () => {
      window.location.href = `/api/download?orderId=${encodeURIComponent(order)}&sig=${encodeURIComponent(sig)}`;
    };
    show('pack');
  }

  notesEl.addEventListener('input', () => {
    countEl.textContent = `${notesEl.value.length} / 12000`;
  });

  fileEl.addEventListener('change', async () => {
    const file = fileEl.files?.[0];
    if (!file) return;
    const text = await file.text();
    notesEl.value = text.slice(0, 12000);
    countEl.textContent = `${notesEl.value.length} / 12000`;
  });

  document.getElementById('btn-start').addEventListener('click', () => show('notes'));
  document.getElementById('btn-notes-back').addEventListener('click', () => show('hero'));
  document.getElementById('btn-preview').addEventListener('click', () => { runPreview().catch(() => setError('notes-error', 'Could not reach the server.')); });
  document.getElementById('btn-edit').addEventListener('click', () => show('notes'));
  document.getElementById('btn-checkout').addEventListener('click', () => { runCheckout().catch(() => setError('checkout-error', 'Could not reach the server.')); });
  document.getElementById('btn-status-retry').addEventListener('click', () => { pollPaid().catch(() => {}); });
  document.getElementById('btn-status-home').addEventListener('click', () => show('hero'));
  document.getElementById('btn-print').addEventListener('click', () => window.print());
  document.getElementById('btn-retry').addEventListener('click', () => { loadPack().catch(() => {}); });
  document.getElementById('btn-download').addEventListener('click', async () => {
    const res = await fetch('/api/pack.html', { headers: { Authorization: `Bearer ${token()}` } });
    if (!res.ok) {
      setError('pack-message', 'Could not download the pack. Retry if payment already went through.');
      document.getElementById('btn-retry').hidden = false;
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'examtutor-quiz-cards.html';
    a.click();
    URL.revokeObjectURL(url);
  });

  const legal = {
    disclaimer: {
      title: 'Disclaimer',
      body: '<p>ExamTutor is a study aid for adults. It builds quiz cards from the notes you submit. It is not an official exam, not teaching, and not a promise of any mark or result.</p>',
    },
    terms: {
      title: 'Terms',
      body: '<p>You confirm the notes are yours and that you are an adult. One payment buys one printable pack. There is no account, no subscription, and no sharing feature. Exam dumps and published papers are refused.</p>',
    },
    refunds: {
      title: 'Refunds',
      body: '<p><strong>[OWNER PLACEHOLDER: refund policy wording is not decided. Do not invent a refund policy.]</strong></p>',
    },
  };
  document.querySelectorAll('[data-legal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = legal[btn.getAttribute('data-legal')];
      document.getElementById('legal-title').textContent = item.title;
      document.getElementById('legal-body').innerHTML = item.body;
      document.getElementById('legal-dialog').showModal();
    });
  });
  document.getElementById('btn-legal-close').addEventListener('click', () => {
    document.getElementById('legal-dialog').close();
  });

  const params = new URLSearchParams(window.location.search);
  if (params.get('orderId') && params.get('sig')) {
    openSignedLink(params).catch(() => {
      document.getElementById('status-message').textContent = 'Could not open that download link.';
      show('status');
    });
  } else if (params.get('orderId') && token()) {
    pollPaid().catch(() => {
      document.getElementById('status-message').textContent = 'Could not check the order.';
      show('status');
    });
  } else if (params.get('checkout') === 'cancelled') {
    show('notes');
    const saved = loadAnswers();
    if (saved) {
      titleEl.value = saved.title || '';
      notesEl.value = saved.notes || '';
      ownEl.checked = Boolean(saved.ownNotes);
      adultEl.checked = Boolean(saved.adult);
    }
  } else {
    const saved = loadAnswers();
    if (saved) {
      titleEl.value = saved.title || '';
      notesEl.value = saved.notes || '';
      ownEl.checked = Boolean(saved.ownNotes);
      adultEl.checked = Boolean(saved.adult);
      countEl.textContent = `${notesEl.value.length} / 12000`;
    }
  }
})();
