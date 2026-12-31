// Site-owned compatibility around the supplied SDK 1.2.0. No provider code lives here.
var sdk = window.__arkTranslationSdk;
if (!sdk || sdk.version !== '1.2.0') throw new Error('Afisha SDK unavailable');
if (window.__arkAfishaTranslationAdapter && window.__arkAfishaTranslationAdapter.sdk === sdk) {
    window.__arkAfishaTranslationAdapter.reapply();
    return 'site-adapter-present';
}
if (window.__arkAfishaTranslationAdapter) window.__arkAfishaTranslationAdapter.dispose();
var enabled = false, preference = false, observer = null, localTimer = null, listeners = [];
var originals = new Map(), records = new WeakMap(), historyHooks = [];
var originalEnable = sdk.enable, originalDisable = sdk.disable, originalReapply = sdk.reapply;
var prepareBeforeSdk = window.__arkAfishaPrepareBeforeSdk;
var vocabulary = Object.create(null), lastReport = '';
Object.keys(config.preVocabularyMap || {}).concat(Object.keys(config.fallbackDictionary || {}),
    Object.keys(config.fixVocabularyMap || {})).forEach(function (key) {
    vocabulary[normalize(key).toLocaleLowerCase('ru')] = (config.fixVocabularyMap || {})[key] ||
        (config.fallbackDictionary || {})[key] || (config.preVocabularyMap || {})[key];
});
var unsafe = 'script,style,noscript,svg,canvas,code,pre,input,textarea,select,option,' +
    '[contenteditable]:not([contenteditable="false"]),.no-translate,[translate="no"],' +
    '[data-private],[data-translation-private],[class*="chat-message"],[data-message-id]';
function normalize(value) { return String(value || '').replace(/\s+/g, ' ').trim(); }
function allowedPage() {
    return /^(www\.)?afisha\.ru$/i.test(location.hostname) &&
        !/(^|\/)(pay|payment|checkout|auth|login)(\/|$)/i.test(location.pathname);
}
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


