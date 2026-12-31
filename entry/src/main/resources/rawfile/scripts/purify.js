function isAuthorizationPage() {
    try {
        var host = window.location && window.location.hostname ? window.location.hostname.toLowerCase() : '';
        var path = window.location && window.location.pathname ? window.location.pathname.toLowerCase() : '';
        if (host.indexOf('id.') === 0 || host.indexOf('auth') !== -1 || host.indexOf('oauth') !== -1) {
            return true;
        }
        if (host.indexOf('checkout') !== -1 || host.indexOf('payment') !== -1 ||
            host.indexOf('pay.') === 0) {
            return true;
        }
        if (path.indexOf('/auth') !== -1 || path.indexOf('/login') !== -1 || path.indexOf('/oauth') !== -1 ||
            path.indexOf('/account') !== -1) {
            return true;
        }
        if (path.indexOf('/booking') !== -1 || path.indexOf('/payment') !== -1 || path.indexOf('/checkout') !== -1 ||
            path.indexOf('/order') !== -1) {
            return true;
        }
        return !!document.querySelector(
            '[data-n*="auth"],[data-n*="login"],form[action*="auth"],form[action*="login"]');
    } catch (e) {
        return false;
    }
}

function isNavElement(el) {
    if (!el) {
        return false;
    }
    var tag = el.tagName || '';
    var className = (el.className || '').toLowerCase();
    var id = (el.id || '').toLowerCase();
    return tag === 'NAV' || tag === 'HEADER' ||
        className.indexOf('nav') !== -1 || className.indexOf('menu') !== -1 ||
        className.indexOf('header') !== -1 || className.indexOf('toolbar') !== -1 ||
        id.indexOf('nav') !== -1 || id.indexOf('menu') !== -1 || id.indexOf('header') !== -1;
}

function isFooterShell(el) {
    if (!el) {
        return false;
    }
    var tag = el.tagName || '';
    var className = (' ' + (el.className || '').toLowerCase() + ' ');
    return tag === 'FOOTER' ||
        className.indexOf(' footer ') !== -1 ||
        className.indexOf(' footer__wrapper ') !== -1;
}

function hideContainer(container) {
    if (container) {
        container.style.setProperty('display', 'none', 'important');
        restorePageLocks();
    }
}

function normalizeSelectorList(value) {
    if (!value) {
        return [];
    }
    if (Array.isArray(value)) {
        return value.filter(function (selector) {
            return !!selector;
        });
    }
    if (typeof value === 'string') {
        return value.split(',').map(function (selector) {
            return selector.trim();
        }).filter(function (selector) {
            return !!selector;
        });
    }
    return [];
}

function querySelectorAllSafe(selector) {
    try {
        return Array.prototype.slice.call(document.querySelectorAll(selector));
    } catch (e) {
        return [];
    }
}

function installConfiguredHideStyle(selectors) {
    try {
        if (!selectors || selectors.length === 0 || document.getElementById('__ark-hide-configured-noise-style')) {
            return;
        }
        var style = document.createElement('style');
        style.id = '__ark-hide-configured-noise-style';
        document.head.appendChild(style);
        selectors.forEach(function (selector) {
            try {
                if (style.sheet && style.sheet.insertRule) {
                    style.sheet.insertRule(selector + '{display:none!important}', style.sheet.cssRules.length);
                } else {
                    style.appendChild(document.createTextNode(selector + '{display:none!important}'));
                }
            } catch (e) {
            }
        });
    } catch (e) {
    }
}

function hideConfiguredSelectorMatches(selectors) {
    try {
        selectors.forEach(function (selector) {
            querySelectorAllSafe(selector).forEach(function (node) {
                hideContainer(node);
            });
        });
    } catch (e) {
    }
}

function hideConfiguredAncestors(rules) {
    try {
        if (!rules || !rules.length) {
            return;
        }
        rules.forEach(function (rule) {
            if (!rule || rule.length < 2) {
                return;
            }
            var targetSelector = rule[0];
            var ancestorSelector = rule[1];
            querySelectorAllSafe(targetSelector).forEach(function (node) {
                try {
                    var container = node.closest && node.closest(ancestorSelector);
                    hideContainer(container || node);
                } catch (e) {
                    hideContainer(node);
                }
            });
        });
    } catch (e) {
    }
}

function isAfishaCleanupProfile() {
    return window.__arkCurrentSiteDomain === 'afisha.ru';
}

var afishaStaticNoiseOwnedNodes = new Set();

function isAfishaPublicCleanupDocument() {
    try {
        var host = String(window.location.hostname || '').toLowerCase();
        if (host !== 'afisha.ru' && host !== 'www.afisha.ru') {
            return false;
        }
        return !/(^|\/)(auth|login|oauth|account|booking|pay|payment|checkout|order)(\/|$)/i.test(
            window.location.pathname || '/');
    } catch (e) {
        return false;
    }
}

