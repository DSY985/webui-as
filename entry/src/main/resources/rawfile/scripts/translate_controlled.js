// Controlled, viewport-prioritized runtime. Install is separate from activation.
var version = 'afisha-controlled-3';
if (window.__arkControlledTranslation && window.__arkControlledTranslation.version === version) return 'installed';
if (window.__arkControlledTranslation && typeof window.__arkControlledTranslation.disable === 'function') window.__arkControlledTranslation.disable();
var sourceLanguage = ({ ru: 'ru', russian: 'ru', auto: 'ru' })[config.sourceLanguage];
var enabled = false, generation = 0, route = location.href;
var records = new WeakMap(), originals = new Set(), jobs = new Map(), cache = new Map(), failures = new Map();
var controllers = new Set(), dirtyRoots = new Set(), scanTasks = [], listeners = [];
var observer = null, observerRoot = null, timer = null, scanTimer = null, retryTimer = null, completionTimer = null;
var active = 0, lastScanAt = 0, lastStatsAt = 0, provider = '';
var providerUntil = Object.create(null), edgeToken = '', edgeTokenUntil = 0, edgeAuth = null;
var concurrency = Math.max(1, Math.min(config.translateConcurrency || 4, 6));
var stats = { enabled: false, state: 'off', requested: 0, applied: 0, failed: 0, stale: 0,
    scans: 0, provider: '', pending: 0, active: 0, visibleTranslated: 0, visibleUntranslated: 0, visibleCoverage: null };
var vocabulary = Object.create(null);
Object.keys(config.preVocabularyMap || {}).concat(Object.keys(config.fallbackDictionary || {})).forEach(function (key) {
    vocabulary[normalize(key).toLocaleLowerCase('ru')] =
        (config.fallbackDictionary || {})[key] || (config.preVocabularyMap || {})[key];
});
var unsafe = 'script,style,noscript,svg,canvas,code,pre,input,textarea,select,' +
    '[contenteditable]:not([contenteditable="false"]),.no-translate,[translate="no"],' +
    '[data-private],[data-translation-private],[class*="chat-message"],[data-message-id]';

