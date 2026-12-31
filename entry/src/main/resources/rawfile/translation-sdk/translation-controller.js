const translateLoader = window.translateLoader;
const customVocabulary = window.customVocabulary;
const appendTerms = window.appendTerms;
const _postTranslateProcess = window._postTranslateProcess;
const watchAndIgnore = window.watchAndIgnore;
const showLoad = window.showLoad;
const hideLoad = window.hideLoad;
const http = window.http;
const saveToLocal = window.saveToLocal;
const getLocal = window.getLocal;


/*!
 * float-translate-btn.js  v1.1
 * 当 persistence 为 true，如果想从出境服务进入元服务时重置状态, 需要在网页路径需要加入 query 属性 ?isFirst=1
 * jsOnPageEnd.js 会出现加载失败的现象，推荐在 jsOnDocStart.js 或者 jsOnDocEnd.js 中引入
 * 如果你想翻译 iframe 中的文字，那就必须在 jsOnDocStart.js 或者 jsOnDocEnd.js 中引入
 * 手动调用：
 * import FloatTranslateBtn from "FloatTranslateBtn";
 * const btn = new FloatTranslateBtn({
 *  fromLang: String, // 源语言
 *  toLang: String // 目标语言
 *  preVocabularyMap: Object, // 翻译前词表
 *  fixVocabularyMap: Object, // 翻译后词表
 *  persistence: Boolean, // 持久化，同域名切换页面不重置
 *  transIframe: Boolean, // 旧版 iframe 开关，仅用于兼容
 *  iframeTranslation: Object, // 安全 iframe 翻译配置，推荐使用
 *  customLoadJS: String, // 是否自定义加载翻译引擎的 js
 *  customSend: Boolean, // 是否使用自定义 send 方法
 *  lazy: Boolean, // 懒加载，只会翻译视界内元素
 *  translationMode: String, // once | auto | dynamic
 *  formValueTranslation: Object, // 按选择器翻译表单显示值
 *  watchAndIgnoreSelector: Array, // 忽略的元素选择器列表
 *  onLoad: () => {}, // 加载完成回调
 *  onClick: () => {}, // 翻译按钮点击回调
 *  onCompleted: () => {}, // 翻译完成后回调
 *  onLoadTranslateError: () => {}, // 加载翻译引擎出错回调
 *  loadLoader: () => {}, // translateLoader.js加载完后 需要立刻处理的事项
 * });
 * 挂载
 * btn.mount();
 * 销毁：
 * window.addEventListener("beforeunload", () => {
 *  btn.destroy();
 * })
 */


const style = document.createElement("style");
style.innerHTML = `
    .float-translate-btn {
        display: none !important;
    }
    .nav-btn {
        width: 48px;
        height: 48px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        pointer-events: auto;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        background: rgba(255, 255, 255, 0.7);
        backdrop-filter: blur(15px);
        -webkit-backdrop-filter: blur(15px);
        color: #1d1d1f;
        border: 1px solid rgba(255, 255, 255, 0.4);
        box-shadow: 0 8px 32px rgba(0,0,0,0.1);
        user-select: none;
        -webkit-tap-highlight-color: transparent;
    }
    .nav-btn:hover {
        background: rgba(255, 255, 255, 0.9);
        transform: translateY(-2px);
        box-shadow: 0 12px 40px rgba(0,0,0,0.15);
    }
    .nav-btn:active {
        background: rgba(0, 0, 0, 0.05) !important;
        transform: scale(0.9) translateY(0);
        box-shadow: 0 4px 12px rgba(0,0,0,0.1);
    }
    .nav-btn.active {
        color: #007AFF !important;
        background: rgba(255, 255, 255, 0.85);
    }
    .nav-btn span {
        font-size: 24px;
        font-weight: 500;
        line-height: 1;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
`;
document.head.appendChild(style);