// Only the observed Afisha promotional regions and footer chrome belong here.
// Mark nodes once and hide through an owned stylesheet. Do not call
// hideContainer/restorePageLocks: ordinary in-flow chrome owns no modal lock.
function applyAfishaStaticNoiseCleanup() {
    if (!isAfishaCleanupProfile()) {
        return false;
    }
    var style = document.getElementById('__ark-afisha-static-noise-style');
    if (!isAfishaPublicCleanupDocument()) {
        if (style && style.getAttribute('data-ark-afisha-owned') === '1') {
            style.media = 'not all';
        }
        window.__arkAfishaStaticCleanupStats = { active: false, markedThisPass: 0 };
        return false;
    }
    if (!style) {
        style = document.createElement('style');
        style.id = '__ark-afisha-static-noise-style';
        style.setAttribute('data-ark-afisha-owned', '1');
        style.textContent = '[data-ark-afisha-noise="1"]{display:none!important}';
        (document.head || document.documentElement).appendChild(style);
    }
    if (style.getAttribute('data-ark-afisha-owned') !== '1') {
        return false;
    }
    style.media = 'all';
    var marked = 0;
    var cleared = 0;
    var targets = new Set();
    function mark(node) {
        if (node) {
            targets.add(node);
        }
    }
    function parsedLink(link) {
        try {
            return new URL(link.getAttribute('href'), window.location.href);
        } catch (e) {
            return null;
        }
    }
    function isDownloadLink(link) {
        var url = parsedLink(link);
        return url && (((url.hostname === 'afisha.ru' || url.hostname === 'www.afisha.ru') &&
            url.pathname === '/androidapp') || (url.hostname === 'redirect.appmetrica.yandex.com' &&
            url.pathname.indexOf('/serve/') === 0));
    }
    function isObservedSocialLink(link) {
        var url = parsedLink(link);
        var path = url && url.pathname.replace(/\/$/, '');
        return url && ((url.hostname === 'vk.com' && path === '/public1672730') ||
            (url.hostname === 't.me' && path === '/afisha') ||
            (url.hostname === 'ok.ru' && path === '/afisha') ||
            (url.hostname === 'max.ru' && path === '/afisha'));
    }
    function hasObservedBadge(link, paths) {
        return Array.prototype.some.call(link.querySelectorAll('img[src]'), function (img) {
            try {
                var url = new URL(img.getAttribute('src'), window.location.href);
                return (url.hostname === 'afisha.ru' || url.hostname === 'www.afisha.ru') &&
                    paths.indexOf(url.pathname) !== -1;
            } catch (e) {
                return false;
            }
        });
    }
    // The observed Phone-UA top slot is a 120px DIV with a direct iframe,
    // immediately before the ordinary header. Do not hide the header, a normal
    // event iframe, or a same-named container without this ad-slot structure.
    querySelectorAllSafe('div#TOP-BANNER').forEach(function (slot) {
        if (Array.prototype.some.call(slot.children, function (child) {
            return child.tagName === 'IFRAME';
        })) {
            mark(slot);
        }
    });
    // The cashback/points image group is exposed as an accessibility region.
    // A normal offer/filter button with the same label is deliberately excluded.
    querySelectorAllSafe([
        'section[aria-label="Акции"]',
        'section[aria-label="促销活动"]',
        '[role="region"][aria-label="Акции"]',
        '[role="region"][aria-label="促销活动"]',
        'section[data-test="SECTION"][aria-label="Реклама"]',
        'section[data-test="SECTION"][aria-label="广告"]'
    ].join(',')).forEach(mark);
    // Never promote an ad unit to an unverified activity section ancestor.
    querySelectorAllSafe('[data-test^="HONEY-AD "]').forEach(mark);

    querySelectorAllSafe('footer[data-test="PAGE-BLOCK FOOTER"],footer[data-test="FOOTER"]').forEach(function (footer) {
        // Hash-class fallbacks also require the observed invariant child content,
        // so a class reused for a legal/ordinary column does not hide that column.
        footer.querySelectorAll('div.DCJVH').forEach(function (container) {
            var hasObservedQr = Array.prototype.some.call(container.children, function (img) {
                if (img.tagName !== 'IMG') {
                    return false;
                }
                try {
                    var url = new URL(img.getAttribute('src'), window.location.href);
                    return (url.hostname === 'afisha.ru' || url.hostname === 'www.afisha.ru') &&
                        url.pathname === '/assets/23f261c9.png';
                } catch (e) {
                    return false;
                }
            });
            if (hasObservedQr) {
                mark(container);
            }
        });
        footer.querySelectorAll('div[aria-label="Наше мобильное приложение"],div[aria-label="Социальные сети"]')
            .forEach(mark);
        footer.querySelectorAll('div.ezIqR').forEach(function (container) {
            if (Array.prototype.some.call(container.querySelectorAll('a[href]'), isDownloadLink)) {
                mark(container);
            }
        });
        footer.querySelectorAll('div.tNJnf,div.pFGZ_').forEach(function (container) {
            if (Array.prototype.some.call(container.querySelectorAll('a[href]'), isObservedSocialLink)) {
                mark(container);
            }
        });
        // Real mobile footer: the app explanation and two image download badges
        // are inside wUk6S. Require the observed destinations AND badge assets,
        // never the hash class alone or the shared BqsB6 footer layout class.
        footer.querySelectorAll('div.wUk6S').forEach(function (container) {
            var links = Array.prototype.slice.call(container.querySelectorAll('a[href]'));
            var android = links.some(function (link) {
                var url = parsedLink(link);
                return url && (url.hostname === 'afisha.ru' || url.hostname === 'www.afisha.ru') &&
                    url.pathname === '/androidapp' &&
                    hasObservedBadge(link, ['/assets/c066103b.png', '/assets/a9d6323c.png']);
            });
            var trackedDownload = links.some(function (link) {
                var url = parsedLink(link);
                return url && url.hostname === 'redirect.appmetrica.yandex.com' &&
                    url.pathname === '/serve/316607329581741903' &&
                    hasObservedBadge(link, ['/assets/91dfcca4.png', '/assets/7a48caa9.png']);
            });
            if (android && trackedDownload) {
                mark(container);
                var parent = container.parentElement;
                var isolatedRow = parent && parent.parentElement === footer &&
                    parent.tagName === 'DIV' && parent.classList.contains('BqsB6') &&
                    parent.children.length === 1 && parent.firstElementChild === container &&
                    !Array.prototype.some.call(parent.childNodes, function (node) {
                        return node.nodeType === 3 && String(node.nodeValue || '').trim();
                    });
                if (isolatedRow) {
                    mark(parent);
                }
            }
        });
        footer.querySelectorAll('a[href]').forEach(function (link) {
            try {
                var url = new URL(link.getAttribute('href'), window.location.href);
                if ((url.hostname === 'afisha.ru' || url.hostname === 'www.afisha.ru') &&
                    (url.pathname === '/androidapp' || url.pathname === '/article/contact/')) {
                    mark(link);
                }
            } catch (e) {
            }
        });
    });
    // A source framework can reuse a marked DOM node for normal content. Keep
    // source/observed-Chinese ad labels hidden, but release markers that lost
    // every exact ad/footer predicate, rather than hiding the reused node forever.
    afishaStaticNoiseOwnedNodes.forEach(function (node) {
        if (!node.isConnected || !targets.has(node)) {
            if (node.getAttribute('data-ark-afisha-noise') === '1') {
                node.removeAttribute('data-ark-afisha-noise');
                cleared += 1;
            }
            afishaStaticNoiseOwnedNodes.delete(node);
        }
    });
    targets.forEach(function (node) {
        if (node.getAttribute('data-ark-afisha-noise') !== '1') {
            node.setAttribute('data-ark-afisha-noise', '1');
            marked += 1;
        }
        afishaStaticNoiseOwnedNodes.add(node);
    });
    window.__arkAfishaStaticCleanupStats = {
        active: true,
        markedThisPass: marked,
        clearedThisPass: cleared,
        totalMarked: document.querySelectorAll('[data-ark-afisha-noise="1"]').length
    };
    return true;
}

function clickConfiguredCloseSelectors(selectors) {
    try {
        if (isAfishaCleanupProfile() && !isAfishaPublicCleanupDocument()) {
            return;
        }
        selectors.forEach(function (selector) {
            querySelectorAllSafe(selector).forEach(function (button) {
                if (!button || !isVisibleElement(button) || isNavElement(button)) {
                    return;
                }
                button.click();
                if (!isAfishaCleanupProfile()) {
                    restorePageLocks();
                }
            });
        });
    } catch (e) {
    }
}

function restorePageLocks() {
    try {
        var roots = [
            document.documentElement,
            document.body,
            document.querySelector('#root'),
            document.querySelector('#app'),
            document.querySelector('[data-reactroot]'),
            document.querySelector('[class*="app"]'),
            document.querySelector('[class*="layout"]')
        ];
        roots.forEach(function (el) {
            if (!el || !el.style) {
                return;
            }
            ['overflow', 'overflow-y', 'position', 'touch-action'].forEach(function (prop) {
                el.style.removeProperty(prop);
            });
            if (el.classList) {
                ['modal-open', 'no-scroll', 'scroll-lock', 'locked', 'body-lock'].forEach(function (cls) {
                    el.classList.remove(cls);
                });
            }
        });
    } catch (e) {
    }
}

function isVisibleElement(el) {
    if (!el || !el.getBoundingClientRect) {
        return false;
    }
    try {
        var rect = el.getBoundingClientRect();
        var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
        return rect.width > 0 && rect.height > 0 && (!style || style.visibility !== 'hidden');
    } catch (e) {
        return false;
    }
}

function tryCloseContainer(container) {
    try {
        if (!container || !container.querySelectorAll || isFooterShell(container)) {
            return false;
        }
        var closeSelector = [
            'button[aria-label*="close" i]',
            'button[aria-label*="закры" i]',
            '[role="button"][aria-label*="close" i]',
            '[role="button"][aria-label*="закры" i]',
            'button[data-n*="close" i]',
            '[data-n*="close" i]',
            '[class*="close" i]',
            '[class*="Close"]'
        ].join(',');
        var buttons = Array.prototype.slice.call(container.querySelectorAll(closeSelector));
        var rect = container.getBoundingClientRect ? container.getBoundingClientRect() : null;
        var topRightButtons =
            Array.prototype.slice.call(container.querySelectorAll('button,[role="button"]')).filter(function (button) {
                if (!rect || !button.getBoundingClientRect || !isVisibleElement(button)) {
                    return false;
                }
                var br = button.getBoundingClientRect();
                return br.top <= rect.top + Math.max(96, rect.height * 0.25) &&
                    br.left >= rect.right - Math.max(128, rect.width * 0.35);
            });
        buttons = buttons.concat(topRightButtons);
        for (var i = 0; i < buttons.length; i += 1) {
            var button = buttons[i];
            if (!isVisibleElement(button) || isNavElement(button)) {
                continue;
            }
            button.click();
            restorePageLocks();
            return true;
        }
    } catch (e) {
    }
    return false;
}

