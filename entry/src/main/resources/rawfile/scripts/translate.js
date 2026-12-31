(function setupLocalStorage() {
    var mockStorage = {
        data: {},
        getItem: function (k) {
            return this.data[k] || null;
        },
        setItem: function (k, v) {
            this.data[k] = String(v);
        },
        removeItem: function (k) {
            delete this.data[k];
        },
        clear: function () {
            this.data = {};
        },
        length: 0,
        key: function (i) {
            return Object.keys(this.data)[i] || null;
        }
    };
    try {
        Object.defineProperty(window, 'localStorage', {
            value: mockStorage,
            writable: true,
            configurable: true,
            enumerable: true
        });
    } catch (e) {
    }
})();

function markIgnoredUi() {
    try {
        ['input', 'textarea', 'select', 'option', '[class*="lang"]', '[class*="translate"]', '[class*="switch"]',
            '[class*="dropdown"]', '[class*="menu"] button[aria-label]'].forEach(function (sel) {
            document.querySelectorAll(sel).forEach(function (node) {
                if (node && node.classList && !node.classList.contains('no-translate')) {
                    node.classList.add('no-translate');
                }
            });
        });
    } catch (e) {
    }
}

function hideTranslateArtifacts() {
    try {
        if (document.getElementById('__ark-translate-style')) {
            return;
        }
        var style = document.createElement('style');
        style.id = '__ark-translate-style';
        style.innerHTML =
            '.translateSelectLanguage,.translate-select-language,.translate_language,#translate,#translate-box,.translate-box,.translate-main,.translate-banner-frame,.goog-te-banner-frame,.goog-te-balloon-frame{display:none!important}body{top:0!important;position:static!important}';
        document.head.appendChild(style);
    } catch (e) {
    }
}

function isMeaningfulMutation(mutation) {
    if (mutation.type !== 'childList') {
        return false;
    }
    if (!mutation.addedNodes || mutation.addedNodes.length === 0) {
        return false;
    }
    var maxNodes = Math.min(mutation.addedNodes.length, 30);
    for (var i = 0; i < maxNodes; i++) {
        var node = mutation.addedNodes[i];
        if (!node) {
            continue;
        }
        if (node.nodeType === Node.TEXT_NODE && node.textContent && node.textContent.trim().length > 1) {
            return true;
        }
        if (node.nodeType === Node.ELEMENT_NODE) {
            var el = node;
            if (el.matches && (el.matches('script,style,link,meta') || el.classList.contains('no-translate') ||
                el.closest('.no-translate'))) {
                continue;
            }
            if ((el.innerText && el.innerText.trim().length > 1) ||
                (el.querySelector && el.querySelector('*'))) {
                return true;
            }
        }
    }
    return false;
}

function normalizeBadUrl(url) {
    if (!url || typeof url !== 'string') {
        return url;
    }
    var u = url;
    window.__arkUrlRules.forEach(function (rule) {
        while (u.indexOf(rule[0]) !== -1) {
            u = u.replace(rule[0], rule[1]);
        }
    });
    return u;
}

function normalizeBadLinksInDocument() {
    try {
        document.querySelectorAll(
            'a[href*="/zh/zh"],a[href*="/en/en"],a[href*="/ru/ru"],area[href*="/zh/zh"],area[href*="/en/en"],area[href*="/ru/ru"]')
            .forEach(function (node) {
                if (node && node.href) {
                    node.href = normalizeBadUrl(node.href);
                }
                if (node && node.getAttribute) {
                    var href = node.getAttribute('href');
                    if (href) {
                        node.setAttribute('href', normalizeBadUrl(href));
                    }
                }
            });
    } catch (e) {
    }
}

function isScrollableTarget(target) {
    if (!target || !target.closest) {
        return false;
    }
    var img = target.closest('img,picture,figure,[role="img"]');
    if (img) {
        return true;
    }
    var link = target.closest('a');
    if (link && link.querySelector('img,picture')) {
        return true;
    }
    var container =
        target.closest('[class*="gallery"],[class*="carousel"],[class*="slider"],[class*="swiper"],[class*="scroll"]');
    if (container) {
        return true;
    }
    return false;
}