class FloatTranslateBtn {
    /**
     * 构造函数
     * @param {Object} [opts={}] 配置项
     * @param {(params: {isTranslate: boolean, isFirstTranslate: boolean}) => void} [opts.onClick] 翻译按钮点击回调
     * @param {(params: {isTranslate: boolean, isFirstTranslate: boolean, hasTranslated: boolean}) => void} [opts.onCompleted=null] 翻译完成后的回调函数。
     * @param {Function} [opts.onLoadTranslateError=null] 翻译脚本加载失败时的回调函数。
     * @param {string} [opts.fromLang="english"] 源语言类型，如 "english"。
     * @param {string} [opts.toLang="chinese_simplified"] 目标语言类型，如 "chinese_simplified"。
     * @param {Object<string, string | { to: string, selector: string, breakWord: boolean}>} [opts.preVocabularyMap={}] 翻译前词表
     * @param {{}} [opts.fixVocabularyMap={}] 翻译后词表
     * @param {boolean} [opts.persistence=false] 持久化，同域名切换页面不重置
     * @param {boolean} [opts.lazy=false] 是否懒加载。
     * @param {"once"|"auto"|"dynamic"} [opts.translationMode="once"] 翻译模式。
     * @param {{mode?: "off"|"auto"|"selectors", selectors?: string[], excludeSelectors?: string[], includeEditable?: boolean|"auto", translateNumeric?: boolean, pollInterval?: number}} [opts.formValueTranslation] 表单显示值翻译配置。
     * @param {boolean} [opts.transIframe=false] 对 iframe 标签进行翻译，因为默认翻译会出问题，所以改为手动启用
     * @param {{enabled?: boolean, allowOrigins?: string[]}} [opts.iframeTranslation] 安全 iframe 翻译配置。allowOrigins 支持精确源和 https://*.example.com。
     * @param {Function} [opts.customLoadJS=null] 是否自定义加载翻译引擎的 js
     * @param {boolean} [opts.customSend=false] 是否使用自定义翻译请求发送逻辑。
     * @param {Function} [opts.onLoad=null] 加载完成回调
     * @param {string[]} [opts.watchAndIgnoreSelector=[]] 忽略的元素选择器列表
     * @param {Function} [opts.loadLoader=null] translateLoader.js加载完后 需要立刻处理的事项
     * @param {Boolean} [opts.breakWord = true] 词表替换时是否将单词截断，适用于不需要空格的语言，为true时会截断翻译
     * @param {Boolean} [opts.appKey = undefined] 应用翻译的唯一标识，用于同步应用内的翻译状态
     * @param {Function} [opts.afterReset = undefined] 翻译重置后的回调
     * @param {Function} [opts.beforeExecute = undefined] 翻译开始前的回调
     */
    constructor(opts = {}) {
        // 单例：如果页面已存在，直接返回
        if (document.querySelector(".float-translate-btn")) {
            return document.querySelector(".float-translate-btn").__btnInstance;
        }

        const iframeOptions = opts.iframeTranslation &&
            typeof opts.iframeTranslation === "object"
            ? opts.iframeTranslation
            : null;
        this.transIframe = iframeOptions
            ? iframeOptions.enabled === true
            : opts.transIframe === true;
        this.iframeAllowedOrigins = iframeOptions &&
            Array.isArray(iframeOptions.allowOrigins)
            ? iframeOptions.allowOrigins.filter((item) => typeof item === "string" && item.trim())
            : [];
        this.legacyIframeAllowAll = !iframeOptions && opts.transIframe === true;
        if (this.legacyIframeAllowAll) {
            this.iframeAllowedOrigins = ["*"];
            console.warn(
                "[FloatTranslateBtn] transIframe:true uses legacy unrestricted iframe messaging. " +
                "Use iframeTranslation.allowOrigins instead."
            );
        } else if (this.transIframe && this.iframeAllowedOrigins.length === 0) {
            console.warn(
                "[FloatTranslateBtn] iframe translation is enabled but allowOrigins is empty; " +
                "all iframe translation will be skipped."
            );
        }
        if (this.isTop()) {
            const self = this
            window.addEventListener('message', e => {
                if (e.data?.type === 'request' && self.isIframeOriginAllowed(e.origin)) {
                    const sourceWindow = e.source;
                    const sourceOrigin = e.origin;
                    window[e.data.key] = function (res) {
                        if (sourceWindow && typeof sourceWindow.postMessage === "function") {
                            sourceWindow.postMessage(
                                { res, type: 'request', key: e.data.key },
                                sourceOrigin
                            );
                        }
                    }
                }
            }) // 通过鸿蒙的请求在已授权 iframe 间传递
            saveToLocal('isTranslate', undefined)
        } // 该标识用来同步主页面与iframe之间的状态，首次挂载需要清空
        this.onClick = opts.onClick || null;
        this.onCompleted = opts.onCompleted || null;
        this.onLoadTranslateError = opts.onLoadTranslateError || null;
        this.fromLang = opts.fromLang || "english";
        this.toLang = opts.toLang || "chinese_simplified";
        this.preVocabularyMap = opts.preVocabularyMap || {};
        this.fixVocabularyMap = opts.fixVocabularyMap || {};
        this.persistence = opts.persistence || false;
        this.lazy = opts.lazy || false;
        this.translationMode = ["once", "auto", "dynamic"].includes(opts.translationMode)
            ? opts.translationMode
            : "once";
        this.formValueTranslation = Object.assign({
            mode: "off",
            selectors: [],
            excludeSelectors: [],
            includeEditable: "auto",
            translateNumeric: false,
            pollInterval: 350,
        }, opts.formValueTranslation || {});
        this.customLoadJS = opts.customLoadJS || null;
        this.customSend = opts.customSend || false;
        this.onLoad = opts.onLoad || null;
        this.watchAndIgnoreSelector = opts.watchAndIgnoreSelector || [];
        this.loadLoader = opts.loadLoader || null;
        this.breakWord = opts.breakWord === undefined ? true : opts.breakWord
        this.appKey = opts.appKey || ''
        this.afterReset = opts.afterReset
        this.beforeExecute = opts.beforeExecute
        this.isTranslate = false;
        this.isFirstTranslate = true;
        this.hasTranslated = false;
        this.expanded = false;
        this.autoHideTimer = null
        this.dynamicTranslateObserver = null;
        this.dynamicTranslateTimer = null;
        this.dynamicTranslateRoots = new Set();
        this.dynamicTranslationBusy = false;
        this.dynamicTranslationBusyTimer = null;
        this.priorityTranslationPending = false;
        this.backgroundTranslationStarted = false;
        this.fullTranslationInProgress = false;
        this.backgroundTranslateTimer = null;
        this.restoreTranslateTimer = null;
        this.restoreTranslationTimers = [];
        this.formValueEventsBound = false;
        this.formValueRefreshTimers = new WeakMap();
        this.formValueWatchTimer = null;
        this.formValuePauseUntil = 0;

        const _isFirstTranslate = JSON.parse(
            localStorage.getItem("_isFirstTranslate") || true
        );
        if (_isFirstTranslate === true || _isFirstTranslate === false) {
            this.isFirstTranslate = _isFirstTranslate;
        }

        this.showLoad = showLoad;
        this.hideLoad = hideLoad;
        this.loadTimer = null;

        this.el = document.createElement("div");
        this.el.className = "float-translate-btn";
        
        this.homeBtn = document.createElement("div");
        this.homeBtn.className = "nav-btn";
        // UI is handled natively, hidden in JS
        
        this.transBtn = document.createElement("div");
        this.transBtn.className = "nav-btn";
        this.transBtn.innerHTML = `<span>文</span>`;
        
        this.el.appendChild(this.homeBtn);
        this.el.appendChild(this.transBtn);
        this.el.__btnInstance = this;

        const url = new URL(location.href);

        // 1. 只有第一次带 ?isFirst=1
        if (url.searchParams.get("isFirst") === "1") {
            // 你的初始化逻辑
            localStorage.removeItem("_clickTranslate");

            // 2. 去掉参数后重定向
            url.searchParams.delete("isFirst"); // 只删 isFirst
            history.replaceState(null, "", url); // 无刷新替换地址栏
        }
        // 判断在不在iframe内
        if (this.isInIframe()) {
            console.log("当前在 iframe 内");
            this.el.style.display = "none";
            this.isFirstTranslate = false;
            const sameOriginWithParent = this.isSameOriginWithParent();
            if (!sameOriginWithParent) {
                this.persistence = false;
                // 跨域 iframe 使用独立 localStorage，状态由主页面统一下发。
                localStorage.setItem(
                    "_isFirstTranslate",
                    JSON.stringify(this.isFirstTranslate)
                );
                localStorage.removeItem("_clickTranslate");
            }

            if (this.transIframe && this.isCurrentIframeOriginAllowed()) {
                window.addEventListener("message", (event) => {
                    if (event.data?.type === "iframeTranslate" &&
                        this.isIframeOriginAllowed(event.origin)) {
                        console.log("收到来自父容器的消息：", event);
                        this.isTranslate = !event.data?.isTranslate;
                        this.beforeTranslate();
                    }
                })
                window.addEventListener("message", e => {
                    const d = e.data
                    if (d && d.type === "request" && this.isIframeOriginAllowed(e.origin)) {
                        const fn = window[d.key]
                        if (typeof fn === "function") {
                            fn(d.res)
                        }
                    }
                }) // 子frame收到消息
            } else if (this.transIframe) {
                console.info(
                    "[FloatTranslateBtn] iframe skipped because its origin is not allowed:",
                    window.location.origin
                );
            }
        }
        this._bindEvents();
        this._bindPageRestoreEvents();
        this.bindFormValueEvents();
    }