function normalizedText(el) {
    try {
        return (el && (el.innerText || el.textContent) || '').replace(/\\s+/g, ' ').trim().toLowerCase();
    } catch (e) {
        return '';
    }
}

function isOverlayLike(el) {
    if (!el || !el.getBoundingClientRect) {
        return false;
    }
    try {
        var style = window.getComputedStyle ? window.getComputedStyle(el) : null;
        var position = style ? style.position : '';
        var zIndex = style ? parseInt(style.zIndex || '0', 10) : 0;
        var rect = el.getBoundingClientRect();
        var vh = window.innerHeight || document.documentElement.clientHeight || 0;
        var vw = window.innerWidth || document.documentElement.clientWidth || 0;
        var className = String(el.className || '').toLowerCase();
        var modalMarker =
            el.getAttribute && (el.getAttribute('role') === 'dialog' || el.getAttribute('aria-modal') === 'true');
        var classMarker = className.indexOf('modal') !== -1 || className.indexOf('popup') !== -1 ||
            className.indexOf('bottom-sheet') !== -1 || className.indexOf('cookie') !== -1 ||
            className.indexOf('consent') !== -1;
        var fixedMarker = position === 'fixed' || position === 'sticky' || zIndex >= 10;
        var bottomMarker = vh > 0 && vw > 0 && rect.top > vh * 0.45 && rect.width > vw * 0.55;
        return !!modalMarker || !!classMarker || !!fixedMarker || !!bottomMarker;
    } catch (e) {
        return false;
    }
}

function findOverlayContainer(node) {
    var current = node;
    var best = null;
    var steps = 0;
    while (current && current !== document.body && steps < 8) {
        if (isNavElement(current)) {
            return null;
        }
        if (isOverlayLike(current)) {
            best = current;
        }
        current = current.parentElement;
        steps += 1;
    }
    return best;
}

function getScrollableCandidates() {
    try {
        var selectors = [
            'main',
            '#root',
            '#app',
            '[data-reactroot]',
            '[class*="app"]',
            '[class*="page"]',
            '[class*="layout"]',
            '[class*="content"]',
            '[class*="scroll"]'
        ].join(',');
        var nodes = Array.prototype.slice.call(document.querySelectorAll(selectors));
        Array.prototype.slice.call(document.querySelectorAll('body *')).forEach(function (el) {
            try {
                if (!el || !el.getBoundingClientRect) {
                    return;
                }
                if ((el.scrollHeight || 0) - (el.clientHeight || 0) <= 8) {
                    return;
                }
                var rect = el.getBoundingClientRect();
                if (rect.height < 180 || rect.width < Math.max(240, (window.innerWidth || 0) * 0.45)) {
                    return;
                }
                nodes.push(el);
            } catch (e) {
            }
        });
        nodes.push(document.scrollingElement || document.documentElement);
        nodes.push(document.body);
        return nodes.filter(function (el, index, arr) {
            return el && arr.indexOf(el) === index;
        });
    } catch (e) {
        return [document.scrollingElement || document.documentElement, document.body];
    }
}

function getMainScrollElement() {
    var best = null;
    var bestScore = 0;
    getScrollableCandidates().forEach(function (el) {
        try {
            if (!el || !el.getBoundingClientRect) {
                return;
            }
            var rect = el.getBoundingClientRect();
            var scrollable = (el.scrollHeight || 0) - (el.clientHeight || 0);
            if (scrollable <= 8) {
                return;
            }
            var area = Math.max(1, rect.width * rect.height);
            var score = scrollable + Math.min(area / 1000, 2000);
            if (score > bestScore) {
                best = el;
                bestScore = score;
            }
        } catch (e) {
        }
    });
    return best || document.scrollingElement || document.documentElement || document.body;
}

function ensureScrollBridge() {
    try {
        window.__arkScrollBy = function (delta) {
            var amount = Number(delta) || 0;
            var target = getMainScrollElement();
            var beforeTarget = target ? (target.scrollTop || 0) : 0;
            var beforeWindow = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
            restorePageLocks();
            if (target && typeof target.scrollBy === 'function') {
                target.scrollBy(0, amount);
            } else if (target) {
                target.scrollTop = (target.scrollTop || 0) + amount;
            } else {
                window.scrollBy(0, amount);
            }
            var afterTarget = target ? (target.scrollTop || 0) : beforeTarget;
            var afterWindow = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
            if (Math.abs(afterTarget - beforeTarget) < 1 && Math.abs(afterWindow - beforeWindow) < 1) {
                window.scrollBy(0, amount);
            }
            return 'scrolled';
        };
    } catch (e) {
    }
}

function ensureTouchScrollStyle() {
    try {
        if (document.getElementById('__ark-touch-scroll-style')) {
            return;
        }
        var style = document.createElement('style');
        style.id = '__ark-touch-scroll-style';
        style.textContent =
            'html,body{overscroll-behavior:auto!important;-webkit-overflow-scrolling:touch!important}body *{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}input,textarea,[contenteditable="true"]{-webkit-user-select:text!important;user-select:text!important}';
        document.head.appendChild(style);
    } catch (e) {
    }
}

function isHorizontalScrollRegion(el) {
    var current = el;
    var steps = 0;
    while (current && current !== document.body && steps < 8) {
        try {
            var className = String(current.className || '').toLowerCase();
            var role = current.getAttribute ? String(current.getAttribute('role') || '').toLowerCase() : '';
            var dataName = current.getAttribute ?
                String(current.getAttribute('data-n') || current.getAttribute('data-testid') || '').toLowerCase() : '';
            var style = window.getComputedStyle ? window.getComputedStyle(current) : null;
            var overflowX = style ? String(style.overflowX || '') : '';
            var canScrollX = (current.scrollWidth || 0) - (current.clientWidth || 0) > 12;
            var hasMarker = role === 'list' || role === 'group' ||
                className.indexOf('carousel') !== -1 || className.indexOf('slider') !== -1 ||
                className.indexOf('swiper') !== -1 || className.indexOf('gallery') !== -1 ||
                className.indexOf('scroll') !== -1 || className.indexOf('cards') !== -1 ||
                className.indexOf('card') !== -1 || className.indexOf('hotel') !== -1 ||
                className.indexOf('offer') !== -1 || className.indexOf('price') !== -1 ||
                dataName.indexOf('carousel') !== -1 || dataName.indexOf('slider') !== -1 ||
                dataName.indexOf('scroll') !== -1 || dataName.indexOf('card') !== -1 ||
                dataName.indexOf('hotel') !== -1 || dataName.indexOf('offer') !== -1;
            if (canScrollX) {
                return true;
            }
            if (hasMarker && current.querySelectorAll &&
                current.querySelectorAll('a,button,img,picture').length >= 2) {
                return true;
            }
        } catch (e) {
        }
        current = current.parentElement;
        steps += 1;
    }
    return false;
}

function shouldBridgeVerticalScroll(target) {
    if (!target || !target.closest) {
        return false;
    }
    if (target.closest('input,textarea,select,option')) {
        return false;
    }
    if (target.closest(
        '.promo-dialog__list,[data-testid="promo-dialog__list"],.promo-list,.promo-dialog')) {
        return false;
    }
    if (target.closest(
        '.location-bottom-sheet__container,.location-bottom-sheet__list,.location-country-list,.mat-bottom-sheet-container')) {
        return false;
    }
    if (target.closest('img,picture,figure,[role="img"]')) {
        return true;
    }
    var link = target.closest('a');
    if (link && link.querySelector && link.querySelector('img,picture')) {
        return true;
    }
    return isHorizontalScrollRegion(target);
}

