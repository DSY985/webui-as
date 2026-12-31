(function(global) {
  'use strict';

  const VERSION = '1.2.0';
  const document = global.document;
  const LANGUAGES = {
    ru: 'ru', russian: 'ru', en: 'en', english: 'en',
    th: 'th', thai: 'th', 'th-th': 'th',
    zh: 'zh-CN', 'zh-cn': 'zh-CN', chinese_simplified: 'zh-CN'
  };
  const PATTERNS = {
    ru: /[А-Яа-яЁё]/, en: /[A-Za-z\u00c0-\u024f]/,
    th: /[\u0e01-\u0e3a\u0e40-\u0e4e]/, 'zh-CN': /[\u3400-\u9fff]/
  };
  const MAX_SCAN = 16000;
  const MAX_TARGETS = 40;
  const MAX_CACHE = 256;
  const MAX_CACHE_UNITS = 131072;
  const MAX_ATTEMPTS = 3;
  let config;
  let session = null;
  let lastError = '';

  // Re-injection must release the previous runtime's observers and requests.
  if (global.__arkTranslationSdk) global.__arkTranslationSdk.disable();

  function boundedNumber(value, fallback, minimum, maximum) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.floor(Math.max(minimum, Math.min(maximum, number))) : fallback;
  }

  function language(value) {
    return LANGUAGES[String(value || '').toLowerCase()] || '';
  }

  function strings(value) {
    return Array.isArray(value) ? value.filter((item) => typeof item === 'string' && item) : [];
  }

  function normalize(raw) {
    const value = raw && typeof raw === 'object' ? raw : {};
    return {
      engine: 'translation-sdk-v1',
      sourceLanguage: value.sourceLanguage || 'ru',
      targetLanguage: value.targetLanguage || 'chinese_simplified',
      translationMode: ['once', 'auto', 'dynamic'].includes(value.translationMode)
        ? value.translationMode : 'auto',
      ignoreClasses: strings(value.ignoreClasses),
      ignoreTags: strings(value.ignoreTags).map((tag) => tag.toLowerCase()),
      ignoreSelectors: strings(value.ignoreSelectors),
      maxTranslationTextLength: boundedNumber(value.maxTranslationTextLength, 800, 80, 1000),
      translateConcurrency: boundedNumber(value.translateConcurrency, 4, 1, 4),
      translateFetchTimeoutMs: boundedNumber(value.translateFetchTimeoutMs, 3500, 500, 3500)
    };
  }

  function live(current) {
    return session === current && current.active;
  }

  function isExcludedElement(element) {
    if (!element || element.closest('script,style,noscript,svg,canvas,code,pre,input,textarea,' +
        '[translate="no"],.no-translate,[contenteditable]:not([contenteditable="false"])')) return true;
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      if (config.ignoreTags.includes(ancestor.localName) ||
          config.ignoreClasses.some((name) => ancestor.classList.contains(name))) return true;
    }
    return config.ignoreSelectors.some((selector) => {
      try { return !!element.closest(selector); } catch (_) { return false; }
    });
  }

  function viewportState(element, styles) {
    for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
      if (!styles.has(ancestor)) {
        const style = global.getComputedStyle(ancestor);
        styles.set(ancestor, ancestor.hidden || style.display === 'none' ||
          style.visibility === 'hidden' || style.visibility === 'collapse' || style.opacity === '0');
      }
      if (styles.get(ancestor)) return { near: false, visible: false, distance: Infinity };
    }
    const rect = element.getBoundingClientRect();
    const height = global.innerHeight || 0;
    const width = global.innerWidth || 0;
    const hasSize = rect.width > 0 && rect.height > 0;
    const visible = hasSize && rect.bottom > 0 && rect.top < height && rect.right > 0 && rect.left < width;
    return {
      visible,
      near: hasSize && rect.bottom > -500 && rect.top < height + 900 && rect.right > -200 && rect.left < width + 200,
      distance: visible ? 0 : Math.max(0, rect.top - height, -rect.bottom, rect.left - width, -rect.right)
    };
  }

  function scan(current, collect) {
    const targets = [];
    const styles = new WeakMap();
    const pattern = PATTERNS[language(config.sourceLanguage)];
    const root = document.body || document.documentElement;
    let translated = 0;
    let remaining = 0;
    let scanned = 0;
    let retryAt = Infinity;
    let truncated = false;
    if (!root || !pattern) return { targets, translated, remaining, retryAt, truncated };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (++scanned > MAX_SCAN) { truncated = true; break; }
      const node = walker.currentNode;
      const element = node.parentElement;
      if (isExcludedElement(element)) continue;
      const raw = String(node.nodeValue || '');
      const record = current && current.records.get(node);
      const owned = record && raw === record.translated;
      if (!owned && !pattern.test(raw)) continue;
      const view = viewportState(element, styles);
      if (view.visible) {
        if (owned) translated += 1;
        else remaining += 1;
      }
      if (!collect || owned || !view.near) continue;
      const failure = current.failures.get(node);
      if (failure && failure.raw === raw) {
        if (failure.attempts >= MAX_ATTEMPTS) continue;
        if (failure.retryAt > Date.now()) { retryAt = Math.min(retryAt, failure.retryAt); continue; }
      }
      // A bounded candidate set still gives on-screen nodes priority over prefetch.
      targets.push({ node, raw, visible: view.visible, distance: view.distance });
      if (targets.length > MAX_TARGETS * 2) {
        targets.sort((a, b) => a.distance - b.distance);
        targets.length = MAX_TARGETS;
      }
    }
    targets.sort((a, b) => a.distance - b.distance);
    return { targets: targets.slice(0, MAX_TARGETS), translated, remaining, retryAt, truncated };
  }

  function setRuntimeState(executing) {
    global.__arkTranslateBootstrapped = true;
    global.__arkTranslateLibraryLoaded = !!global.translate;
    global.__arkSourceLanguage = config.sourceLanguage;
    global.__arkTargetLanguage = session ? config.targetLanguage : config.sourceLanguage;
    global.__arkPendingTranslation = executing;
    global.__arkExecutingTranslation = executing;
    global.__arkViewportTranslationRunning = executing;
  }

  function updateStats(mode, changed, targets, startedAt) {
    const snapshot = scan(session, false);
    const total = snapshot.translated + snapshot.remaining;
    global.__arkTranslationStats = {
      sdkVersion: VERSION, layer: 'js-dom', engine: 'sdk-dom', provider: 'google',
      scope: 'web-text', imageCoverage: 'not-measured', scanTruncated: snapshot.truncated,
      lastMode: mode, lastTargets: targets, lastChanged: changed,
      lastElapsedMs: Math.max(0, Date.now() - startedAt),
      visibleTranslated: snapshot.translated, visibleUntranslated: snapshot.remaining,
      visibleCoverage: total > 0 ? snapshot.translated / total : null,
      lastError
    };
  }

  function graphemes(text, source) {
    if (global.Intl && typeof global.Intl.Segmenter === 'function') {
      return Array.from(new global.Intl.Segmenter(source, { granularity: 'grapheme' }).segment(text),
        (part) => part.segment);
    }
    // Older ArkWeb: never split surrogate pairs, common combining/Thai marks or ZWJ sequences.
    const parts = [];
    for (const point of Array.from(text)) {
      const mark = /[\p{M}\uFE0E\uFE0F\u{1F3FB}-\u{1F3FF}]/u.test(point);
      if (parts.length && (mark || point === '\u200d' || parts[parts.length - 1].endsWith('\u200d'))) {
        parts[parts.length - 1] += point;
      } else parts.push(point);
    }
    return parts;
  }

  function splitText(text, current) {
    const parts = graphemes(text, current.source);
    const chunks = [];
    let buffer = '';
    let boundary = 0;
    for (const part of parts) {
      if (part.length > config.maxTranslationTextLength) throw new Error('text-bound');
      if (buffer.length + part.length > config.maxTranslationTextLength) {
        const cut = boundary >= buffer.length / 2 ? boundary : buffer.length;
        chunks.push(buffer.slice(0, cut));
        buffer = buffer.slice(cut);
        boundary = 0;
        if (buffer.length + part.length > config.maxTranslationTextLength) {
          chunks.push(buffer); buffer = '';
        }
      }
      buffer += part;
      if (/[\s.!?。！？]$/.test(part)) boundary = buffer.length;
    }
    if (buffer) chunks.push(buffer);
    return chunks;
  }

  function providerRequest(text, current) {
    return new Promise((resolve, reject) => {
      const abort = typeof global.AbortController === 'function' ? new global.AbortController() : null;
      let settled = false;
      let timer;
      function finish(error, value) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        current.cancellations.delete(cancel);
        if (error) { if (abort) abort.abort(); reject(new Error(error)); }
        else resolve(value);
      }
      function cancel() { finish('cancelled'); }
      current.cancellations.add(cancel);
      timer = setTimeout(() => finish('timeout'), config.translateFetchTimeoutMs);
      const url = 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=' +
        encodeURIComponent(current.source) + '&tl=' + encodeURIComponent(current.target) +
        '&q=' + encodeURIComponent(text);
      // The timeout includes body decoding. Errors never include a URL or source text.
      Promise.resolve().then(() => {
        if (!live(current)) throw new Error('cancelled');
        return global.fetch(url, { signal: abort ? abort.signal : undefined,
          credentials: 'omit', redirect: 'error' });
      }).then(async (response) => {
        if (settled) return;
        if (!response.ok) {
          if (response.status === 403 || response.status === 429) {
            current.blockedUntil = Date.now() + 300000;
          }
          finish('http-' + Number(response.status));
          return;
        }
        const data = await response.json();
        if (!Array.isArray(data) || typeof data[0] !== 'string' || !data[0].trim() || data[0].trim() === text) {
          finish('invalid-response'); return;
        }
        finish(null, data[0].trim());
      }).catch(() => finish('transport'));
    });
  }

  async function translateChunk(text, current) {
    const key = JSON.stringify([current.source, current.target, text]);
    if (current.cache.has(key)) {
      const value = current.cache.get(key);
      current.cache.delete(key); current.cache.set(key, value);
      return value;
    }
    if (current.inflight.has(key)) return current.inflight.get(key);
    if (Date.now() < current.blockedUntil) throw new Error('provider-cooldown');
    const job = providerRequest(text, current).then((translated) => {
      if (live(current) && key.length + translated.length <= MAX_CACHE_UNITS) {
        current.cache.set(key, translated);
        current.cacheUnits += key.length + translated.length;
        while (current.cache.size > MAX_CACHE || current.cacheUnits > MAX_CACHE_UNITS) {
          const oldest = current.cache.keys().next().value;
          current.cacheUnits -= oldest.length + current.cache.get(oldest).length;
          current.cache.delete(oldest);
        }
      }
      return translated;
    }).finally(() => current.inflight.delete(key));
    current.inflight.set(key, job);
    return job;
  }

  async function translateText(raw, current) {
    const chunks = splitText(raw, current);
    const results = [];
    for (const chunk of chunks) {
      if (!live(current)) throw new Error('cancelled');
      const text = chunk.trim();
      if (!PATTERNS[current.source].test(text)) { results.push(chunk); continue; }
      const translated = await translateChunk(text, current);
      results.push(chunk.slice(0, chunk.length - chunk.trimStart().length) + translated +
        chunk.slice(chunk.trimEnd().length));
    }
    return results.join('');
  }

  async function runFallbackPass(current) {
    if (!live(current)) return;
    if (current.running) { current.queued = true; return; }
    current.running = true;
    current.queued = false;
    setRuntimeState(true);
    const startedAt = Date.now();
    for (const [node, record] of current.records) {
      if (!node.isConnected) {
        if (node.nodeValue === record.translated) node.nodeValue = record.original;
        current.records.delete(node);
      }
    }
    const batch = scan(current, true);
    let retryAt = batch.retryAt;
    let cursor = 0;
    let changed = 0;
    try {
      async function worker() {
        while (live(current) && cursor < batch.targets.length) {
          const target = batch.targets[cursor++];
          try {
            const translated = await translateText(target.raw, current);
            if (!live(current) || !target.node.isConnected || target.node.nodeValue !== target.raw ||
                isExcludedElement(target.node.parentElement)) continue;
            current.records.set(target.node, { original: target.raw, translated });
            target.node.nodeValue = translated;
            current.failures.delete(target.node);
            changed += 1;
          } catch (error) {
            if (!live(current)) return;
            const allowed = /^(timeout|transport|invalid-response|text-bound|provider-cooldown|http-\d+)$/;
            lastError = allowed.test(error.message) ? error.message : 'translation-failed';
            global.__arkTranslationSdkLastError = lastError;
            const prior = current.failures.get(target.node);
            const attempts = prior && prior.raw === target.raw ? prior.attempts + 1 : 1;
            const due = Math.max(Date.now() + 5000 * attempts, current.blockedUntil);
            current.failures.set(target.node, { raw: target.raw, attempts, retryAt: due });
            if (attempts < MAX_ATTEMPTS) retryAt = Math.min(retryAt, due);
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(config.translateConcurrency, batch.targets.length) }, worker));
    } finally {
      current.running = false;
      if (live(current)) {
        setRuntimeState(false);
        updateStats(config.translationMode, changed, batch.targets.length, startedAt);
        if (current.queued || batch.targets.length === MAX_TARGETS) scheduleFallbackPass(120);
        else if (Number.isFinite(retryAt)) scheduleFallbackPass(Math.max(120, retryAt - Date.now()));
      }
    }
  }

  function scheduleFallbackPass(delayMs) {
    const current = session;
    if (!current) return;
    if (current.running) { current.queued = true; return; }
    const due = Date.now() + delayMs;
    // Never push an existing deadline back while mutations keep arriving.
    if (current.timer && current.due <= due) return;
    if (current.timer) clearTimeout(current.timer);
    current.due = due;
    current.timer = setTimeout(() => {
      current.timer = 0;
      runFallbackPass(current);
    }, delayMs);
  }

  function activateFallback() {
    if (session) { scheduleFallbackPass(0); return; }
    const current = session = {
      active: true, source: language(config.sourceLanguage), target: language(config.targetLanguage),
      running: false, queued: false, timer: 0, due: 0, blockedUntil: 0,
      records: new Map(), failures: new WeakMap(), cache: new Map(), cacheUnits: 0,
      inflight: new Map(), cancellations: new Set(), listeners: [], observer: null
    };
    function listen(target, name, callback) {
      target.addEventListener(name, callback, true);
      current.listeners.push(() => target.removeEventListener(name, callback, true));
    }
    const wake = () => { if (live(current)) scheduleFallbackPass(120); };
    listen(document, 'DOMContentLoaded', wake);
    if (config.translationMode !== 'once') {
      for (const event of ['scroll', 'resize', 'orientationchange', 'click', 'load']) listen(global, event, wake);
      listen(document, 'visibilitychange', wake);
      if (typeof global.MutationObserver === 'function') {
        current.observer = new global.MutationObserver((mutations) => {
          if (!live(current)) return;
          const relevant = mutations.some((mutation) => {
            if (mutation.type === 'characterData') {
              const record = current.records.get(mutation.target);
              if (record && mutation.target.nodeValue === record.translated) return false;
            }
            const element = mutation.target.nodeType === 1 ? mutation.target : mutation.target.parentElement;
            return element && !isExcludedElement(element);
          });
          if (relevant) wake();
        });
        current.observer.observe(document, { childList: true, subtree: true, characterData: true,
          attributes: true, attributeFilter: ['class', 'style', 'hidden', 'translate', 'contenteditable'] });
      }
    }
    setRuntimeState(true);
    scheduleFallbackPass(0);
  }

  function restoreFallback() {
    const current = session;
    if (!current) return;
    session = null;
    current.active = false;
    if (current.timer) clearTimeout(current.timer);
    if (current.observer) current.observer.disconnect();
    current.listeners.forEach((remove) => remove());
    current.cancellations.forEach((cancel) => cancel());
    for (const [node, record] of current.records) {
      // A SPA may have reused the node; do not overwrite newer site content.
      if (node.nodeValue === record.translated) node.nodeValue = record.original;
    }
    current.records.clear();
    current.cache.clear();
    current.inflight.clear();
  }

  function configure(raw) {
    const next = normalize(raw);
    if (JSON.stringify(next) === JSON.stringify(config)) return api.getState();
    const enabled = !!session;
    restoreFallback();
    config = next;
    lastError = '';
    global.__arkTranslationSdkLastError = '';
    setRuntimeState(false);
    updateStats('configured', 0, 0, Date.now());
    if (enabled) enable();
    return api.getState();
  }

  function enable(targetLanguage) {
    if (targetLanguage && targetLanguage !== config.targetLanguage) {
      restoreFallback();
      config.targetLanguage = targetLanguage;
    }
    const source = language(config.sourceLanguage);
    const target = language(config.targetLanguage);
    if (!source || !target) {
      restoreFallback();
      lastError = global.__arkTranslationSdkLastError = 'unsupported-language';
      setRuntimeState(false);
      updateStats('error', 0, 0, Date.now());
      return 'unsupported-language';
    }
    if (source === target) return disable();
    lastError = global.__arkTranslationSdkLastError = '';
    activateFallback();
    return 'enabled';
  }

  function disable() {
    restoreFallback();
    setRuntimeState(false);
    updateStats('restore', 0, 0, Date.now());
    return 'disabled';
  }

  const api = {
    version: VERSION,
    install: configure,
    configure, enable, disable,
    reapply() {
      if (!session) return 'disabled';
      scheduleFallbackPass(0);
      return 'reapplying';
    },
    getState() {
      return { version: VERSION, enabled: !!session, sourceLanguage: config.sourceLanguage,
        targetLanguage: config.targetLanguage, mode: config.translationMode,
        layer: 'js-dom', provider: 'google', lastError };
    }
  };
  config = normalize({});
  global.__arkTranslationSdk = api;
  global.__arkApplyTranslation = function(target) {
    const source = language(config.sourceLanguage);
    return !target || (source && language(target) === source) ? disable() : enable(target);
  };
  global.__arkPreparePage = () => session ? api.reapply() : 'ready';
  setRuntimeState(false);
  updateStats('idle', 0, 0, Date.now());
})(window);