function ensureImageScrollFix() {
    if (window.__arkImageScrollBound) {
        return;
    }
    window.__arkImageScrollBound = true;
    var g = {
        active: false,
        locked: false,
        startX: 0,
        startY: 0,
        lastY: 0,
        lastMoveTime: 0,
        velocityY: 0,
        inertiaFrame: 0
    };
    var stopInertia = function () {
        if (g.inertiaFrame) {
            cancelAnimationFrame(g.inertiaFrame);
            g.inertiaFrame = 0;
        }
    };
    var startInertia = function (v) {
        if (g.active) {
            return;
        }
        if (Math.abs(v) < 0.15) {
            return;
        }
        stopInertia();
        var step = function () {
            if (g.active) {
                stopInertia();
                return;
            }
            v *= 0.94;
            if (Math.abs(v) < 0.15) {
                stopInertia();
                return;
            }
            window.scrollBy(0, v * 16);
            g.inertiaFrame = requestAnimationFrame(step);
        };
        g.inertiaFrame = requestAnimationFrame(step);
    };
    var resetG = function () {
        g.active = false;
        g.locked = false;
        g.startX = 0;
        g.startY = 0;
        g.lastY = 0;
        g.lastMoveTime = 0;
        g.velocityY = 0;
    };
    document.addEventListener('touchstart', function (event) {
        var touch = event.touches && event.touches.length > 0 ? event.touches[0] : null;
        stopInertia();
        if (!touch || !isScrollableTarget(event.target)) {
            resetG();
            return;
        }
        g.active = true;
        g.locked = false;
        g.startX = touch.clientX;
        g.startY = touch.clientY;
        g.lastY = touch.clientY;
        g.lastMoveTime = Date.now();
        g.velocityY = 0;
    }, { capture: true, passive: true });
    document.addEventListener('touchmove', function (event) {
        if (!g.active) {
            return;
        }
        var touch = event.touches && event.touches.length > 0 ? event.touches[0] : null;
        if (!touch) {
            resetG();
            return;
        }
        var deltaX = touch.clientX - g.startX;
        var deltaY = touch.clientY - g.startY;
        var absX = Math.abs(deltaX);
        var absY = Math.abs(deltaY);
        if (!g.locked) {
            if (absY <= 4 && absX <= 4) {
                return;
            }
            if (absY <= absX) {
                resetG();
                return;
            }
            g.locked = true;
        }
        var scrollDeltaY = g.lastY - touch.clientY;
        var now = Date.now();
        if (scrollDeltaY !== 0) {
            event.preventDefault();
            event.stopPropagation();
            window.scrollBy(0, scrollDeltaY);
            g.velocityY = scrollDeltaY / Math.max(now - g.lastMoveTime, 1);
        }
        g.lastY = touch.clientY;
        g.lastMoveTime = now;
    }, { capture: true, passive: false });
    ['touchend', 'touchcancel'].forEach(function (eventName) {
        document.addEventListener(eventName, function () {
            var v = g.velocityY;
            var should = eventName === 'touchend' && g.locked && Math.abs(v) >= 0.15;
            resetG();
            if (should) {
                startInertia(v);
            }
        }, { capture: true, passive: true });
    });
}

function configureTranslate() {
    if (typeof translate === 'undefined') {
        return false;
    }
    hideTranslateArtifacts();
    markIgnoredUi();
    try {
        translate.language.setLocal(window.__arkSourceLang);
        translate.service.use('client.edge');
        translate.selectLanguageTag.show = false;
        translate.progress.api.isTip = false;
        translate.ignore.class.push.apply(translate.ignore.class, window.__arkIgnoreClasses);
        translate.ignore.tag.push.apply(translate.ignore.tag, window.__arkIgnoreTags);
        translate.changeLanguage(window.__arkTargetLang);
        return true;
    } catch (e) {
        console.error('[Translate] configure error:', e.message);
        return false;
    }
}

function resetTranslationScope() {
    try {
        document.querySelectorAll('.__ark-translate-scope-skip').forEach(function (node) {
            node.classList.remove('__ark-translate-scope-skip');
            node.classList.remove('no-translate');
        });
    } catch (e) {
    }
}

function prepareTranslationScope() {
    if (!window.__arkConservativeTranslate) {
        return;
    }
    resetTranslationScope();
    try {
        var viewportHeight = window.innerHeight || document.documentElement.clientHeight || 800;
        var padding = window.__arkViewportPadding;
        var maxNodes = window.__arkMaxTranslationNodes;
        var included = 0;
        var nodes = document.body ? document.body.querySelectorAll('*') : [];
        for (var i = 0; i < nodes.length; i++) {
            var el = nodes[i];
            if (!el || !el.classList || el.classList.contains('no-translate')) {
                continue;
            }
            if (el.matches &&
                el.matches('script,style,link,meta,noscript,svg,canvas,input,textarea,select,option')) {
                continue;
            }
            var text = el.innerText || el.textContent || '';
            if (!text || text.trim().length < 2) {
                continue;
            }
            var rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
            var inRange = rect && rect.width > 0 && rect.height > 0 && rect.bottom >= -padding &&
                rect.top <= viewportHeight + padding;
            if (inRange && included < maxNodes) {
                included += 1;
                continue;
            }
            el.classList.add('__ark-translate-scope-skip');
            el.classList.add('no-translate');
        }
        console.info('[Translate] conservative scope included:', included, 'total:', nodes.length);
    } catch (e) {
        console.error('[Translate] prepare scope error:', e.message);
    }
}

function applyPendingTranslation() {
    if (!window.__arkPendingTranslation) {
        return 'none';
    }
    if (window.__arkTargetLanguage === window.__arkSourceLang) {
        window.__arkPendingTranslation = false;
        return 'source';
    }
    if (!configureTranslate()) {
        return 'not-ready';
    }
    window.__arkPendingTranslation = false;
    if (window.__arkAutoRetranslate) {
        ensureMutationObserver();
        ensureInteractionHooks();
    }
    scheduleTranslation(120);
    return 'ok';
}