function ensureVerticalScrollTrapFix() {
    if (window.__arkScrollTrapBound) {
        return;
    }
    window.__arkScrollTrapBound = true;
    var gesture = {
        active: false,
        locked: false,
        startX: 0,
        startY: 0,
        lastY: 0,
        lastMoveTime: 0,
        velocityY: 0,
        inertiaFrame: 0
    };

    var reset = function () {
        gesture.active = false;
        gesture.locked = false;
        gesture.startX = 0;
        gesture.startY = 0;
        gesture.lastY = 0;
        gesture.lastMoveTime = 0;
        gesture.velocityY = 0;
    };

    var scrollByMain = function (delta) {
        if (window.__arkScrollBy) {
            window.__arkScrollBy(delta);
            return;
        }
        var target = getMainScrollElement();
        if (target && typeof target.scrollBy === 'function') {
            target.scrollBy(0, delta);
        } else if (target) {
            target.scrollTop = (target.scrollTop || 0) + delta;
        } else {
            window.scrollBy(0, delta);
        }
    };

    var stopInertia = function () {
        if (gesture.inertiaFrame) {
            cancelAnimationFrame(gesture.inertiaFrame);
            gesture.inertiaFrame = 0;
        }
    };

    var startInertia = function (v) {
        if (Math.abs(v) < 0.15) {
            return;
        }
        stopInertia();
        var step = function () {
            v *= 0.94;
            if (Math.abs(v) < 0.15) {
                stopInertia();
                return;
            }
            scrollByMain(v * 16);
            gesture.inertiaFrame = requestAnimationFrame(step);
        };
        gesture.inertiaFrame = requestAnimationFrame(step);
    };

    document.addEventListener('touchstart', function (event) {
        var touch = event.touches && event.touches.length > 0 ? event.touches[0] : null;
        stopInertia();
        if (!touch || !shouldBridgeVerticalScroll(event.target)) {
            reset();
            return;
        }
        gesture.active = true;
        gesture.locked = false;
        gesture.startX = touch.clientX;
        gesture.startY = touch.clientY;
        gesture.lastY = touch.clientY;
        gesture.lastMoveTime = Date.now();
        gesture.velocityY = 0;
    }, { capture: true, passive: true });

    document.addEventListener('touchmove', function (event) {
        if (!gesture.active) {
            return;
        }
        var touch = event.touches && event.touches.length > 0 ? event.touches[0] : null;
        if (!touch) {
            reset();
            return;
        }
        var deltaX = touch.clientX - gesture.startX;
        var deltaY = touch.clientY - gesture.startY;
        var absX = Math.abs(deltaX);
        var absY = Math.abs(deltaY);
        if (!gesture.locked) {
            if (absX <= 4 && absY <= 4) {
                return;
            }
            if (absY <= absX * 1.05) {
                reset();
                return;
            }
            gesture.locked = true;
        }
        var scrollDeltaY = gesture.lastY - touch.clientY;
        var now = Date.now();
        if (Math.abs(scrollDeltaY) > 0) {
            event.preventDefault();
            event.stopPropagation();
            scrollByMain(scrollDeltaY);
            gesture.velocityY = scrollDeltaY / Math.max(now - gesture.lastMoveTime, 1);
        }
        gesture.lastY = touch.clientY;
        gesture.lastMoveTime = now;
    }, { capture: true, passive: false });

    ['touchend', 'touchcancel'].forEach(function (eventName) {
        document.addEventListener(eventName, function () {
            var v = gesture.velocityY;
            var shouldContinue = eventName === 'touchend' && gesture.locked && Math.abs(v) >= 0.15;
            reset();
            if (shouldContinue) {
                startInertia(v);
            }
        }, { capture: true, passive: true });
    });
}

function schedulePurify(delay) {
    try {
        clearTimeout(window.__arkPurifyTimer);
        window.__arkPurifyTimer = setTimeout(function () {
            if (window.__arkPurifyObserver) {
                window.__arkPurifyObserver.disconnect();
            }
            var afishaActive = applyAfishaStaticNoiseCleanup();
            if (isAfishaCleanupProfile() && !afishaActive) {
                observePurifyMutations();
                return;
            }
            hideConfiguredNoise();
            hideByTextKeywords();
            normalizeUrls();
            applyCurrentSiteCompatibilityFixes();
            if (window.__arkPurifyEnableVerticalScrollTrapFix) {
                restorePageLocks();
                ensureTouchScrollStyle();
                ensureScrollBridge();
                ensureVerticalScrollTrapFix();
            }
            observePurifyMutations();
        }, delay || 80);
    } catch (e) {
    }
}

function observePurifyMutations() {
    if (!window.__arkPurifyObserver || !document.body) {
        return;
    }
    window.__arkPurifyObserver.observe(document.body, {
        childList: true,
        subtree: true
    });
    window.__arkPurifyObservedBody = document.body;
}

function ensurePurifyObserver() {
    try {
        if (!document.body || !window.MutationObserver) {
            return;
        }
        if (window.__arkPurifyObserver) {
            if (window.__arkPurifyObservedBody !== document.body) {
                window.__arkPurifyObserver.disconnect();
                observePurifyMutations();
            }
            return;
        }
        window.__arkPurifyPaused = false;
        window.__arkPurifyObserver = new MutationObserver(function () {
            if (window.__arkPurifyPaused) {
                return;
            }
            schedulePurify(120);
        });
        observePurifyMutations();
    } catch (e) {
    }
}