    _bindEvents() {
        const self = this;

        this.homeBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            window.location.href = "/";
        });

        this.transBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            self.beforeTranslate();
        });

        if ((this.appKey && (getLocal(this.appKey)?.param?.isTranslate === false))) {
            localStorage.removeItem("_clickTranslate");
        }
        let _clickTranslate = JSON.parse(
            localStorage.getItem("_clickTranslate") || (this.appKey && getLocal(this.appKey)?.param?.isTranslate) ||
                false
        );

        const currentDocumentAllowed = self.isTop() || self.isCurrentIframeOriginAllowed();
        if (_clickTranslate && currentDocumentAllowed) {
            self.isFirstTranslate = false;
            localStorage.setItem(
                "_isFirstTranslate",
                JSON.stringify(self.isFirstTranslate)
            );
            self.beforeTranslate();
        } else if (!self.isTop() && currentDocumentAllowed &&
            getLocal('isTranslate')?.param && this.transIframe) {
            self.isFirstTranslate = false;
            localStorage.setItem(
                "_isFirstTranslate",
                JSON.stringify(self.isFirstTranslate)
            );
            console.log(window.location.href, '-----> toTranslate')
            self.beforeTranslate();
        }
    }

    /* 插入 DOM */
    mount(parent) {
        const doMount = (p) => {
            p.appendChild(this.el);
        };

        const target = parent || document.body;
        if (target) {
            doMount(target);
        } else {
            const interval = setInterval(() => {
                if (document.body) {
                    clearInterval(interval);
                    doMount(document.body);
                }
            }, 50);
        }
        return this;
    }

    /* 移除 */
    destroy() {
        this.stopDynamicTranslationObserver();
        clearTimeout(this.dynamicTranslateTimer);
        clearTimeout(this.dynamicTranslationBusyTimer);
        clearTimeout(this.backgroundTranslateTimer);
        clearTimeout(this.restoreTranslateTimer);
        this.clearRestoreTranslationPasses();
        this.stopFormValueWatcher();
        if (this.el && this.el.parentNode) {
            this.el.parentNode.removeChild(this.el);
        }
    }

    /**
     * A back/forward navigation can restore a cached document without creating
     * a new translator instance. Re-scan it when it becomes visible.
     */
    _bindPageRestoreEvents() {
        const self = this;
        const restore = (event) => {
            if (!self.isTranslate) {
                return;
            }
            clearTimeout(self.restoreTranslateTimer);
            self.restoreTranslateTimer = setTimeout(() => {
                // A bfcache/visibility restore keeps the translated DOM. A full
                // body scan here only makes the page flash and translate twice.
                if (self.isCurrentDocumentTranslated()) {
                    self.resumeTranslationWatchers();
                    self.scheduleRestoreTranslationPasses();
                    console.info("[FloatTranslateBtn] restored translated document without full rescan", {
                        persisted: Boolean(event && event.persisted),
                    });
                    return;
                }
                self.ensureTranslationActive();
                self.scheduleRestoreTranslationPasses();
            }, 80);
        };
        window.addEventListener("pageshow", restore);
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") {
                restore(null);
            }
        });
    }

    isCurrentDocumentTranslated() {
        return Boolean(document.documentElement &&
            document.documentElement.getAttribute("data-atomic-translated-language") === this.toLang);
    }

    markCurrentDocumentTranslated() {
        if (document.documentElement) {
            document.documentElement.setAttribute("data-atomic-translated-language", this.toLang);
        }
    }

    clearCurrentDocumentTranslated() {
        if (document.documentElement) {
            document.documentElement.removeAttribute("data-atomic-translated-language");
        }
    }

    resumeTranslationWatchers() {
        this.prepareFormValueTranslation(document.body);
        this.captureTranslatedFormValues();
        this.startFormValueWatcher();
        if (this.translationMode === "auto" || this.translationMode === "dynamic") {
            this.startDynamicTranslationObserver();
        }
    }

    clearRestoreTranslationPasses() {
        this.restoreTranslationTimers.forEach((timer) => clearTimeout(timer));
        this.restoreTranslationTimers = [];
    }

    /**
     * SPA frameworks sometimes repaint existing text nodes after a page is
     * restored. In auto mode those characterData-only changes are deliberately
     * not observed continuously, so run a few small visible-area passes during
     * the short restore window instead of rescanning the whole document.
     */
    scheduleRestoreTranslationPasses() {
        this.clearRestoreTranslationPasses();
        [160, 650, 1600].forEach((delay) => {
            const timer = setTimeout(() => {
                this.refreshVisibleTranslationAfterRestore();
            }, delay);
            this.restoreTranslationTimers.push(timer);
        });
    }

    refreshVisibleTranslationAfterRestore() {
        if (!this.isTranslate || this.dynamicTranslationBusy ||
            !window.translate || typeof translate.execute !== "function") {
            return;
        }
        const targets = this.getPriorityTranslationTargets();
        if (targets.length === 0) {
            return;
        }
        try {
            targets.forEach((target) => this.prepareFormValueTranslation(target));
            this.markTranslationBusy(450);
            translate.execute(targets);
            console.info("[FloatTranslateBtn] restore visible translation pass", targets.length);
        } catch (error) {
            this.dynamicTranslationBusy = false;
            console.warn("[FloatTranslateBtn] restore visible translation failed", error);
        }
    }

    /**
     * Restore Chinese translation without using beforeTranslate as a toggle
     * when native translation state survives a cross-origin navigation.
     */
    ensureTranslationActive() {
        if (!this.isTranslate) {
            this.beforeTranslate();
        } else if (this.translationMode !== "once" && window.translate &&
            typeof translate.execute === "function") {
            this.prepareFormValueTranslation(document.body);
            this.queueDynamicTranslation(document.body);
        }
    }

    getFormValueTargets(root = document) {
        if (!this.isFormValueTranslationEnabled()) {
            return [];
        }
        const customSelectors = Array.isArray(this.formValueTranslation.selectors)
            ? this.formValueTranslation.selectors.filter(Boolean)
            : [];
        const selectors = [];
        if (this.formValueTranslation.mode === "auto") {
            selectors.push(
                'input:not([type])',
                'input[type="text"]',
                'input[type="search"]',
                'input[readonly]',
                'input[role="combobox"]'
            );
        }
        selectors.push(...customSelectors);
        if (selectors.length === 0) {
            return [];
        }
        const selector = selectors.join(",");
        const scope = root && root.nodeType === Node.TEXT_NODE ? root.parentElement : root;
        if (!scope) {
            return [];
        }
        const targets = [];
        try {
            if (scope.matches && scope.matches(selector)) {
                targets.push(scope);
            }
            if (scope.querySelectorAll) {
                scope.querySelectorAll(selector).forEach((element) => targets.push(element));
            }
        } catch (error) {
            console.warn("[FloatTranslateBtn] invalid form value selector", error);
        }
        const excludeSelectors = Array.isArray(this.formValueTranslation.excludeSelectors)
            ? this.formValueTranslation.excludeSelectors.filter(Boolean)
            : [];
        const defaultExcludeSelector = [
            'input[type="password"]',
            'input[type="email"]',
            'input[type="tel"]',
            'input[type="url"]',
            'input[type="number"]',
            'input[autocomplete*="password" i]',
            'input[autocomplete="username" i]',
            'input[autocomplete="one-time-code" i]',
            'input[name*="password" i]',
            'input[name*="email" i]',
            'input[name*="phone" i]',
            'input[name*="login" i]',
            'input[name*="username" i]',
            'input[name*="otp" i]',
            'input[data-no-translate]'
        ].join(",");
        return targets.filter((element, index) => {
            if (targets.indexOf(element) !== index || !element.matches) {
                return false;
            }
            try {
                if (element.matches(defaultExcludeSelector) ||
                    (excludeSelectors.length > 0 && element.matches(excludeSelectors.join(",")))) {
                    return false;
                }
            } catch (error) {
                console.warn("[FloatTranslateBtn] invalid form value exclude selector", error);
            }
            return true;
        });
    }

    isFormValueTranslationEnabled() {
        return this.formValueTranslation.mode === "auto" ||
            (this.formValueTranslation.mode === "selectors" &&
                Array.isArray(this.formValueTranslation.selectors) &&
                this.formValueTranslation.selectors.length > 0);
    }

    hasSourceLanguageText(value) {
        const language = String(this.fromLang || "").toLowerCase();
        const patterns = {
            russian: /[\u0400-\u04FF]/,
            ukrainian: /[\u0400-\u04FF]/,
            belarusian: /[\u0400-\u04FF]/,
            english: /[A-Za-z]/,
            chinese_simplified: /[\u3400-\u9FFF]/,
            chinese_traditional: /[\u3400-\u9FFF]/,
            japanese: /[\u3040-\u30FF\u3400-\u9FFF]/,
            korean: /[\uAC00-\uD7AF]/,
            arabic: /[\u0600-\u06FF]/,
        };
        const pattern = patterns[language];
        return pattern ? pattern.test(value) : value.toLowerCase() !== value.toUpperCase();
    }

    matchesCustomFormValueSelector(element) {
        const selectors = Array.isArray(this.formValueTranslation.selectors)
            ? this.formValueTranslation.selectors.filter(Boolean)
            : [];
        if (selectors.length === 0 || !element || !element.matches) {
            return false;
        }
        try {
            return element.matches(selectors.join(","));
        } catch (error) {
            console.warn("[FloatTranslateBtn] invalid custom form value selector", error);
            return false;
        }
    }

    isStructuredEditableValue(element, value) {
        if (element.readOnly || this.matchesCustomFormValueSelector(element)) {
            return true;
        }
        if (this.formValueTranslation.includeEditable === true) {
            return true;
        }
        if (this.formValueTranslation.includeEditable === false) {
            return false;
        }
        return element.getAttribute("role") === "combobox" ||
            element.hasAttribute("list") ||
            element.hasAttribute("aria-autocomplete") ||
            element.hasAttribute("aria-haspopup") ||
            !!element.closest('[role="combobox"]') ||
            /[,，;；|]/.test(value);
    }

    prepareFormValueTranslation(root = document) {
        const blockedTypes = ["password", "hidden", "radio", "checkbox", "file", "range", "color"];
        this.getFormValueTargets(root).forEach((element) => {
            if (!element || element.tagName !== "INPUT" || element.disabled) {
                return;
            }
            const type = String(element.type || "text").toLowerCase();
            if (blockedTypes.includes(type) ||
                document.activeElement === element) {
                return;
            }
            const value = String(element.value || "").trim();
            if (!value ||
                !this.hasSourceLanguageText(value) ||
                !this.isStructuredEditableValue(element, value) ||
                (!this.formValueTranslation.translateNumeric && /^[\d\s.,:+\-()/]+$/.test(value))) {
                return;
            }
            const source = element.getAttribute("data-atomic-translate-source-value");
            const result = element.getAttribute("data-atomic-translate-result-value");
            if (source === null || (value !== source && value !== result)) {
                element.setAttribute("data-atomic-translate-source-value", element.value);
                element.removeAttribute("data-atomic-translate-result-value");
            }
            element.setAttribute("data-atomic-translate-value", "true");
        });
    }

    captureTranslatedFormValues(root = document) {
        const scope = root && root.querySelectorAll ? root : document;
        scope.querySelectorAll("input[data-atomic-translate-value]").forEach((element) => {
            element.setAttribute("data-atomic-translate-result-value", element.value);
        });
    }

    restoreFormValue(element, removeResult = false) {
        if (!element || !element.matches ||
            !element.matches("input[data-atomic-translate-value]")) {
            return;
        }
        const source = element.getAttribute("data-atomic-translate-source-value");
        if (source !== null) {
            element.value = source;
        }
        if (removeResult) {
            element.removeAttribute("data-atomic-translate-result-value");
        }
    }

    scheduleFormValueTranslation(element) {
        if (!this.isTranslate || !element || !element.isConnected ||
            this.dynamicTranslationBusy || !window.translate ||
            typeof translate.execute !== "function") {
            return;
        }
        const oldTimer = this.formValueRefreshTimers.get(element);
        clearTimeout(oldTimer);
        const timer = setTimeout(() => {
            if (document.activeElement === element || this.dynamicTranslationBusy ||
                Date.now() < this.formValuePauseUntil) {
                return;
            }
            this.prepareFormValueTranslation(element);
            if (element.hasAttribute("data-atomic-translate-value")) {
                this.markTranslationBusy();
                translate.execute([element]);
            }
        }, 120);
        this.formValueRefreshTimers.set(element, timer);
    }

    /**
     * Framework-controlled inputs often update the value property directly.
     * That does not produce a DOM mutation, so MutationObserver cannot see it.
     * Poll only the configured whitelist instead of rescanning the whole page.
     */
    startFormValueWatcher() {
        if (this.formValueWatchTimer ||
            !this.isFormValueTranslationEnabled()) {
            return;
        }
        this.formValueWatchTimer = setInterval(() => {
            if (!this.isTranslate || this.dynamicTranslationBusy ||
                document.visibilityState === "hidden" ||
                Date.now() < this.formValuePauseUntil) {
                return;
            }
            this.prepareFormValueTranslation(document);
            this.getFormValueTargets(document).forEach((element) => {
                if (!element.matches("input[data-atomic-translate-value]") ||
                    document.activeElement === element) {
                    return;
                }
                const value = String(element.value || "");
                const source = element.getAttribute("data-atomic-translate-source-value");
                const result = element.getAttribute("data-atomic-translate-result-value");
                if (source === null) {
                    return;
                }
                if (value !== source && value !== result) {
                    element.setAttribute("data-atomic-translate-source-value", value);
                    element.removeAttribute("data-atomic-translate-result-value");
                    this.scheduleFormValueTranslation(element);
                } else if (value === source && (result === null || result !== source)) {
                    this.scheduleFormValueTranslation(element);
                }
            });
        }, Math.max(200, Number(this.formValueTranslation.pollInterval) || 350));
    }

    stopFormValueWatcher() {
        clearInterval(this.formValueWatchTimer);
        this.formValueWatchTimer = null;
    }

    bindFormValueEvents() {
        if (this.formValueEventsBound ||
            !this.isFormValueTranslationEnabled()) {
            return;
        }
        this.formValueEventsBound = true;
        const restoreForInteraction = (event) => {
            const element = event.target;
            if (element && element.matches &&
                element.matches("input[data-atomic-translate-value]")) {
                this.restoreFormValue(element);
            }
        };
        document.addEventListener("pointerdown", restoreForInteraction, true);
        document.addEventListener("focusin", restoreForInteraction, true);
        document.addEventListener("input", (event) => {
            const element = event.target;
            if (element && element.matches &&
                element.matches("input[data-atomic-translate-value]")) {
                element.setAttribute("data-atomic-translate-source-value", element.value);
                element.removeAttribute("data-atomic-translate-result-value");
            }
        }, true);
        document.addEventListener("focusout", (event) => {
            this.scheduleFormValueTranslation(event.target);
        }, true);
        document.addEventListener("change", (event) => {
            const element = event.target;
            if (element && element.matches &&
                element.matches("input[data-atomic-translate-value]")) {
                element.setAttribute("data-atomic-translate-source-value", element.value);
                element.removeAttribute("data-atomic-translate-result-value");
                this.scheduleFormValueTranslation(element);
            }
        }, true);
        document.addEventListener("submit", () => {
            this.formValuePauseUntil = Date.now() + 2000;
            document.querySelectorAll("input[data-atomic-translate-value]").forEach((element) => {
                this.restoreFormValue(element);
            });
        }, true);
    }

    // 是否为顶级页面
    isTop() {
        return window === window.top
    }

    beforeTranslate() {
        // 主页面已经进行翻译
        if (this.isTop()) {
            saveToLocal('isTranslate', true)
        }
        // 应用内翻译状态同步
        this.appKey && saveToLocal(this.appKey, { isTranslate: true })
        const self = this;

        self.isTranslate = !self.isTranslate;
        self.transBtn.classList.toggle('active', self.isTranslate);

        if (typeof self.onClick === "function") {
            self.onClick({
                isTranslate: self.isTranslate,
                isFirstTranslate: self.isFirstTranslate,
            });
        }

        self.isFirstTranslate = false;
        localStorage.setItem(
            "_isFirstTranslate",
            JSON.stringify(self.isFirstTranslate)
        );
        self.beforeExecute?.()
        // 执行翻译
        self.toTranslate();
        self.clickToPostMessage();
    }

    /* 点击后翻译 */
    toTranslate() {
        try {
            clearTimeout(this.loadTimer);
            if (this.isTranslate) {
                this.isTop() && this.showLoad();
                this.loadTimer = setTimeout(() => {
                    this.hideLoad();
                }, 30000);
                if (this.hasTranslated) {
                    if (this.lazy) {
                        this.observeBody();
                    } else {
                        translate.changeLanguage(this.toLang);
                    }
                } else {
                    this.performTranslation(this.fromLang, this.toLang);
                }

                if (this.persistence) {
                    localStorage.setItem("_clickTranslate", JSON.stringify(true));
                }
            } else {
                this.stopDynamicTranslationObserver();
                this.stopFormValueWatcher();
                document.querySelectorAll("input[data-atomic-translate-value]").forEach((element) => {
                    this.restoreFormValue(element, true);
                });
                translate.reset();
                localStorage.removeItem("_clickTranslate");
            }
        } catch (error) {
            console.log(error);
        }
    }

    reloadSend() {
        translate.request.send = (
            url,
            data,
            func,
            method,
            isAsynchronize,
            headers,
            abnormalFunc,
            showErrorLog
        ) => {
            // console.log(
            //   "translate.request.send ====>",
            //   url,
            //   data,
            //   func,
            //   abnormalFunc
            // );
            method = String(method).toUpperCase();
            //post提交的参数
            let params = "";

            if (data == null || typeof data == "undefined") {
                data = {};
            }

            if (typeof data == "string") {
                params = data; //payload 方式 , edge 的方式
            } else {
                //表单提交方式

                //加入浏览器默认语种  v3.6.1 增加，以便更好的进行自动切换语种
                data.browserDefaultLanguage =
                    translate.util.browserDefaultLanguage();

                //追加附加参数
                for (let apindex in translate.request.appendParams) {
                    if (!translate.request.appendParams.hasOwnProperty(apindex)) {
                        continue;
                    }
                    data[apindex] = translate.request.appendParams[apindex];
                }

                if (typeof translate.enterprise != "undefined") {
                    //加入key
                    if (
                        typeof translate.enterprise.key != "undefined" &&
                            typeof translate.enterprise.key == "string" &&
                            translate.enterprise.key.length > 0
                    ) {
                        data.key = translate.enterprise.key;
                    }
                }

                //组合参数
                for (let index in data) {
                    if (!data.hasOwnProperty(index)) {
                        continue;
                    }
                    if (params.length > 0) {
                        params = params + "&";
                    }
                    params = params + index + "=" + data[index];
                }
            }

            if (url.indexOf("https://") == 0 || url.indexOf("http://") == 0) {
                //采用的url绝对路径
            } else {
                //相对路径，拼接上host
                url = translate.request.getUrl(url);
            }

            const key = `translate_${Math.floor(Math.random() * 99999 + 1)}`;

            window[key] = function(func, abnormalFunc, res){
                if (res.responseCode == 200) {
                    // console.log(
                    //   "translate.request.send success =====>",
                    //   url,
                    //   res,
                    //   func
                    // );
                    //请求正常，响应码 200
                    let json = null;
                    if (typeof res.result == "undefined" || res.result == null) {
                        //相应内容为空
                    } else {
                        //响应内容有值
                        if (
                            res.result.indexOf("{") > -1 &&
                                res.result.indexOf("}") > -1
                        ) {
                            //应该是json格式
                            try {
                                json = JSON.parse(res.result);
                            } catch (e) {
                                console.log(e);
                            }
                        }
                    }

                    // console.log("res.result ====>", json, res.result);
                    if (json == null) {
                        func(res.result);
                    } else {
                        func(json);
                    }
                } else {
                    console.error(
                        "[translate.request.send] FAILED URL: " + url + 
                        "\nResponse: " + JSON.stringify(res) + 
                        "\nabnormalFunc: " + (abnormalFunc ? "exists" : "null")
                    );
                    if (abnormalFunc != null) {
                        // Keep the XMLHttpRequest-like shape expected by
                        // translate.js failure handlers. Passing a string here
                        // makes handlers such as speed detection crash on
                        // error.requestURL.replace(...).
                        abnormalFunc({
                            requestURL: url,
                            status: Number(res.responseCode) || 0,
                            responseText: res.result || "",
                            response: res.result || "Network error or non-200 response from bridge",
                        });
                    }
                }
            }.bind(this, func, abnormalFunc);

            function isTop() {
                return window.top === window.self
            }

            if (!isTop()) {
                const parentOrigin = this.getParentOrigin();
                if (this.isIframeOriginAllowed(parentOrigin)) {
                    console.log('发送消息', { key, type: 'request', parentOrigin })
                    window.top.postMessage({ key, type: 'request' }, parentOrigin)
                }
            }

            if (!["GET", "POST"].includes(method)) {
                method = "GET";
            }

            let expectDataType = "1";
            if (url.includes("edge.microsoft.com/translate/auth")) {
                expectDataType = "0"; // 这个接口返回的是纯文本
            }

            return http(key, {
                url,
                method,
                header: headers,
                param: method === "GET" ? params : data,
                expectDataType,
            });
        };
    }

    /**
     * translate.js ships with its own characterData MutationObserver. The
     * public integration already has a debounced observer, so running both
     * makes every translated text mutation enqueue another translation task.
     */
    disableBuiltInMutationListener() {
        if (!window.translate || !translate.listener) {
            return;
        }
        if (translate.listener.observer &&
            typeof translate.listener.observer.disconnect === "function") {
            translate.listener.observer.disconnect();
        }
        if (translate.temp_linstenerStartInterval) {
            clearInterval(translate.temp_linstenerStartInterval);
            translate.temp_linstenerStartInterval = null;
        }
        translate.listener.use = false;
        translate.listener.isStart = false;
        console.info("[FloatTranslateBtn] built-in mutation listener disabled");
    }

    /**
     * 执行整套翻译逻辑（首次调用）
     * - 初始化 translate.js
     * - 设置忽略项
     * - 替换术语
     * - 执行翻译
     * - 注册翻译完成监听
     *
     * @param {string} fromLang - 源语言（如 'english'）
     * @param {string} toLang - 目标语言（如 'chinese_simplified'）
     */
    async performTranslation(
        fromLang = "english",
        toLang = "chinese_simplified"
    ) {
        const self = this;
        window.addEventListener('translate-load-success', () => this.reloadSend())
        try {
            // 初始化翻译引擎
            await translateLoader.init(fromLang, toLang, self.customLoadJS, () => {
                self.loadLoader?.()
                // 覆盖网络请求，使用鸿蒙原生 WebviewBridge 进行请求
                // 只保留公共层受控、去抖后的动态内容观察器，避免双重监听。
                self.disableBuiltInMutationListener();
                // 设置需要忽略翻译的 class / tag / id
                translate.ignore.class.push("no-translate");
                translate.ignore.tag.push(
                    "script",
                    "style",
                    "noscript",
                    "link",
                    "img",
                    "video",
                    "audio",
                    "object",
                    "embed",
                    "canvas",
                    "svg",
                    "math",
                    "mate",
                    "source",
                    "track"
                );
            });

            if (typeof this.onLoad === "function") {
                this.onLoad();
            }

            // 禁止使用队列
            translate.waitingExecute.use = true;

            // 设置需要忽略的动态组件（如下拉菜单、弹窗等）
            watchAndIgnore(self.watchAndIgnoreSelector);
            translate.addNodeToQueueTextAnalysis =
                function (uuid, node, textArray, attribute, nomenclatureKey, nomenclatureValue) {
                    var deleteTextArray = new Array(); //记录要从 textArray 中删除的字符串
                    for (var tai = 0; tai < textArray.length; tai++) {
                        var text = textArray[tai];

                        if (text.trim() == nomenclatureValue.trim()) {
                            //这里是自定义术语被替换后，重新扫描时扫出来的，那么直接忽略，不做任何处理。因为自定义术语的结果就是最终结果了
                            continue;
                        }

                        //判断一下原始文本是否有出现在了这个word要翻译的字符串中
                        var wordKeyIndex = text.indexOf(nomenclatureKey);
                        if (!self.breakWord) {
                            wordKeyIndex = !text.split(' ').includes(nomenclatureKey) ? -1 : wordKeyIndex
                        }
                        if (typeof self.preVocabularyMap[nomenclatureKey] === 'object') {
                            const { selector, breakWord = self.breakWord } = self.preVocabularyMap[nomenclatureKey]
                            if (selector && !node?.parentNode?.matches(selector)) {
                                wordKeyIndex = -1
                                continue
                            }
                            if (!breakWord) {
                                wordKeyIndex = !text.split(' ').includes(nomenclatureKey) ? -1 : wordKeyIndex
                            } else {
                                wordKeyIndex = text.indexOf(nomenclatureKey)
                            }
                        }
                        if (wordKeyIndex > -1) {
                            //出现了，那么需要将其立即进行更改，将自定义术语定义的结果渲染到页面中，并且将 word 要翻译的字符串中，自定义术语部分删除，只翻译除了自定义术语剩余的部分
                            //console.log(text+' --> '+nomenclatureKey);


                            /*
                             * 判断一下这个text中，出现匹配自定义术语的部分，是否是已经被替换过了，比如要将 好 替换为  你好 ，这里的好会重复替换。这里是判断这种情况
                             * 其中要判断一下 key 不等于value，因为key等于value，属于是指定这个key不被翻译的情况
                             */
                            if (nomenclatureKey != nomenclatureValue) {
                                var substringStart = wordKeyIndex - nomenclatureValue.length;
                                if (substringStart < 0) {
                                    substringStart = 0;
                                }
                                var substringEnd = wordKeyIndex + nomenclatureValue.length;
                                if (substringEnd > text.length) {
                                    substringEnd = text.length;
                                }
                                var nomenclatureValueJudgement = text.substring(substringStart, substringEnd);
                                //console.log(text+', '+nomenclatureValueJudgement);
                                if (nomenclatureValueJudgement.indexOf(nomenclatureValue) > -1) {
                                    continue;
                                }
                            }
                            if (nomenclatureKey != nomenclatureValue) {
                                translate.replacedTasks || (translate.replacedTasks = [])
                                const nodeValue = node.nodeValue
                                translate.replacedTasks.push(() => {
                                    const hash = translate.util.hash(nodeValue)
                                    if (translate.nodeQueue[uuid].list[self.fromLang]) {
                                        translate.nodeQueue[uuid].list[self.fromLang][hash] = {
                                            cacheHash: hash,
                                            nodes: [{
                                                node,
                                                attribute: undefined,
                                                afterText: '',
                                                beforeText: ''
                                            }],
                                            original: nodeValue,
                                            translateText: nodeValue
                                        }
                                    }
                                    if (node) {
                                        localStorage.setItem('hash_' + self.toLang + '_' + hash, node.nodeValue)
                                    }
                                })
                                translate.element.nodeAnalyse.set(node, nomenclatureKey, nomenclatureValue, attribute);
                            }
                            //从 text 中将自定义术语的部分删掉，自定义术语的不被翻译
                            var wordSplits = text.split(nomenclatureKey);
                            var isPushTextArray = false;
                            for (var index = 0; index < wordSplits.length; index++) {
                                //console.log(index);
                                var subWord = wordSplits[index]; //分割后的子字符串
                                if (subWord.trim().length == 0) {
                                    continue;
                                }

                                textArray.push(subWord);
                                deleteTextArray.push(text);
                            }

                        }

                    }

                    if (deleteTextArray.length > 0) {
                        for (var di = 0; di < deleteTextArray.length; di++) {
                            let index = textArray.indexOf(deleteTextArray[di]);
                            if (index > -1) {
                                textArray.splice(index, 1);
                            }
                        }
                    }
                    return textArray;
                } // 重写词表替换的方法
            // 翻译前自定义术语替换
            appendTerms(fromLang, toLang, self.preVocabularyMap);

            // 注册翻译完成后的回调，仅执行一次
            translate.listener.renderTaskFinish = function () {
                if (typeof self.onCompleted === "function") {
                    self.onCompleted({
                        isTranslate: self.isTranslate,
                        isFirstTranslate: self.isFirstTranslate,
                        hasTranslated: self.hasTranslated,
                    });
                }

                self.hasTranslated = true;
                // Keep the observer locked until MutationObserver has consumed
                // DOM changes made by the translation engine itself. Releasing
                // it synchronously creates a translate -> mutation -> translate
                // loop and can starve later page sections.
                clearTimeout(self.dynamicTranslationBusyTimer);
                self.dynamicTranslationBusyTimer = setTimeout(() => {
                    self.dynamicTranslationBusy = false;
                }, 400);

                if (self.priorityTranslationPending && !self.backgroundTranslationStarted) {
                    self.priorityTranslationPending = false;
                    clearTimeout(self.backgroundTranslateTimer);
                    self.backgroundTranslateTimer = setTimeout(() => {
                        self.continueBackgroundTranslation();
                    }, 80);
                }
                if (self.fullTranslationInProgress) {
                    self.markCurrentDocumentTranslated();
                    self.fullTranslationInProgress = false;
                }

                customVocabulary(self.fixVocabularyMap); // 翻译后术语修正
                _postTranslateProcess(); // 清理、恢复、后处理逻辑
                self.captureTranslatedFormValues();
                self.startFormValueWatcher();
                if (self.translationMode === "auto" || self.translationMode === "dynamic") {
                    self.startDynamicTranslationObserver();
                }

                console.log("翻译已完成");
                self.hideLoad();
                clearTimeout(self.loadTimer);
            };

            // 重写 reset 方法
            translate.reset = () => {
                self.clearCurrentDocumentTranslated();
                self.isTop() && saveToLocal('isTranslate', undefined)
                self.appKey && saveToLocal(self.appKey, { isTranslate: false })
                if (!translate?.replacedNodes) {
                    translate.replacedNodes = []
                } // 置空数组
                if (translate.replacedTasks?.length) {
                    translate.replacedTasks.forEach((task) => {
                        task()
                    }) // 重新绑定元素的缓存，不然可能导致还原失效
                    translate.replacedTasks = [] // 还原后清空任务数组缓存
                }
                translate.state = 0; // 重置状态
                translate.waitingExecute.queue = []; // 重置前先清空翻译队列，避免重置完又被翻译
                const e = translate.language.getCurrent();
                for (const t in translate.nodeQueue) {
                    for (const a in translate.nodeQueue[t].list) {
                        for (const n in translate.nodeQueue[t].list[a]) {
                            const r = translate.nodeQueue[t].list[a][n];
                            for (const s in r.nodes) {
                                let l = translate.storage.get("hash_" + e + "_" + n);
                                if (void 0 !== l && null != l && 0 != l.length) {
                                    if (self.fixVocabularyMap[l]) {
                                        l = String(self.fixVocabularyMap[l]);
                                    }
                                    translate.element.nodeAnalyse.analyse(
                                        r.nodes[s].node,
                                        l,
                                        r.original,
                                        r.nodes[s].node.attribute
                                    );
                                }
                            }
                        }
                    }
                }
                customVocabulary(
                    Object.fromEntries(
                        Object.entries(self.preVocabularyMap).map(([key, value]) => [
                            typeof value === 'object' ? value.to : value,
                            key,
                        ])
                    ), document.body,
                    false
                );
                translate.storage.set("to", ""),
                (translate.to = null),
                translate.selectLanguageTag.render();
                self.afterReset?.()
                console.log("translate.reset=====>");
            };

            const _customSend = JSON.parse(
                localStorage.getItem("_customSend") || false
            );
            if (_customSend || this.customSend) {
                // Rewrite requests only when the CDN/CSP fallback requires it.
                this.reloadSend()
            }

            // 执行翻译
            if (self.lazy) {
                self.observeBody();
            } else {
                self.prepareFormValueTranslation(document.body);
                self.startPriorityTranslation();
            }
        } catch (err) {
            console.error("翻译初始化失败:", err);

            if (typeof self.onLoadTranslateError === "function") {
                self.onLoadTranslateError(err);
            } else {
                self.beforeTranslate();
            }
        }
    }

    // 判断大小
    clamp(min, v, max) {
        return Math.max(min, Math.min(v, max));
    }

    // 判断是不是在 iframe
    isInIframe() {
        try {
            return window.self !== window.top;
        } catch (_error) {
            return true;
        }
    }

    /**
     * Matches an origin against an exact origin or a wildcard subdomain.
     * Supported examples: https://www.example.com, https://*.example.com, *.
     * Paths are intentionally unsupported because postMessage validates origins.
     */
    isIframeOriginAllowed(origin) {
        if (!this.transIframe || !origin) {
            return false;
        }
        return this.iframeAllowedOrigins.some((pattern) => {
            const value = String(pattern || "").trim();
            if (!value) {
                return false;
            }
            if (value === "*") {
                return true;
            }
            try {
                const actual = new URL(origin);
                const wildcard = value.match(/^(https?):\/\/\*\.([^/:]+)(?::(\d+))?$/i);
                if (wildcard) {
                    const protocolMatches = actual.protocol === wildcard[1].toLowerCase() + ":";
                    const baseHost = wildcard[2].toLowerCase();
                    const hostMatches = actual.hostname.toLowerCase().endsWith("." + baseHost);
                    const portMatches = !wildcard[3] || actual.port === wildcard[3];
                    return protocolMatches && hostMatches && portMatches;
                }
                return actual.origin === new URL(value).origin;
            } catch (_error) {
                return false;
            }
        });
    }

    isCurrentIframeOriginAllowed() {
        return !this.isInIframe() || this.isIframeOriginAllowed(window.location.origin);
    }

    getParentOrigin() {
        try {
            if (window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0) {
                return window.location.ancestorOrigins[0];
            }
            if (document.referrer) {
                return new URL(document.referrer).origin;
            }
        } catch (_error) {
            return "";
        }
        return "";
    }

    getIframeTargetOrigin(iframe) {
        try {
            const src = iframe.getAttribute("src");
            if (!src || src === "about:blank" || src.startsWith("javascript:")) {
                return window.location.origin;
            }
            return new URL(src, window.location.href).origin;
        } catch (_error) {
            return "";
        }
    }

    // 判断是不是同源
    isSameOriginWithParent() {
        try {
            if (window.location.origin === "null" || !window.location.origin) {
                return true; // origin 不存在时，视为同源（如 file:// 协议）
            }
            return window.parent.location.origin === window.location.origin;
        } catch (e) {
            // 访问 parent.location 抛异常 → 必然不同源
            return false;
        }
    }

    postMessageToIframes(data = {}) {
        if (this.isInIframe() || !this.transIframe) {
            return;
        }
        const iframes = document.querySelectorAll("iframe");
        iframes.forEach((iframe) => {
            const targetOrigin = this.getIframeTargetOrigin(iframe);
            if (!targetOrigin || !this.isIframeOriginAllowed(targetOrigin)) {
                return;
            }
            if (iframe.contentWindow) {
                iframe.contentWindow.postMessage(data, targetOrigin);
            }
        });
    }

    clickToPostMessage() {
        if (this.isInIframe()) {
            return;
        }
        const self = this;
        console.log("clickToPostMessage ====>");
        self.postMessageToIframes({
            type: "iframeTranslate",
            isTranslate: self.isTranslate,
        });
    }

    // 懒翻译实现
    translateText(element) {
        console.log("translateText ====>", element);
        translate.execute([element]);
    }

    observeBody() {
        const self = this;

        // 函数：处理元素的交叉状态变化
        function handleIntersect(entries, observe) {
            entries.forEach((entry) => {
                console.log("handleIntersect ====>", entry, observe);
                if (entry.isIntersecting) {
                    // 执行想要的操作，例如翻译文本
                    self.translateText(entry.target);
                    observe.unobserve(entry.target);
                }
            });
        }

        // 创建 IntersectionObserver 实例
        const intersectionObserver = new IntersectionObserver(handleIntersect, {
            root: null, // 观察整个视口
            rootMargin: "300px 0px 300px 0px", // 拓展视界边界，上、右、下、左
            threshold: 1, // 触发比例
        });

        const intersectionObserverNoChildNodes = new IntersectionObserver(
            handleIntersect,
            {
                root: null, // 观察整个视口
                rootMargin: "300px 0px 300px 0px", // 拓展视界边界，上、右、下、左
                threshold: 0, // 触发比例
            }
        );

        // 选择所有需要监控的元素
        const elementsToMonitor = document.querySelectorAll(
            "body *:not(style):not(script):not(video):not(img):not(noscript):not(audio):not(iframe)"
        );

        // 为所有找到的元素添加观察者
        elementsToMonitor.forEach((element) => {
            if (element.childNodes <= 0) {
                intersectionObserverNoChildNodes.observe(element);
            } else {
                intersectionObserver.observe(element);
            }
        });

        // 监听 DOM 变动，为新添加的元素添加观察者
        const mutationObserver = new MutationObserver((mutations) => {
            console.log("mutationObserver", mutations);
            mutations.forEach((mutation) => {
                if (mutation.type === "childList" && mutation.addedNodes) {
                    mutation.addedNodes.forEach((node) => {
                        if (node.nodeType === Node.ELEMENT_NODE) {
                            intersectionObserver.observe(node);
                        }
                    });
                }
            });
        });

        // 观察整个 body 元素的变化
        mutationObserver.observe(document.body, {
            childList: true, // 观察直接子节点的添加
            subtree: true, // 观察子树中的所有变动
        });

        window.addEventListener("unload", () => {
            intersectionObserver.disconnect();
            mutationObserver.disconnect();
        });
    }

    markTranslationBusy(timeout = 10000) {
        this.dynamicTranslationBusy = true;
        clearTimeout(this.dynamicTranslationBusyTimer);
        this.dynamicTranslationBusyTimer = setTimeout(() => {
            this.dynamicTranslationBusy = false;
        }, timeout);
    }

    /**
     * Collect visible leaf nodes and interactive controls so the first screen
     * can finish before the rest of a long page.
     */
    getPriorityTranslationTargets() {
        const viewportBottom = window.innerHeight + 240;
        const candidates = document.querySelectorAll(
            "button, label, input, textarea, select, option, [role='button'], [aria-label], [placeholder], body *"
        );
        const targets = [];
        const seen = new Set();

        for (let i = 0; i < candidates.length && targets.length < 120; i++) {
            const element = candidates[i];
            if (!element || seen.has(element) || !element.isConnected) {
                continue;
            }
            const rect = element.getBoundingClientRect();
            const visible = rect.width > 0 && rect.height > 0 &&
                rect.bottom >= -120 && rect.top <= viewportBottom;
            const isInteractive = element.matches(
                "button, label, input, textarea, select, option, [role='button'], [aria-label], [placeholder]"
            );
            const isLeaf = element.childElementCount === 0;
            if (visible && (isInteractive || isLeaf)) {
                seen.add(element);
                targets.push(element);
            }
        }
        return targets;
    }

    startPriorityTranslation() {
        clearTimeout(this.backgroundTranslateTimer);
        this.priorityTranslationPending = false;
        this.backgroundTranslationStarted = false;
        this.fullTranslationInProgress = false;

        const targets = this.getPriorityTranslationTargets();
        this.markTranslationBusy();
        if (targets.length > 0) {
            this.priorityTranslationPending = true;
            translate.execute(targets);
            // Fallback in case the engine does not emit renderTaskFinish.
            this.backgroundTranslateTimer = setTimeout(() => {
                this.priorityTranslationPending = false;
                this.continueBackgroundTranslation();
            }, 2500);
        } else {
            this.backgroundTranslationStarted = true;
            this.fullTranslationInProgress = true;
            translate.execute();
        }
    }

    continueBackgroundTranslation() {
        if (!this.isTranslate || this.backgroundTranslationStarted) {
            return;
        }
        clearTimeout(this.backgroundTranslateTimer);
        this.backgroundTranslationStarted = true;
        this.fullTranslationInProgress = true;
        this.markTranslationBusy();
        try {
            translate.execute();
        } catch (error) {
            this.dynamicTranslationBusy = false;
            console.warn("[FloatTranslateBtn] background translation failed", error);
        }
    }

    /**
     * Queue a small subtree for a follow-up translation pass. Dynamic SPA
     * components often render after the initial translate.execute() scan.
     */
    queueDynamicTranslation(root) {
        if (!this.isTranslate || !root || !window.translate) {
            return;
        }
        let target = root.nodeType === Node.TEXT_NODE ? root.parentElement : root;
        if (!target || !target.isConnected) {
            return;
        }
        if (target === document.documentElement) {
            target = document.body;
        }
        this.dynamicTranslateRoots.add(target);
        clearTimeout(this.dynamicTranslateTimer);
        this.dynamicTranslateTimer = setTimeout(() => {
            this.flushDynamicTranslations();
        }, 120);
    }

    /**
     * Translate queued roots in one batch and also scan open shadow roots.
     * Closed shadow roots, canvas text and image text are not accessible to JS.
     */
    flushDynamicTranslations() {
        if (!this.isTranslate || !window.translate || typeof translate.execute !== "function") {
            this.dynamicTranslateRoots.clear();
            return;
        }

        const roots = Array.from(this.dynamicTranslateRoots);
        this.dynamicTranslateRoots.clear();
        const targets = [];
        const seen = new Set();

        const addTarget = (target) => {
            if (!target || seen.has(target) || !target.isConnected) {
                return;
            }
            seen.add(target);
            targets.push(target);
        };

        roots.forEach((root) => {
            this.prepareFormValueTranslation(root);
            addTarget(root);
            if (root.querySelectorAll) {
                root.querySelectorAll("*").forEach((element) => {
                    if (element.shadowRoot) {
                        Array.from(element.shadowRoot.children).forEach(addTarget);
                    }
                });
            }
        });

        if (targets.length === 0) {
            return;
        }

        try {
            this.dynamicTranslationBusy = true;
            clearTimeout(this.dynamicTranslationBusyTimer);
            this.dynamicTranslationBusyTimer = setTimeout(() => {
                this.dynamicTranslationBusy = false;
            }, 10000);
            translate.execute(targets.slice(0, 100));
        } catch (error) {
            this.dynamicTranslationBusy = false;
            console.warn("[FloatTranslateBtn] supplemental translation failed", error);
        }
    }

    shouldQueueCharacterData(node) {
        if (!node || node.nodeType !== Node.TEXT_NODE) {
            return false;
        }
        const text = String(node.nodeValue || "").trim();
        if (!text) {
            return false;
        }

        // The current atomic services translate into Chinese. Once a text node
        // already contains Han characters it must not be fed back into the
        // engine. This is the main loop guard for mixed translated content.
        if ((this.toLang === "chinese_simplified" || this.toLang === "chinese_traditional") &&
            /[\u3400-\u9fff]/.test(text)) {
            return false;
        }

        const cyrillicLanguages = [
            "russian", "ukrainian", "belarusian", "bulgarian",
            "serbian", "macedonian", "kazakh", "kyrgyz",
        ];
        if (cyrillicLanguages.includes(this.fromLang)) {
            return /[\u0400-\u052f]/.test(text);
        }
        if (this.fromLang === "chinese_simplified" || this.fromLang === "chinese_traditional") {
            return /[\u3400-\u9fff]/.test(text);
        }
        return /[A-Za-z\u00c0-\u024f]/.test(text);
    }

    /**
     * Observe dynamically inserted components and translatable accessibility
     * attributes without continuously rescanning the whole document.
     */
    startDynamicTranslationObserver() {
        if (this.dynamicTranslateObserver || !document.body) {
            return;
        }

        this.dynamicTranslateObserver = new MutationObserver((mutations) => {
            if (!this.isTranslate || this.dynamicTranslationBusy) {
                return;
            }
            mutations.forEach((mutation) => {
                if (mutation.type === "childList") {
                    mutation.addedNodes.forEach((node) => {
                        if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) {
                            this.prepareFormValueTranslation(node);
                            this.queueDynamicTranslation(node);
                        }
                    });
                } else if (mutation.type === "attributes" ||
                    (mutation.type === "characterData" &&
                        (this.translationMode === "dynamic" ||
                            (this.translationMode === "auto" &&
                                this.shouldQueueCharacterData(mutation.target))))) {
                    this.queueDynamicTranslation(mutation.target);
                }
            });
        });

        const observerOptions = {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: this.translationMode === "dynamic"
                ? ["placeholder", "title", "aria-label", "alt", "value"]
                : ["placeholder", "title", "aria-label", "alt"],
        };
        if (this.translationMode === "auto" || this.translationMode === "dynamic") {
            observerOptions.characterData = true;
        }
        this.dynamicTranslateObserver.observe(document.body, observerOptions);
    }

    stopDynamicTranslationObserver() {
        if (this.dynamicTranslateObserver) {
            this.dynamicTranslateObserver.disconnect();
            this.dynamicTranslateObserver = null;
        }
        this.dynamicTranslateRoots.clear();
        clearTimeout(this.dynamicTranslateTimer);
    }

    reloadTranslate() {
        translateLoader.isLoading = false;
        this.toTranslate();
        this.clickToPostMessage();
    }
}

// export default FloatTranslateBtn;
window.FloatTranslateBtn = FloatTranslateBtn;