function executeTranslationNow() {
    if (typeof translate === 'undefined') {
        return 'not-ready';
    }
    hideTranslateArtifacts();
    markIgnoredUi();
    var now = Date.now();
    if (window.__arkExecutingTranslation) {
        return 'running';
    }
    if (now - window.__arkLastRunAt < 1800) {
        return 'throttled';
    }
    window.__arkLastRunAt = now;
    window.__arkExecutingTranslation = true;
    window.__arkMutationPausedUntil = now + 3200;
    try {
        prepareTranslationScope();
        translate.execute();
        return 'ok';
    } catch (e) {
        console.error('[Translate] execute error:', e.message);
        return 'error';
    } finally {
        setTimeout(function () {
            window.__arkExecutingTranslation = false;
        }, 1200);
    }
}

function scheduleTranslation(delay) {
    if (window.__arkTargetLanguage === window.__arkSourceLang) {
        return 'source';
    }
    if (window.__arkTranslateTimer) {
        clearTimeout(window.__arkTranslateTimer);
    }
    window.__arkTranslateTimer = setTimeout(function () {
        window.__arkTranslateTimer = null;
        executeTranslationNow();
    }, typeof delay === 'number' ? delay : 350);
    return 'scheduled';
}

function ensureMutationObserver() {
    if (window.__arkObserver || typeof MutationObserver === 'undefined') {
        return;
    }
    window.__arkObserver = new MutationObserver(function (mutations) {
        if (window.__arkTargetLanguage === window.__arkSourceLang) {
            return;
        }
        if (window.__arkExecutingTranslation || Date.now() < window.__arkMutationPausedUntil) {
            return;
        }
        for (var i = 0; i < mutations.length; i++) {
            if (isMeaningfulMutation(mutations[i])) {
                normalizeBadLinksInDocument();
                scheduleTranslation(1200);
                break;
            }
        }
    });
    window.__arkObserver.observe(document.body || document.documentElement, {
        childList: true, subtree: true
    });
}

function ensureInteractionHooks() {
    if (window.__arkInteractionBound) {
        return;
    }
    window.__arkInteractionBound = true;
    ['click', 'touchend'].forEach(function (eventName) {
        document.addEventListener(eventName, function () {
            normalizeBadLinksInDocument();
            if (window.__arkTargetLanguage !== window.__arkSourceLang) {
                scheduleTranslation(420);
            }
        }, true);
    });
    window.addEventListener('hashchange', function () {
        normalizeBadLinksInDocument();
        scheduleTranslation(420);
    });
    var wrapHistory = function (methodName) {
        if (!history[methodName] || history[methodName].__arkWrapped) {
            return;
        }
        var original = history[methodName];
        var wrapped = function () {
            var args = Array.prototype.slice.call(arguments);
            if (args.length >= 3 && typeof args[2] === 'string') {
                args[2] = normalizeBadUrl(args[2]);
            }
            var result = original.apply(this, args);
            normalizeBadLinksInDocument();
            scheduleTranslation(420);
            return result;
        };
        wrapped.__arkWrapped = true;
        history[methodName] = wrapped;
    };
    wrapHistory('pushState');
    wrapHistory('replaceState');
}

window.__arkApplyTranslation = function (lang) {
    window.__arkTargetLanguage = lang;
    if (lang === window.__arkSourceLang) {
        window.__arkPendingTranslation = false;
        resetTranslationScope();
        return 'source';
    }
    window.__arkPendingTranslation = true;
    if (!configureTranslate()) {
        return 'not-ready';
    }
    window.__arkPendingTranslation = false;
    if (window.__arkAutoRetranslate) {
        ensureMutationObserver();
        ensureInteractionHooks();
    }
    scheduleTranslation(300);
    return 'ok';
};

window.__arkPrepareTravelPage = function () {
    if (window.__arkPreparePage) {
        window.__arkPreparePage();
    }
    hideTranslateArtifacts();
    normalizeBadLinksInDocument();
    markIgnoredUi();
    if (window.__arkEnableImageScrollFix) {
        ensureImageScrollFix();
    }
    return 'prepared';
};

function loadScript(url, cb) {
    if (!url) {
        cb(false);
        return;
    }
    var s = document.createElement('script');
    s.src = url;
    s.charset = 'utf-8';
    s.onload = function () {
        cb(true)
    };
    s.onerror = function () {
        cb(false)
    };
    document.head.appendChild(s);
}

loadScript(window.__arkCdnUrl1, function (ok) {
    if (!ok) {
        loadScript(window.__arkCdnUrl2Check, function (ok2) {
            if (ok2) {
                window.__arkTranslateLibraryLoaded = true;
                applyPendingTranslation();
            } else {
                window.__arkTranslateBootstrapped = false;
            }
        });
        return;
    }
    window.__arkTranslateLibraryLoaded = true;
    applyPendingTranslation();
});

hideTranslateArtifacts();
if (window.__arkEnableImageScrollFix) {
    ensureImageScrollFix();
}