function installScrollPerfProfiler() {
    try {
        if (window.__arkScrollPerf && window.__arkScrollPerf.installed) {
            return;
        }
        var state = {
            active: false,
            startTime: 0,
            lastFrameTime: 0,
            firstInputTime: 0,
            lastInputTime: 0,
            lastScrollTime: 0,
            firstScrollTime: 0,
            startScrollY: 0,
            lastScrollY: 0,
            rafId: 0,
            idleTimer: 0,
            frames: [],
            inputs: [],
            scrolls: [],
            loafs: [],
            longTasks: [],
            reports: []
        };

        function getScrollY() {
            try {
                return window.pageYOffset ||
                    (document.scrollingElement || document.documentElement || { scrollTop: 0 }).scrollTop || 0;
            } catch (e) {
                return 0;
            }
        }

        function percentile(values, p) {
            if (!values || values.length === 0) {
                return 0;
            }
            var sorted = values.slice().sort(function (a, b) {
                return a - b;
            });
            var index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
            return Math.round(sorted[index] * 100) / 100;
        }

        function mean(values) {
            if (!values || values.length === 0) {
                return 0;
            }
            var sum = values.reduce(function (acc, value) {
                return acc + value;
            }, 0);
            return Math.round((sum / values.length) * 100) / 100;
        }

        function makeReport(reason) {
            var frameDeltas = state.frames.slice(1).map(function (frame) {
                return frame.delta;
            }).filter(function (delta) {
                return delta > 0;
            });
            var total = frameDeltas.length;
            var under16 = frameDeltas.filter(function (delta) {
                return delta <= 16.67;
            }).length;
            var over33 = frameDeltas.filter(function (delta) {
                return delta > 33.33;
            }).length;
            var over50 = frameDeltas.filter(function (delta) {
                return delta > 50;
            }).length;
            var over66 = frameDeltas.filter(function (delta) {
                return delta > 66.67;
            }).length;
            var duration = Math.max(0, performance.now() - state.startTime);
            var scrollDelta = state.lastScrollY - state.startScrollY;
            var firstScrollLatency = state.firstScrollTime > 0 && state.firstInputTime > 0
                ? Math.max(0, state.firstScrollTime - state.firstInputTime)
                : null;
            return {
                reason: reason || 'idle',
                url: String(location.href || ''),
                startedAt: Math.round(state.startTime),
                durationMs: Math.round(duration),
                frameCount: total,
                avgFrameMs: mean(frameDeltas),
                p50FrameMs: percentile(frameDeltas, 0.50),
                p95FrameMs: percentile(frameDeltas, 0.95),
                p99FrameMs: percentile(frameDeltas, 0.99),
                smoothRate60: total > 0 ? Math.round((under16 / total) * 10000) / 100 : 0,
                jankRate33: total > 0 ? Math.round((over33 / total) * 10000) / 100 : 0,
                loafRate50: total > 0 ? Math.round((over50 / total) * 10000) / 100 : 0,
                severeJankRate66: total > 0 ? Math.round((over66 / total) * 10000) / 100 : 0,
                jankFrames33: over33,
                loafFrames50: over50,
                severeJankFrames66: over66,
                scrollEvents: state.scrolls.length,
                inputEvents: state.inputs.length,
                scrollDeltaPx: Math.round(scrollDelta),
                absScrollDeltaPx: Math.round(Math.abs(scrollDelta)),
                firstScrollLatencyMs: firstScrollLatency === null ? null : Math.round(firstScrollLatency * 100) / 100,
                longAnimationFrames: state.loafs.length,
                longTasks: state.longTasks.length
            };
        }

        function publish(report) {
            try {
                state.reports.push(report);
                if (state.reports.length > 20) {
                    state.reports.shift();
                }
                window.__arkLastScrollPerfReport = report;
                if (window.nativeBridge && typeof window.nativeBridge.onPerfReport === 'function') {
                    window.nativeBridge.onPerfReport(JSON.stringify(report));
                }
                if (window.console && console.info) {
                    console.info('[ark-scroll-perf]', JSON.stringify(report));
                }
            } catch (e) {
            }
        }

        function stop(reason) {
            if (!state.active) {
                return makeReport(reason || 'inactive');
            }
            state.active = false;
            if (state.rafId) {
                cancelAnimationFrame(state.rafId);
                state.rafId = 0;
            }
            if (state.idleTimer) {
                clearTimeout(state.idleTimer);
                state.idleTimer = 0;
            }
            var report = makeReport(reason || 'stop');
            publish(report);
            return report;
        }

        function scheduleIdleStop() {
            if (state.idleTimer) {
                clearTimeout(state.idleTimer);
            }
            state.idleTimer = setTimeout(function () {
                stop('idle');
            }, 900);
        }

        function sampleFrame(timestamp) {
            if (!state.active) {
                return;
            }
            var delta = state.lastFrameTime > 0 ? timestamp - state.lastFrameTime : 0;
            state.frames.push({
                t: Math.round(timestamp - state.startTime),
                delta: Math.round(delta * 100) / 100,
                y: Math.round(getScrollY())
            });
            if (state.frames.length > 1500) {
                state.frames.shift();
            }
            state.lastFrameTime = timestamp;
            state.rafId = requestAnimationFrame(sampleFrame);
        }

        function start(reason) {
            if (state.active) {
                scheduleIdleStop();
                return;
            }
            state.active = true;
            state.startTime = performance.now();
            state.lastFrameTime = 0;
            state.firstInputTime = 0;
            state.lastInputTime = 0;
            state.lastScrollTime = 0;
            state.firstScrollTime = 0;
            state.startScrollY = getScrollY();
            state.lastScrollY = state.startScrollY;
            state.frames = [];
            state.inputs = [];
            state.scrolls = [];
            state.loafs = [];
            state.longTasks = [];
            state.rafId = requestAnimationFrame(sampleFrame);
            scheduleIdleStop();
            if (reason) {
                state.inputs.push({ type: 'start:' + reason, t: 0, y: Math.round(state.startScrollY) });
            }
        }

        function markInput(type) {
            var now = performance.now();
            if (!state.active) {
                start(type);
            }
            if (state.firstInputTime === 0) {
                state.firstInputTime = now;
            }
            state.lastInputTime = now;
            state.inputs.push({ type: type, t: Math.round(now - state.startTime), y: Math.round(getScrollY()) });
            if (state.inputs.length > 300) {
                state.inputs.shift();
            }
            scheduleIdleStop();
        }

        function markScroll() {
            var now = performance.now();
            if (!state.active) {
                start('scroll');
            }
            var y = getScrollY();
            state.lastScrollTime = now;
            state.lastScrollY = y;
            if (state.firstScrollTime === 0 && Math.abs(y - state.startScrollY) >= 1) {
                state.firstScrollTime = now;
            }
            state.scrolls.push({ t: Math.round(now - state.startTime), y: Math.round(y) });
            if (state.scrolls.length > 500) {
                state.scrolls.shift();
            }
            scheduleIdleStop();
        }

        ['touchstart', 'touchmove', 'wheel', 'pointerdown', 'pointermove'].forEach(function (eventName) {
            document.addEventListener(eventName, function () {
                markInput(eventName);
            }, { capture: true, passive: true });
        });
        window.addEventListener('scroll', markScroll, { capture: true, passive: true });
        document.addEventListener('scroll', markScroll, { capture: true, passive: true });

        try {
            if (window.PerformanceObserver) {
                if (PerformanceObserver.supportedEntryTypes &&
                    PerformanceObserver.supportedEntryTypes.indexOf('long-animation-frame') !== -1) {
                    var loafObserver = new PerformanceObserver(function (list) {
                        list.getEntries().forEach(function (entry) {
                            if (state.active) {
                                state.loafs.push({
                                    start: Math.round(entry.startTime),
                                    duration: Math.round(entry.duration * 100) / 100
                                });
                            }
                        });
                    });
                    loafObserver.observe({ type: 'long-animation-frame', buffered: true });
                }
                if (PerformanceObserver.supportedEntryTypes &&
                    PerformanceObserver.supportedEntryTypes.indexOf('longtask') !== -1) {
                    var longTaskObserver = new PerformanceObserver(function (list) {
                        list.getEntries().forEach(function (entry) {
                            if (state.active) {
                                state.longTasks.push({
                                    start: Math.round(entry.startTime),
                                    duration: Math.round(entry.duration * 100) / 100
                                });
                            }
                        });
                    });
                    longTaskObserver.observe({ type: 'longtask', buffered: true });
                }
            }
        } catch (e) {
        }

        window.__arkScrollPerf = {
            installed: true,
            start: start,
            stop: stop,
            report: function () {
                return makeReport('manual');
            },
            latest: function () {
                return state.reports.length ? state.reports[state.reports.length - 1] : makeReport('latest');
            },
            reports: function () {
                return state.reports.slice();
            },
            reset: function () {
                state.reports = [];
                window.__arkLastScrollPerfReport = null;
            }
        };
    } catch (e) {
    }
}

function hideByTextKeywords() {
    try {
        var keywords = window.__arkPurifyKeywords;
        if (!keywords || keywords.length === 0) {
            return;
        }
        var selector = 'h1,h2,h3,h4,p,span,button,a,div[class*="title"],div[class*="caption"]';
        document.querySelectorAll(selector).forEach(function (node) {
            var text = normalizedText(node);
            if (!text || text.length > 160) {
                return;
            }
            var matched = keywords.some(function (kw) {
                return text.indexOf(kw.toLowerCase()) !== -1;
            });
            if (!matched) {
                return;
            }
            var container = node.closest(
                'footer,[class*="subscribe"],[class*="newsletter"],[class*="share"],[class*="social-share"]');
            if (!container && node.parentElement) {
                container = findOverlayContainer(node);
            }
            if (container && isNavElement(container)) {
                return;
            }
            if (tryCloseContainer(container)) {
                return;
            }
            hideContainer(container || node);
        });
    } catch (e) {
    }
}