// Afisha-owned advisory. It is local UI, never provider input or page state.
var titleNotices = new Map(), titleNoticeTimer = null;
var titleNoticeText = '活动名称为自动翻译，可能存在偏差。';
function paintedTitle(el) {
    if (!el || !el.isConnected || el.closest('[hidden],header,nav,form,[role="dialog"],[aria-modal="true"],[data-private],[data-translation-private]')) return false;
    var rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    for (var parent = el; parent && parent !== document.documentElement; parent = parent.parentElement) {
        var style = getComputedStyle(parent);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
}
function activityTitleAnchors() {
    if (!/^(www\.)?afisha\.ru$/i.test(location.hostname) || !allowedPage() ||
        !/^\/(movie|performance|concert|exhibition|sport|excursion)\/[^/]+(?:\/|$)/i.test(location.pathname)) return [];
    var result = [];
    document.querySelectorAll('[data-test="COVER"]').forEach(function (cover) {
        if (!paintedTitle(cover) || cover.closest('[data-test="ITEM"]')) return;
        // Current desktop/expanded DOM: the activity name is inside this h1.
        cover.querySelectorAll('h1').forEach(function (heading) {
            var name = heading.querySelector('[data-test="ITEM-NAME"]') ||
                (heading.matches('[data-test="ITEM-NAME"]') ? heading : null);
            if (name && paintedTitle(name) && result.indexOf(heading) < 0) result.push(heading);
        });
        // Current Phone-UA DOM: cover and the primary detail section are siblings;
        // the name uses the site's explicit display font, with no h1 or stable name attribute.
        if (result.length) return;
        for (var container = cover.parentElement, depth = 0; container && depth < 3;
            container = container.parentElement, depth++) {
            var names = container.querySelectorAll('section[data-test="SECTION"] > div[style*="Afisha Display"]');
            var name = Array.prototype.find.call(names, function (el) {
                return !el.closest('[data-test="ITEM"]') && !!el.querySelector('span') && paintedTitle(el);
            });
            if (name) { if (result.indexOf(name) < 0) result.push(name); break; }
        }
    });
    return result;
}
function clearTitleNotices() {
    if (titleNoticeTimer !== null) clearTimeout(titleNoticeTimer);
    titleNoticeTimer = null;
    titleNotices.forEach(function (notice) { notice.remove(); });
    titleNotices.clear();
}
function syncTitleNotices() {
    var anchors = enabled ? activityTitleAnchors() : [];
    titleNotices.forEach(function (notice, anchor) {
        if (anchors.indexOf(anchor) < 0 || !notice.isConnected) {
            notice.remove(); titleNotices.delete(anchor);
        }
    });
    anchors.forEach(function (anchor) {
        var notice = titleNotices.get(anchor);
        if (!notice) {
            notice = document.createElement('p');
            notice.setAttribute('data-ark-afisha-title-notice', '1');
            notice.setAttribute('role', 'note');
            notice.setAttribute('translate', 'no');
            notice.className = 'no-translate';
            notice.textContent = titleNoticeText;
            notice.style.cssText = 'display:block;box-sizing:border-box;max-width:100%;margin:8px 0 12px;font-size:14px;font-weight:400;line-height:1.5;letter-spacing:normal;white-space:normal;overflow-wrap:anywhere;align-self:stretch;flex:0 0 auto';
            titleNotices.set(anchor, notice);
        }
        var name = anchor.querySelector('[data-test="ITEM-NAME"]') || anchor;
        var color = getComputedStyle(name).color;
        if (notice.style.color !== color) notice.style.color = color;
        if (anchor.nextElementSibling !== notice) anchor.insertAdjacentElement('afterend', notice);
    });
}
function scheduleTitleNotices() {
    if (!enabled || titleNoticeTimer !== null) return;
    titleNoticeTimer = setTimeout(function () { titleNoticeTimer = null; syncTitleNotices(); }, 0);
}

function normalize(value) { return String(value || '').replace(/\s+/g, ' ').trim(); }
function eligible(text) { return /[А-Яа-яЁё]/.test(text) && text.length <= 16000; }
function allowedPage() {
    return /(^|\.)afisha\.ru$/i.test(location.hostname) &&
        !/(^|\/)(pay|payment|checkout|auth|login)(\/|$)/i.test(location.pathname);
}
function visible(el, padding, textNode) {
    // Afisha marks visible duplicate section headers aria-hidden for screen readers.
    // Accessibility visibility is independent of whether text is painted onscreen.
    if (!el || !el.isConnected || el.closest('[hidden]')) return false;
    var r = el.getBoundingClientRect();
    // display:contents and zero-size inline wrappers still render their text.
    if ((r.width <= 0 || r.height <= 0) && textNode && textNode.nodeType === 3) {
        var range = document.createRange();
        range.selectNodeContents(textNode);
        r = range.getBoundingClientRect();
    }
    if (r.width <= 0 || r.height <= 0 || r.bottom < -padding || r.top > innerHeight + padding ||
        r.right < -padding || r.left > innerWidth + padding) return false;
    var style = getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
}
function read(rec) { return rec.attribute ? rec.node.getAttribute(rec.attribute) : rec.node.nodeValue; }
function write(rec, text) {
    if (rec.attribute) rec.node.setAttribute(rec.attribute, text);
    else rec.node.nodeValue = text;
}
function recordFor(node, attribute) {
    var entries = records.get(node);
    if (!entries) { entries = Object.create(null); records.set(node, entries); }
    var key = attribute || 'text';
    if (!entries[key]) entries[key] = { node: node, attribute: attribute || '', source: '', applied: null, pending: '', revision: 0 };
    return entries[key];
}
function sourceText(el) {
    if (!el) return '';
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), parts = [], count = 0;
    while (walker.nextNode() && count++ < 30) {
        var rec = recordFor(walker.currentNode);
        parts.push(rec.applied !== null && read(rec) === rec.applied ? rec.source : read(rec));
    }
    return normalize(parts.join(' ')).slice(0, 100);
}
function contextFor(el) {
    var current = el;
    for (var depth = 0; current && current !== document.body && current !== document.documentElement && depth < 5;
        depth++, current = current.parentElement) {
        var link = current.matches('a[href]') ? current : current.querySelector('a[href]');
        var href = link ? link.getAttribute('href') || '' : '';
        var type = current.querySelector('[data-event-type],[class*="Category"],[class*="category"],[class*="event-type"]');
        var hint = type && !type.closest(unsafe) ? sourceText(type) : '';
        var path = href + ' ' + (current.getAttribute('data-event-type') || '') + ' ' + hint;
        if (/movie|cinema|кино|фильм/i.test(path)) return 'Кино, фильм, кинотеатр';
        if (/standup|стендап/i.test(path)) return 'Стендап, комедийное выступление';
        if (/concert|концерт/i.test(path)) return 'Концерт, музыка';
        if (/performance|theatre|спектакль/i.test(path)) return 'Театр, спектакль';
        if (/exhibition|выставк/i.test(path)) return 'Выставка, музей';
    }
    if (/movie|cinema/i.test(location.pathname)) return 'Кино, фильм, кинотеатр';
    return 'Афиша: культурные события, развлечения и билеты';
}
function localTranslation(text) {
    var exact = vocabulary[normalize(text).toLocaleLowerCase('ru')];
    if (exact) return exact;
    // Translate the label, preserving the numeric amount and currency exactly.
    var price = text.match(/^(\s*)от(\s+)([\d\s\u00a0.,]+(?:₽|руб\.?|р\.))(\s*)$/i);
    return price ? price[1] + price[3] + '起' + price[4] : '';
}
function updateStats() {
    var translated = 0, untranslated = 0, root = document.body || document.documentElement;
    if (root) {
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), visited = 0;
        while (walker.nextNode() && visited++ < 18000) {
            var node = walker.currentNode, el = node.parentElement;
            if (!el || el.closest(unsafe) || !visible(el, 0, node)) continue;
            var rec = recordFor(node);
            if (rec.applied !== null && read(rec) === rec.applied) translated++;
            else if (eligible(normalize(read(rec)))) untranslated++;
        }
        document.querySelectorAll('input[placeholder],textarea[placeholder],[aria-label],button[title],a[title]').forEach(function (el) {
            if (!visible(el, 0) || el.closest('[data-private],[data-translation-private],.no-translate,[translate="no"]')) return;
            ['placeholder', 'aria-label', 'title'].forEach(function (attribute) {
                if (!el.hasAttribute(attribute)) return;
                var rec = recordFor(el, attribute);
                if (rec.applied !== null && read(rec) === rec.applied) translated++;
                else if (eligible(normalize(read(rec)))) untranslated++;
            });
        });
    }
    originals.forEach(function (rec) { if (!rec.node.isConnected) originals.delete(rec); });
    stats.enabled = enabled; stats.pending = jobs.size; stats.active = active; stats.provider = provider;
    stats.visibleTranslated = translated; stats.visibleUntranslated = untranslated;
    stats.visibleCoverage = translated + untranslated ? Math.round(1000 * translated / (translated + untranslated)) / 10 : null;
    stats.state = !enabled ? 'off' : jobs.size || active ? 'translating' : untranslated ? 'partial' : 'ready';
    window.__arkTranslationStats = Object.assign({}, stats);
    lastStatsAt = Date.now();
}
function apply(target, translation, token) {
    var rec = target.record;
    if (!enabled || token !== generation || !allowedPage() || !rec.node.isConnected ||
        rec.node.ownerDocument !== document || rec.revision !== target.revision || read(rec) !== target.raw) {
        stats.stale++; return false;
    }
    rec.source = target.raw;
    var space = target.raw.match(/^(\s*)[\s\S]*?(\s*)$/);
    rec.applied = space[1] + translation + space[2]; rec.pending = '';
    originals.add(rec); write(rec, rec.applied); stats.applied++;
    return true;
}
function consider(node, attribute) {
    var el = attribute ? node : node.parentElement;
    if (!el || !visible(el, config.viewportPadding || 600, attribute ? null : node)) return;
    if (attribute) {
        if (el.closest('[contenteditable]:not([contenteditable="false"]),.no-translate,[translate="no"],[data-private],[data-translation-private],[data-message-id]')) return;
        if (el.matches('input[type="password"],input[autocomplete="one-time-code"]')) return;
    } else if (el.closest(unsafe)) return;
    var rec = recordFor(node, attribute), raw = read(rec) || '';
    if (rec.applied !== null && raw === rec.applied) return;
    if (rec.applied !== null || (rec.source && rec.source !== raw)) {
        rec.applied = null; rec.pending = ''; rec.revision++; originals.delete(rec);
    }
    var text = normalize(raw);
    if (!eligible(text)) return;
    if (/^[\d\s.,]*(?:руб\.?|р\.)$/i.test(text)) return;
    var context = contextFor(el), key = sourceLanguage + ':zh-Hans:' + context + ':' + text;
    if (rec.pending === key) return;
    rec.source = raw;
    var target = { record: rec, raw: raw, revision: rec.revision };
    var local = localTranslation(text) || cache.get(key);
    if (local) { apply(target, local, generation); return; }
    var failure = failures.get(key);
    if (failure && (failure.attempts >= 3 || failure.until > Date.now())) return;
    if (jobs.size >= 512) return;
    rec.pending = key;
    var job = jobs.get(key);
    if (!job) { job = { key: key, text: text, context: context, targets: [], running: false, token: generation }; jobs.set(key, job); }
    if (job.targets.length < 256) job.targets.push(target);
    else rec.pending = ''; // The completion scan applies the shared cache to further copies.
}
function enqueueRoot(root) {
    if (!root || dirtyRoots.has(root)) return;
    if (dirtyRoots.size >= 64) { dirtyRoots.clear(); dirtyRoots.add(document.body || document.documentElement); }
    else dirtyRoots.add(root);
}
function schedule(root, delay) {
    if (!enabled || document.hidden || !allowedPage()) return;
    enqueueRoot(root || document.body || document.documentElement);
    // Fixed deadline: repeated mutations cannot keep pushing the scan back.
    if (timer !== null) return;
    timer = setTimeout(function () { timer = null; startScan(); }, Math.max(
        delay === undefined ? config.autoTranslateDelayMs || 120 : delay,
        (config.autoTranslateMinIntervalMs || 200) - (Date.now() - lastScanAt), 0));
}
function startScan() {
    if (!enabled || document.hidden || !allowedPage() || scanTimer !== null) return;
    dirtyRoots.forEach(function (root) {
        if (root && root.isConnected) scanTasks.push({ root: root, started: false,
            walker: root.nodeType === 3 ? null : document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT) });
    });
    dirtyRoots.clear(); lastScanAt = Date.now(); scanSlice();
}
function scanSlice() {
    scanTimer = null;
    if (!enabled || document.hidden || !allowedPage()) { scanTasks = []; return; }
    var started = Date.now(), count = 0;
    while (scanTasks.length && count++ < 650 && Date.now() - started < 10) {
        var task = scanTasks[0], node = task.started ? (task.walker && task.walker.nextNode()) : task.root;
        task.started = true;
        if (!node) { scanTasks.shift(); continue; }
        if (node.nodeType === 3) consider(node);
        else if (node.nodeType === 1) ['placeholder', 'aria-label', 'title', 'alt'].forEach(function (attribute) {
            if (node.hasAttribute(attribute)) consider(node, attribute);
        });
    }
    pump();
    if (scanTasks.length) scanTimer = setTimeout(scanSlice, 16);
    else { stats.scans++; updateStats(); if (dirtyRoots.size) schedule(null, 0); }
}
function abortError() { var e = new Error('cancelled'); e.cancelled = true; return e; }
function check(token) { if (!enabled || token !== generation || !allowedPage()) throw abortError(); }
async function fetchBody(url, options, token) {
    check(token);
    var controller = new AbortController(); controllers.add(controller);
    var timeout = setTimeout(function () { controller.abort(); }, config.translateFetchTimeoutMs || 6000);
    try {
        var response = await fetch(url, Object.assign({}, options || {}, { signal: controller.signal, credentials: 'omit' }));
        if (!response.ok) { var error = new Error('provider status ' + response.status); error.status = response.status; throw error; }
        var body = await response.text(); // Body reading is inside the timeout.
        check(token); return body;
    } finally { clearTimeout(timeout); controllers.delete(controller); }
}
async function auth(token) {
    if (edgeToken && Date.now() < edgeTokenUntil) return edgeToken;
    if (!edgeAuth) edgeAuth = fetchBody('https://edge.microsoft.com/translate/auth', null, token).then(function (body) {
        edgeToken = normalize(body); edgeTokenUntil = Date.now() + 240000; return edgeToken;
    });
    try { return await edgeAuth; } finally { edgeAuth = null; }
}
function escapeHtml(text) { return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
async function remote(text, context, name, token) {
    stats.requested++;
    if (name === 'edge') {
        var authorization = await auth(token); check(token);
        var html = '<div><p>' + escapeHtml(context) + '</p><p id="afisha-translation-text">' + escapeHtml(text) + '</p></div>';
        var data = JSON.parse(await fetchBody('https://api-edge.cognitive.microsofttranslator.com/translate?api-version=3.0&from=' +
            sourceLanguage + '&to=zh-Hans&textType=html', { method: 'POST',
            headers: { 'Authorization': 'Bearer ' + authorization, 'Content-Type': 'application/json' },
            body: JSON.stringify([{ Text: html }]) }, token));
        var output = data[0] && data[0].translations && data[0].translations[0] && data[0].translations[0].text;
        if (!output) throw new Error('empty translation');
        var content = new DOMParser().parseFromString(output, 'text/html').getElementById('afisha-translation-text');
        if (!content) throw new Error('missing translation boundary');
        return normalize(content.textContent);
    }
    // Context is sent with each event title/description; only the marked text is applied.
    var marker = '739182650417', input = context + '\n' + marker + '\n' + text;
    var json = JSON.parse(await fetchBody('https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + sourceLanguage +
        '&tl=zh-CN&dt=t&q=' + encodeURIComponent(input), null, token));
    var translated = (json[0] || []).map(function (part) { return part && part[0] || ''; }).join('');
    var position = translated.indexOf(marker);
    if (position < 0) throw new Error('missing translation boundary');
    return normalize(translated.slice(position + marker.length));
}
function chunks(text) {
    var result = [], points = Array.from(text), limit = Math.max(200, Math.min(config.maxTranslationTextLength || 1200, 2000));
    while (points.length > limit) {
        var end = limit;
        for (var i = limit; i > limit * 0.6; i--) if (/[\s.!?;。！？]/.test(points[i - 1])) { end = i; break; }
        result.push(points.splice(0, end).join(''));
    }
    if (points.length) result.push(points.join(''));
    return result;
}
async function translateJob(job) {
    var names = (config.translationProviders || ['google', 'edge']).filter(function (name) { return name === 'edge' || name === 'google'; });
    if (provider) names.sort(function (a, b) { return a === provider ? -1 : b === provider ? 1 : 0; });
    for (var i = 0; i < names.length; i++) {
        var name = names[i];
        if ((providerUntil[name] || 0) > Date.now()) continue;
        try {
            var pieces = chunks(job.text), output = [];
            // Sequential chunks preserve paragraph atomicity and bounded concurrency.
            for (var j = 0; j < pieces.length; j++) {
                check(job.token);
                var text = await remote(pieces[j], job.context, name, job.token);
                if (!text || text === normalize(pieces[j]) || !/[\u3400-\u9fff]/.test(text)) throw new Error('untranslated response');
                output.push(text);
            }
            provider = name; return output.join('');
        } catch (error) {
            if (error.cancelled || job.token !== generation || !enabled) throw abortError();
            stats.lastError = name + ': ' + error.message;
            if (error.status === 401 || error.status === 403) { edgeToken = ''; edgeTokenUntil = 0; }
            if (error.status || error.name === 'TypeError' || error.name === 'AbortError') {
                providerUntil[name] = Date.now() + (error.status === 429 ? 60000 : 15000);
            }
        }
    }
    throw new Error('translation providers unavailable');
}
function pump() {
    if (!enabled || document.hidden || !allowedPage()) return;
    var providers = config.translationProviders || ['google', 'edge'];
    var nextProviderAt = Math.min.apply(null, providers.map(function (name) { return providerUntil[name] || 0; }));
    if (jobs.size && nextProviderAt > Date.now()) {
        if (retryTimer === null) retryTimer = setTimeout(function () {
            retryTimer = null; pump(); schedule(null, 0);
        }, nextProviderAt - Date.now() + 50);
        return;
    }
    // New viewport work overtakes buffered cards, including while old requests run.
    var candidates = Array.from(jobs.values()).filter(function (job) { return !job.running; });
    candidates.forEach(function (job) {
        job.priority = job.targets.some(function (target) {
            var el = target.record.attribute ? target.record.node : target.record.node.parentElement;
            return visible(el, 0, target.record.attribute ? null : target.record.node);
        }) ? 0 : 1;
    });
    candidates.sort(function (a, b) { return a.priority - b.priority; });
    candidates.forEach(function (job) {
        if (job.running || active >= concurrency) return;
        job.running = true; active++;
        translateJob(job).then(function (text) {
            if (job.token !== generation || !enabled) return;
            cache.set(job.key, text); if (cache.size > 1500) cache.delete(cache.keys().next().value);
            failures.delete(job.key); job.targets.forEach(function (target) { apply(target, text, job.token); });
        }).catch(function (error) {
            if (error.cancelled || job.token !== generation) return;
            stats.failed++;
            var failure = failures.get(job.key) || { attempts: 0, until: 0 };
            failure.attempts++; failure.until = Date.now() + 30000; failures.set(job.key, failure);
            if (failures.size > 1500) failures.delete(failures.keys().next().value);
            if (failure.attempts < 3 && retryTimer === null) retryTimer = setTimeout(function () {
                retryTimer = null; schedule(null, 0);
            }, 30100);
        }).finally(function () {
            if (job.token !== generation) return;
            active--; jobs.delete(job.key);
            job.targets.forEach(function (target) { if (target.record.pending === job.key) target.record.pending = ''; });
            pump(); if (Date.now() - lastStatsAt > 250 || active === 0) updateStats();
            if (jobs.size === 0 && completionTimer === null) completionTimer = setTimeout(function () {
                completionTimer = null; schedule(null, 0);
            }, 250);
        });
    });
}
function listen(target, name, handler, options) {
    target.addEventListener(name, handler, options);
    listeners.push(function () { target.removeEventListener(name, handler, options); });
}
function installObservers() {
    var root = document.documentElement;
    var replacedRoot = !!observerRoot && observerRoot !== root;
    if (observer && observerRoot !== root) {
        observer.disconnect(); observer = null; observerRoot = null;
    }
    // Activation can precede the readable DOM. Later native apply/DOM-ready/route
    // callbacks must repair that missing observation without another toolbar toggle.
    if (!observer && root) {
        observer = new MutationObserver(function (mutations) {
        scheduleTitleNotices();
        mutations.forEach(function (mutation) {
            if (mutation.type === 'characterData') {
                var rec = recordFor(mutation.target);
                if (rec.applied !== null && read(rec) === rec.applied) return;
                schedule(mutation.target.parentElement);
            } else if (mutation.type === 'attributes') {
                var rec = recordFor(mutation.target, mutation.attributeName);
                if (rec.applied !== null && read(rec) === rec.applied) return;
                schedule(mutation.target);
            } else mutation.addedNodes.forEach(function (node) { schedule(node); });
        });
        });
        observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true,
            attributeFilter: ['placeholder', 'aria-label', 'title', 'alt', 'hidden', 'aria-hidden', 'open', 'class', 'style'] });
        observerRoot = root;
    }
    // Window/document listeners do not require a root and are installed once per
    // activation, independently of how often the native shell reapplies it.
    if (listeners.length) return replacedRoot;
    var rescan = function () { if (installObservers()) cancelWork(); scheduleTitleNotices(); schedule(null); };
    ['scroll', 'touchend', 'wheel', 'resize', 'orientationchange', 'transitionend', 'animationend', 'click'].forEach(function (name) {
        listen(window, name, rescan, { passive: true, capture: true });
    });
    ['popstate', 'hashchange', 'pageshow'].forEach(function (name) { listen(window, name, routeChanged); });
    listen(document, 'DOMContentLoaded', routeChanged);
    listen(document, 'visibilitychange', function () { if (!document.hidden) { routeChanged(); pump(); } });
    listen(window, 'online', function () { failures.clear(); providerUntil = Object.create(null); schedule(null, 0); });
    return replacedRoot;
}
function cancelWork() {
    generation++;
    controllers.forEach(function (controller) { controller.abort(); }); controllers.clear(); edgeAuth = null;
    jobs.forEach(function (job) { job.targets.forEach(function (t) { t.record.pending = ''; }); });
    jobs.clear(); active = 0; dirtyRoots.clear(); scanTasks = [];
    [timer, scanTimer, retryTimer, completionTimer].forEach(function (id) { if (id !== null) clearTimeout(id); });
    timer = scanTimer = retryTimer = completionTimer = null;
}
function routeChanged() {
    if (!enabled) return;
    syncTitleNotices();
    if (installObservers() || route !== location.href) { route = location.href; cancelWork(); failures.clear(); }
    schedule(null, 0);
}
// One inert history hook per document, independent of repeated native callbacks.
['pushState', 'replaceState'].forEach(function (name) {
    var original = history[name];
    history[name] = function () { var result = original.apply(this, arguments); routeChanged(); return result; };
});
function disable() {
    enabled = false; clearTitleNotices(); cancelWork();
    if (observer) { observer.disconnect(); observer = null; }
    observerRoot = null;
    listeners.splice(0).forEach(function (remove) { remove(); });
    originals.forEach(function (rec) {
        if (rec.node.isConnected && read(rec) === rec.applied) write(rec, rec.source);
        rec.applied = null; rec.pending = ''; rec.revision++;
    });
    originals.clear(); failures.clear(); cache.clear(); updateStats(); return 'source';
}
window.__arkApplyTranslation = function (language) {
    if (language === config.sourceLanguage || language === sourceLanguage || language === 'auto') return disable();
    if (!sourceLanguage || ['zh', 'zh-CN', 'zh-Hans', 'chinese_simplified'].indexOf(language) < 0) {
        stats.state = 'unsupported-language'; window.__arkTranslationStats = Object.assign({}, stats); return stats.state;
    }
    if (!allowedPage()) { clearTitleNotices(); return 'excluded-page'; }
    if (!enabled) { enabled = true; generation++; failures.clear(); providerUntil = Object.create(null); }
    if (installObservers()) cancelWork();
    window.__arkTargetLanguage = language; syncTitleNotices(); schedule(null, 0); return 'scheduled';
};
window.__arkControlledTranslation = { version: version, disable: disable, rescan: function () { schedule(null, 0); } };
window.__arkTranslateBootstrapped = true;
updateStats();