function read(rec) { return rec.attribute ? rec.node.getAttribute(rec.attribute) : rec.node.nodeValue; }
function write(rec, text) {
    if (rec.attribute) rec.node.setAttribute(rec.attribute, text);
    else rec.node.nodeValue = text;
}
function localRecord(node, attribute) {
    var entries = records.get(node);
    if (!entries) { entries = Object.create(null); records.set(node, entries); }
    var key = attribute || 'text';
    if (!entries[key]) entries[key] = { node: node, attribute: attribute || '', source: '', applied: null };
    return entries[key];
}
function applyVocabulary(node, attribute) {
    var el = attribute ? node : node.parentElement;
    if (!el || (attribute ? el.closest('[contenteditable]:not([contenteditable="false"]),.no-translate,[translate="no"],[data-private],[data-translation-private],[data-message-id]') : el.closest(unsafe))) return;
    if (attribute && el.matches('input[type="password"],input[autocomplete="one-time-code"]')) return;
    if ((config.ignoreSelectors || []).some(function (selector) {
        try { return !!el.closest(selector); } catch (_) { return false; }
    })) return;
    var raw = attribute ? node.getAttribute(attribute) : node.nodeValue;
    var translated = vocabulary[normalize(raw).toLocaleLowerCase('ru')];
    if (!translated || !raw) return;
    var rec = localRecord(node, attribute);
    if (read(rec) === rec.applied) return;
    var whitespace = raw.match(/^(\s*)[\s\S]*?(\s*)$/);
    rec.source = raw; rec.applied = whitespace[1] + translated + whitespace[2];
    originals.set(rec, true); write(rec, rec.applied);
}
function restoreLocal() {
    originals.forEach(function (_, rec) { if (read(rec) === rec.applied) write(rec, rec.source); });
    originals.clear(); records = new WeakMap();
}
function notifyStatus(value) {
    var unavailable = !!(enabled && allowedPage() && value && value.lastError && value.visibleUntranslated > 0);
    var doc = window.__arkAfishaHostDocument;
    var signature = String(doc) + ':' + unavailable;
    if (signature === lastReport) return;
    lastReport = signature;
    try {
        if (window.nativeBridge && window.nativeBridge.reportTranslationStatus && typeof doc === 'number') {
            window.nativeBridge.reportTranslationStatus(JSON.stringify({ document: doc, unavailable: unavailable }));
        }
    } catch (_) {}
}
// Observe the SDK's public diagnostics without changing its result or implementation.
var statsValue = window.__arkTranslationStats;
var statsDescriptor = Object.getOwnPropertyDescriptor(window, '__arkTranslationStats');
if (!statsDescriptor || statsDescriptor.configurable) {
    Object.defineProperty(window, '__arkTranslationStats', { configurable: true, enumerable: true,
        get: function () { return statsValue; },
        set: function (value) { statsValue = value; notifyStatus(value); }
    });
}
function localPass() {
    if (!enabled || !allowedPage()) { clearTitleNotices(); return; }
    var root = document.body || document.documentElement;
    if (!root) return;
    originals.forEach(function (_, rec) {
        if (!rec.node.isConnected) {
            if (read(rec) === rec.applied) write(rec, rec.source);
            originals.delete(rec);
        }
    });
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), visited = 0;
    while (walker.nextNode() && visited++ < 16000) applyVocabulary(walker.currentNode);
    document.querySelectorAll('input[placeholder],textarea[placeholder],[aria-label],button[title],a[title],img[alt]').forEach(function (el) {
        ['placeholder', 'aria-label', 'title', 'alt'].forEach(function (attribute) {
            if (el.hasAttribute(attribute)) applyVocabulary(el, attribute);
        });
    });
    syncTitleNotices();
    window.__arkAfishaTranslationStats = { engine: 'sdk-dom', sdkVersion: sdk.version,
        enabled: enabled, localVocabularyNodes: originals.size, titleNotices: titleNotices.size };
    notifyStatus(window.__arkTranslationStats);
}
function scheduleLocal() {
    if (!enabled || localTimer !== null) return;
    localTimer = setTimeout(function () { localTimer = null; localPass(); }, 100);
}
function listen(target, name, callback) {
    target.addEventListener(name, callback, true);
    listeners.push(function () { target.removeEventListener(name, callback, true); });
}
function ensureObservers() {
    if (!observer) {
        observer = new MutationObserver(function (mutations) {
            if (mutations.some(function (mutation) {
                var el = mutation.target.nodeType === 1 ? mutation.target : mutation.target.parentElement;
                return el && !el.closest('[data-ark-afisha-title-notice]');
            })) scheduleLocal();
        });
        observer.observe(document, { subtree: true, childList: true, characterData: true,
            attributes: true, attributeFilter: ['placeholder','aria-label','title','alt','hidden','open','class','style'] });
    }
    if (listeners.length) return;
    ['popstate','hashchange','pageshow','online'].forEach(function (name) { listen(window, name, routeChanged); });
    listen(window, 'pagehide', function () {
        enabled = false; clearTitleNotices(); originalDisable.call(sdk); restoreLocal();
    });
    ['scroll','resize','orientationchange','touchend','click','transitionend'].forEach(function (name) { listen(window, name, scheduleLocal); });
    listen(document, 'DOMContentLoaded', routeChanged);
    listen(document, 'visibilitychange', function () { if (!document.hidden) routeChanged(); });
}
function stopObservers() {
    if (observer) observer.disconnect();
    observer = null;
    listeners.splice(0).forEach(function (remove) { remove(); });
    if (localTimer !== null) clearTimeout(localTimer);
    localTimer = null;
}
function routeChanged() {
    if (!preference) return;
    try {
        if (window.nativeBridge && window.nativeBridge.isTranslationActive &&
            window.nativeBridge.isTranslationActive() === false) {
            sdk.disable(); return;
        }
    } catch (_) {}
    if (!allowedPage()) {
        enabled = false; clearTitleNotices(); originalDisable.call(sdk); restoreLocal();
        notifyStatus(null); return;
    }
    enabled = true; localPass();
    if (sdk.getState().enabled) originalReapply.call(sdk);
    else originalEnable.call(sdk, config.targetLanguage);
}
sdk.enable = function (language) {
    preference = true;
    ensureObservers();
    if (!allowedPage()) {
        enabled = false; clearTitleNotices(); originalDisable.call(sdk); restoreLocal();
        notifyStatus(null); return 'excluded-page';
    }
    enabled = true; localPass();
    var state = sdk.getState();
    var result = state.enabled && (!language || language === state.targetLanguage)
        ? originalReapply.call(sdk) : originalEnable.call(sdk, language);
    if (result === 'unsupported-language') { enabled = false; clearTitleNotices(); restoreLocal(); }
    notifyStatus(window.__arkTranslationStats);
    return result;
};
sdk.disable = function () {
    preference = false; enabled = false; stopObservers(); clearTitleNotices();
    var result = originalDisable.call(sdk);
    restoreLocal(); notifyStatus(null); return result;
};
sdk.reapply = function () {
    if (!preference) return 'disabled';
    routeChanged(); return enabled ? 'reapplying' : 'excluded-page';
};
['pushState','replaceState'].forEach(function (name) {
    var previous = history[name];
    var wrapped = function () { var result = previous.apply(this, arguments); routeChanged(); return result; };
    history[name] = wrapped; historyHooks.push({ name: name, previous: previous, wrapped: wrapped });
});
window.__arkApplyTranslation = function (language) {
    return !language || ['ru','russian','auto'].indexOf(language) >= 0 ? sdk.disable() : sdk.enable(language);
};
window.__arkPreparePage = function () {
    var result = typeof prepareBeforeSdk === 'function' ? prepareBeforeSdk() : 'ready';
    if (preference) sdk.reapply();
    return result;
};
window.__arkAfishaTranslationAdapter = {
    sdk: sdk, version: 'afisha-sdk-adapter-1',
    reapply: function () { if (preference) routeChanged(); },
    dispose: function () {
        sdk.disable();
        sdk.enable = originalEnable; sdk.disable = originalDisable; sdk.reapply = originalReapply;
        historyHooks.forEach(function (hook) { if (history[hook.name] === hook.wrapped) history[hook.name] = hook.previous; });
        if (statsDescriptor && statsDescriptor.configurable) Object.defineProperty(window, '__arkTranslationStats', {
            configurable: true, enumerable: true, writable: true, value: statsValue
        });
    }
};
return 'site-adapter-installed';