function hideConfiguredNoise() {
    try {
        var configuredSelectors = normalizeSelectorList(window.__arkPurifyHideSelectors || window.__arkPurifyHideSelectorText);
        var configuredKeywords = window.__arkPurifyKeywords;
        var configuredHideAncestorRules = window.__arkPurifyHideAncestorRules;
        var configuredOverlaySelectors = window.__arkPurifyOverlaySelectors;
        var configuredCloseClickSelectors = normalizeSelectorList(window.__arkPurifyCloseClickSelectors);
        var hasSelectors = configuredSelectors.length > 0;
        var hasKeywords = !!configuredKeywords && configuredKeywords.length > 0;
        var hasHideAncestorRules = !!configuredHideAncestorRules && configuredHideAncestorRules.length > 0;
        var hasOverlays = !!configuredOverlaySelectors && configuredOverlaySelectors.length > 0;
        var hasCloseClickSelectors = configuredCloseClickSelectors.length > 0;
        if (!hasSelectors && !hasKeywords && !hasHideAncestorRules && !hasOverlays && !hasCloseClickSelectors) {
            return;
        }

        if (hasCloseClickSelectors) {
            clickConfiguredCloseSelectors(configuredCloseClickSelectors);
        }
        if (hasSelectors) {
            installConfiguredHideStyle(configuredSelectors);
            hideConfiguredSelectorMatches(configuredSelectors);
        }
        if (hasHideAncestorRules) {
            hideConfiguredAncestors(configuredHideAncestorRules);
        }
        var keywords = configuredKeywords;
        if (!hasKeywords) {
            return;
        }
        var selector = configuredOverlaySelectors.concat([
            'aside',
            'footer',
            '[role="dialog"]',
            '[aria-modal="true"]',
            '[class*="modal"]',
            '[class*="popup"]',
            '[class*="dialog"]',
            '[class*="subscribe"]',
            '[class*="newsletter"]',
            '[class*="social"]',
            '[class*="footer"]'
        ]).join(',');
        document.querySelectorAll(selector).forEach(function (node) {
            if (isNavElement(node)) {
                return;
            }
            var text = normalizedText(node);
            if (!text || text.length < 3) {
                return;
            }
            var matched = keywords.some(function (keyword) {
                return text.indexOf(String(keyword).toLowerCase()) !== -1;
            });
            if (matched) {
                hideContainer(node);
            }
        });
        document.querySelectorAll('h1,h2,h3,h4,p,span,button,a,div[class*="title"],div[class*="caption"]')
            .forEach(function (node) {
                if (isNavElement(node) || !isVisibleElement(node)) {
                    return;
                }
                var text = normalizedText(node);
                if (!text || text.length > 220) {
                    return;
                }
                var matched = keywords.some(function (keyword) {
                    return text.indexOf(String(keyword).toLowerCase()) !== -1;
                });
                if (!matched) {
                    return;
                }
                var container = findOverlayContainer(node);
                var current = node;
                var steps = 0;
                while (!container && current && current.parentElement && current.parentElement !== document.body &&
                    steps < 6) {
                    current = current.parentElement;
                    if (isNavElement(current)) {
                        return;
                    }
                    var parentText = normalizedText(current);
                    if (parentText && parentText.length > text.length && parentText.length < 1200) {
                        container = current;
                    }
                    steps += 1;
                }
                hideContainer(container || node);
            });
    } catch (e) {
    }
}

function normalizeUrls() {
    try {
        var rules = window.__arkPurifyRules;
        if (!rules || rules.length === 0) {
            return;
        }
        document.querySelectorAll('a[href],area[href]').forEach(function (node) {
            if (node && node.href) {
                var url = node.href;
                rules.forEach(function (rule) {
                    while (url.indexOf(rule[0]) !== -1) {
                        url = url.replace(rule[0], rule[1]);
                    }
                });
                if (url !== node.href) {
                    node.href = url;
                }
            }
            if (node && node.getAttribute) {
                var href = node.getAttribute('href');
                if (href) {
                    rules.forEach(function (rule) {
                        while (href.indexOf(rule[0]) !== -1) {
                            href = href.replace(rule[0], rule[1]);
                        }
                    });
                    if (href !== node.getAttribute('href')) {
                        node.setAttribute('href', href);
                    }
                }
            }
        });
    } catch (e) {
    }
}

function isCurrentSiteHost() {
    try {
        var host = String(window.location && window.location.hostname || '').toLowerCase();
        return host === window.__arkCurrentSiteDomain || host.slice(-13) === window.__arkCurrentSiteDomain;
    } catch (e) {
        return false;
    }
}

function currentSiteAccessibleText(node) {
    try {
        if (!node) {
            return '';
        }
        var values = [
            normalizedText(node),
            node.getAttribute && node.getAttribute('aria-label'),
            node.getAttribute && node.getAttribute('title'),
            node.getAttribute && node.getAttribute('alt')
        ];
        if (node.querySelectorAll) {
            node.querySelectorAll('[aria-label],[title],[alt]').forEach(function (child) {
                values.push(child.getAttribute('aria-label'));
                values.push(child.getAttribute('title'));
                values.push(child.getAttribute('alt'));
            });
        }
        return values.filter(Boolean)
            .join(' ')
            .replace(/\\s+/g, ' ')
            .trim()
            .toLowerCase();
    } catch (e) {
        return '';
    }
}

function isCurrentSitePlaceholderImage(url) {
    var value = String(url || '').trim().toLowerCase();
    return !value || value.indexOf('data:image/gif') === 0 || value.indexOf('data:image/svg') === 0;
}

function currentSiteDirectImageFallback(img) {
    try {
        if (!img || !img.getAttribute) {
            return '';
        }
        var direct = img.getAttribute('src') || img.getAttribute('data-src') ||
            img.getAttribute('data-lazy-src') || img.getAttribute('data-original') || '';
        if (!isCurrentSitePlaceholderImage(direct)) {
            return direct;
        }
        var picture = img.closest && img.closest('picture');
        if (!picture || !picture.querySelectorAll) {
            return '';
        }
        var candidates = Array.prototype.slice.call(picture.querySelectorAll('source'));
        var jpeg = candidates.find(function (source) {
            var value = source.getAttribute('srcset') || source.getAttribute('data-srcset') || '';
            var type = String(source.getAttribute('type') || '').toLowerCase();
            return value &&
                (type.indexOf('jpeg') !== -1 || type.indexOf('jpg') !== -1 || /\\.jpe?g(?:\\?|$)/i.test(value));
        });
        return jpeg ? String(jpeg.getAttribute('srcset') || jpeg.getAttribute('data-srcset') || '').split(',')[0].trim()
            .split(/\\s+/)[0] : '';
    } catch (e) {
        return '';
    }
}

function activateCurrentSiteImageFallback(img, fallbackUrl) {
    try {
        if (!img || !fallbackUrl || isCurrentSitePlaceholderImage(fallbackUrl) ||
            img.getAttribute('data-ark-ga-image-fallback') === '1') {
            return false;
        }
        img.setAttribute('data-ark-ga-image-fallback', '1');
        var picture = img.closest && img.closest('picture');
        if (picture && picture.querySelectorAll) {
            picture.querySelectorAll('source').forEach(function (source) {
                source.setAttribute('media', 'not all');
            });
        }
        img.removeAttribute('loading');
        img.setAttribute('decoding', 'async');
        img.src = fallbackUrl;
        return true;
    } catch (e) {
        return false;
    }
}

function revealCurrentSiteProductImage(img) {
    try {
        if (!img || !img.style) {
            return;
        }
        if (img.getAttribute('data-ark-ga-image-revealed') !== '1') {
            [img, img.closest && img.closest('picture')].forEach(function (node) {
                if (!node || !node.style) {
                    return;
                }
                node.style.setProperty('opacity', '1', 'important');
                node.style.setProperty('visibility', 'visible', 'important');
                node.style.setProperty('display', 'block', 'important');
            });
            img.setAttribute('data-ark-ga-image-revealed', '1');
        }

        var galleryContent = img.closest && img.closest('[class*="hover-gallery__item-content"]');
        if (galleryContent && galleryContent.style && galleryContent.getAttribute('data-ark-ga-zfixed') !== '1') {
            galleryContent.style.setProperty('z-index', '1', 'important');
            galleryContent.style.setProperty('opacity', '1', 'important');
            galleryContent.style.setProperty('visibility', 'visible', 'important');
            galleryContent.setAttribute('data-ark-ga-zfixed', '1');
        }
        var galleryItem = img.closest && img.closest('[class*="hover-gallery__item"]');
        if (galleryItem && galleryItem.style && galleryItem.getAttribute('data-ark-ga-zfixed') !== '1') {
            galleryItem.style.setProperty('z-index', '1', 'important');
            galleryItem.setAttribute('data-ark-ga-zfixed', '1');
        }
    } catch (e) {
    }
}

function repairCurrentSiteProductImages() {
    if (!isCurrentSiteHost()) {
        return;
    }
    var now = Date.now();
    if (window.__arkCurrentSiteImageLastRun && now - window.__arkCurrentSiteImageLastRun < 500) {
        return;
    }
    window.__arkCurrentSiteImageLastRun = now;
    try {
        if (!document.getElementById('__ark-currentSite-product-image-style')) {
            var style = document.createElement('style');
            style.id = '__ark-currentSite-product-image-style';
            style.textContent =
                '[class*="product-card-vertical__ratio_11_13"]{' +
                    'aspect-ratio:11/13!important;min-height:1px!important}' +
                    '[class*="hover-gallery__item"] [class*="hover-gallery__item-content"]{' +
                    'z-index:1!important}' +
                    'article [class*="product-card-media"] picture,' +
                    '[class*="product-card"] [class*="media"] picture{' +
                    'opacity:1!important;visibility:visible!important}' +
                    'article [class*="product-card-media"] img,' +
                    '[class*="product-card"] [class*="media"] picture img{' +
                    'width:100%!important;height:100%!important;opacity:1!important;' +
                    'visibility:visible!important;display:block!important}';
            document.head.appendChild(style);
        }

        var viewportHeight = window.innerHeight || document.documentElement.clientHeight || 0;
        var scanned = 0;
        var eager = 0;
        var fallback = 0;
        var pending = 0;
        document.querySelectorAll('main img,article img,[class*="product-card"] img').forEach(function (img) {
            try {
                var sourceUrl = String(img.currentSrc || img.getAttribute('src') || '');
                var isProductAsset = sourceUrl.toLowerCase().indexOf('cdn.order.taximaxim.com/p/p/') !== -1 ||
                    !!(img.closest && img.closest('[class*="product-card"]'));
                if (!isProductAsset) {
                    return;
                }
                if (!img.getBoundingClientRect) {
                    return;
                }
                var rect = img.getBoundingClientRect();
                if (rect.width < 24 || rect.height < 24 || rect.bottom < -700 ||
                    rect.top > viewportHeight + 1200) {
                    return;
                }
                scanned += 1;
                revealCurrentSiteProductImage(img);
                var direct = currentSiteDirectImageFallback(img);
                var current = String(img.currentSrc || img.getAttribute('src') || '');
                var hasRealImage = (img.naturalWidth || 0) > 1 && !isCurrentSitePlaceholderImage(current);
                if (hasRealImage) {
                    return;
                }

                if (img.getAttribute('loading') === 'lazy') {
                    img.setAttribute('loading', 'eager');
                    eager += 1;
                }
                if (img.getAttribute('data-ark-ga-image-watch') !== '1') {
                    img.setAttribute('data-ark-ga-image-watch', '1');
                    img.addEventListener('error', function () {
                        activateCurrentSiteImageFallback(img, currentSiteDirectImageFallback(img));
                    }, { once: true });
                    setTimeout(function () {
                        try {
                            var loaded = (img.naturalWidth || 0) > 1 &&
                                !isCurrentSitePlaceholderImage(img.currentSrc || img.getAttribute('src'));
                            if (!loaded && activateCurrentSiteImageFallback(img, currentSiteDirectImageFallback(img))) {
                                scheduleCurrentSiteImageRepair(500);
                            }
                        } catch (e) {
                        }
                    }, 900);
                }
                if (!direct) {
                    pending += 1;
                } else if (img.complete && (img.naturalWidth || 0) <= 1 &&
                    activateCurrentSiteImageFallback(img, direct)) {
                    fallback += 1;
                }
            } catch (e) {
            }
        });

        var stats = {
            scanned: scanned,
            eager: eager,
            fallback: fallback,
            pending: pending
        };
        window.__arkCurrentSiteImageStats = stats;
        var signature = JSON.stringify(stats);
        if (signature !== window.__arkCurrentSiteImageStatsSignature && (eager > 0 || fallback > 0 || pending > 0)) {
            window.__arkCurrentSiteImageStatsSignature = signature;
            console.info('[ark-ga-images] ' + signature);
        }
    } catch (e) {
    }
}

function scheduleCurrentSiteImageRepair(delay) {
    try {
        clearTimeout(window.__arkCurrentSiteImageTimer);
        window.__arkCurrentSiteImageTimer = setTimeout(repairCurrentSiteProductImages, delay || 80);
    } catch (e) {
    }
}

function installCurrentSiteImageCompatibility() {
    if (!isCurrentSiteHost()) {
        return;
    }
    repairCurrentSiteProductImages();
    if (window.__arkCurrentSiteImageBound) {
        return;
    }
    window.__arkCurrentSiteImageBound = true;
    ['scroll', 'resize', 'orientationchange'].forEach(function (eventName) {
        window.addEventListener(eventName, function () {
            scheduleCurrentSiteImageRepair(120);
        }, { capture: true, passive: true });
    });
    document.addEventListener('touchend', function () {
        scheduleCurrentSiteImageRepair(100);
    }, { capture: true, passive: true });
}

function closeCurrentSiteSearch() {
    try {
        var overlay = document.getElementById('__ark-currentSite-search');
        if (overlay) {
            overlay.remove();
        }
        document.documentElement.style.removeProperty('overflow');
        if (document.body) {
            document.body.style.removeProperty('overflow');
        }
    } catch (e) {
    }
}

function installCurrentSiteSearchFallback() {
    if (!isCurrentSiteHost() || window.__arkCurrentSiteSearchBound) {
        return;
    }
    window.__arkCurrentSiteSearchBound = true;
    document.addEventListener('click', function (event) {
        try {
            var target = event.target && event.target.closest ?
                event.target.closest('button,[role="button"],a') : null;
            if (!target || target.closest('#__ark-currentSite-search')) {
                return;
            }
            var label = currentSiteAccessibleText(target);
            if (label !== 'поиск' && label !== 'search' && label !== '搜索') {
                return;
            }
            if (!target.closest('header,[role="banner"],nav')) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            if (event.stopImmediatePropagation) {
                event.stopImmediatePropagation();
            }
            showCurrentSiteSearch();
        } catch (e) {
        }
    }, true);
}

function fixCurrentSitePromoDialogScroll() {
    if (!isCurrentSiteHost()) {
        return;
    }
    try {
        if (!document.getElementById('__ark-currentSite-promo-scroll-style')) {
            var style = document.createElement('style');
            style.id = '__ark-currentSite-promo-scroll-style';
            style.textContent =
                '.promo-dialog__list,[data-testid="promo-dialog__list"]{' +
                    'overflow-y:auto!important;' +
                    '-webkit-overflow-scrolling:touch!important;' +
                    'touch-action:pan-y!important;' +
                    'overscroll-behavior:contain!important}' +
                    '.promo-list{' +
                    '-webkit-overflow-scrolling:touch!important;' +
                    'touch-action:pan-y!important;' +
                    'overscroll-behavior:contain!important}' +
                    '.promo-item,.promo-item *{' +
                    'touch-action:pan-y!important}';
            document.head.appendChild(style);
        }
        var promoList = document.querySelector('[data-testid="promo-dialog__list"],.promo-dialog__list');
        if (promoList && promoList.style && promoList.getAttribute('data-ark-ga-promo-fixed') !== '1') {
            promoList.style.setProperty('-webkit-overflow-scrolling', 'touch', 'important');
            promoList.style.setProperty('touch-action', 'pan-y', 'important');
            promoList.style.setProperty('overscroll-behavior', 'contain', 'important');
            promoList.style.setProperty('overflow-y', 'auto', 'important');
            promoList.setAttribute('data-ark-ga-promo-fixed', '1');
        }
    } catch (e) {
    }
}

function fixCurrentSiteBottomSheetScroll() {
    if (!isCurrentSiteHost()) {
        return;
    }
    try {
        if (!document.getElementById('__ark-currentSite-bottom-sheet-scroll-style')) {
            var style = document.createElement('style');
            style.id = '__ark-currentSite-bottom-sheet-scroll-style';
            style.textContent =
                '.mat-bottom-sheet-container{' +
                    'max-height:80vh!important;' +
                    'overflow-y:auto!important;' +
                    '-webkit-overflow-scrolling:touch!important;' +
                    'overscroll-behavior:contain!important}' +
                    '.location-bottom-sheet__container{' +
                    'max-height:80vh!important;' +
                    'overflow:hidden!important}' +
                    '.location-bottom-sheet__list{' +
                    'overflow-y:auto!important;' +
                    '-webkit-overflow-scrolling:touch!important;' +
                    'touch-action:pan-y!important;' +
                    'overscroll-behavior:contain!important;' +
                    'max-height:calc(80vh - 48px)!important}' +
                    '.location-country-list,.location-country-list__column{' +
                    'overflow:visible!important;' +
                    'touch-action:pan-y!important}' +
                    '.location-country-list__item,.mat-mdc-option{' +
                    'touch-action:pan-y!important}';
            document.head.appendChild(style);
        }
        var list = document.querySelector('.location-bottom-sheet__list');
        if (list && list.style && list.getAttribute('data-ark-ga-bs-fixed') !== '1') {
            list.style.setProperty('overflow-y', 'auto', 'important');
            list.style.setProperty('-webkit-overflow-scrolling', 'touch', 'important');
            list.style.setProperty('touch-action', 'pan-y', 'important');
            list.style.setProperty('overscroll-behavior', 'contain', 'important');
            list.setAttribute('data-ark-ga-bs-fixed', '1');
        }
    } catch (e) {
    }
}

function installCurrentSiteMapInteractionGuard() {
    if (!isCurrentSiteHost() || window.__arkCurrentSiteMapGuardBound) {
        return;
    }
    window.__arkCurrentSiteMapGuardBound = true;
    var mapResumeTimer = 0;
    document.addEventListener('touchstart', function (e) {
        try {
            var target = e.target;
            if (target && target.closest && target.closest(
                '.maplibregl-canvas,.axiom-map,axiom-mc-map,app-map,canvas[aria-label="Map"]'
            )) {
                window.__arkPurifyPaused = true;
                clearTimeout(mapResumeTimer);
            }
        } catch (e) {
        }
    }, { capture: true, passive: true });
    document.addEventListener('touchmove', function () {
        if (window.__arkPurifyPaused) {
            clearTimeout(mapResumeTimer);
        }
    }, { capture: true, passive: true });
    document.addEventListener('touchend', function () {
        if (window.__arkPurifyPaused) {
            clearTimeout(mapResumeTimer);
            mapResumeTimer = setTimeout(function () {
                window.__arkPurifyPaused = false;
                schedulePurify(200);
            }, 400);
        }
    }, { capture: true, passive: true });
}

function fixCurrentSiteFormMenuTransform() {
    if (!isCurrentSiteHost()) {
        return;
    }
    try {
        var els = document.querySelectorAll('.form-menu, .order-form__content, .order-form__flex-context');
        for (var i = 0; i < els.length; i++) {
            var el = els[i];
            if (el.getAttribute('data-ark-fm-fixed') === '1') {
                continue;
            }
            el.setAttribute('data-ark-fm-fixed', '1');
            (function (menu) {
                var timer = 0;
                var observer = new MutationObserver(function () {
                    clearTimeout(timer);
                    timer = setTimeout(function () {
                        var t = menu.style.transform || '';
                        if (t && t.indexOf('translateY') !== -1 && t.indexOf('translateY(0px)') === -1 &&
                            t.indexOf('translateY(0%)') === -1) {
                            menu.style.setProperty('transform', 'translateY(0px)', 'important');
                            menu.style.transition = 'transform 350ms';
                        }
                    }, 500);
                });
                observer.observe(menu, { attributes: true, attributeFilter: ['style'] });
            })(el);
        }
    } catch (e) {
    }
}

function hideCurrentSiteDeliveryTariff() {
    if (!isCurrentSiteHost()) {
        return;
    }
    try {
        var els = document.querySelectorAll('.tariff-group-list__item');
        for (var i = 0; i < els.length; i++) {
            var item = els[i];
            if (item.getAttribute('data-ark-delivery-hidden') === '1') {
                continue;
            }
            var img = item.querySelector('img[src*="ic_delivery"]');
            var title = item.querySelector('.list-item__title');
            var titleText = title ? (title.textContent || '').trim() : '';
            if (img || titleText === 'Delivery' || titleText === 'Доставка' || titleText === '配送') {
                item.setAttribute('data-ark-delivery-hidden', '1');
                item.style.setProperty('display', 'none', 'important');
            }
        }
    } catch (e) {
    }
}

function hideCurrentSiteCountries() {
    if (!isCurrentSiteHost()) {
        return;
    }
    try {
        const style = document.createElement('style');
        style.textContent =
            'mat-option[data-cy="location-list-autocomplete-country-option"]:not(:has(.fi-id, .fi-my, .fi-ph, .fi-th, .fi-vn, .fi-br, .fi-ge)) { display: none !important; }';
        document.head.appendChild(style);
    } catch (e) {
    }
}

function applyCurrentSiteCompatibilityFixes() {
    if (!isCurrentSiteHost()) {
        return;
    }
    fixCurrentSitePromoDialogScroll();
    fixCurrentSiteBottomSheetScroll();
    fixCurrentSiteFormMenuTransform();
    hideCurrentSiteDeliveryTariff();
    hideCurrentSiteCountries();
    installCurrentSiteMapInteractionGuard();
}

function preparePage() {
    var afishaActive = applyAfishaStaticNoiseCleanup();
    if (isAfishaCleanupProfile() && !afishaActive) {
        return 'excluded-afisha-document';
    }
    hideConfiguredNoise();
    hideByTextKeywords();
    normalizeUrls();
    applyCurrentSiteCompatibilityFixes();
    installScrollPerfProfiler();
    if (window.__arkPurifyEnableVerticalScrollTrapFix) {
        restorePageLocks();
        ensureTouchScrollStyle();
        ensureScrollBridge();
        ensureVerticalScrollTrapFix();
    }
    ensurePurifyObserver();
    [300, 900, 1800, 3500].forEach(function (delay) {
        setTimeout(function () {
            schedulePurify(0);
        }, delay);
    });
    return 'prepared';
}
