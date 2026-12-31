(function(global) {
  'use strict';

  const memoryState = Object.create(null);
  global.showLoad = global.showLoad || function() {};
  global.hideLoad = global.hideLoad || function() {};
  global.http = global.http || function(callbackName) {
    if (callbackName && typeof global[callbackName] === 'function') {
      global[callbackName]({
        responseCode: 503,
        result: 'Native HTTP bridge is disabled by the Translation SDK contract',
        header: {}
      });
    }
  };
  global.saveToLocal = function(key, param) {
    if (!key) return;
    if (typeof param === 'undefined') {
      delete memoryState[key];
      return;
    }
    memoryState[key] = { param: param };
  };
  global.getLocal = function(key) {
    return key && memoryState[key] ? memoryState[key] : null;
  };

  function pushUnique(list, value) {
    if (list.indexOf(value) === -1) list.push(value);
  }

  const translateLoader = {
    isLoading: false,
    promise: null,
    init(fromLang, toLang, customLoadJS, onLoad) {
      if (this.promise) return this.promise;
      this.isLoading = true;
      this.promise = Promise.resolve().then(() => {
        if (!global.translate || typeof global.translate.execute !== 'function') {
          throw new Error('Vendored translate.js engine is unavailable');
        }
        const translate = global.translate;
        pushUnique(translate.ignore.class, 'no-translate');
        [
          'script', 'style', 'noscript', 'link', 'img', 'video', 'audio',
          'object', 'embed', 'canvas', 'svg', 'math', 'meta', 'source', 'track'
        ].forEach((tag) => pushUnique(translate.ignore.tag, tag));
        translate.request.api.language = '';
        translate.request.api.connectTest = '';
        translate.request.api.init = '';
        translate.request.api.ip = '';
        translate.request.api.translate = '';
        translate.selectLanguageTag.show = false;
        translate.language.setLocal(fromLang || 'russian');
        translate.service.use('client.edge');
        translate.changeLanguage(toLang || 'chinese_simplified');
        if (typeof onLoad === 'function') onLoad();
        this.isLoading = false;
      }).catch((error) => {
        this.isLoading = false;
        this.promise = null;
        throw error;
      });
      return this.promise;
    }
  };

  function appendTerms(fromLang, toLang, termMap) {
    const entries = Object.entries(termMap || {}).map(([from, value]) => {
      const to = typeof value === 'string' ? value : value && value.to;
      return typeof to === 'string' && to.length > 0 ? `${from}=${to}` : '';
    }).filter(Boolean).join('\n');
    if (entries && global.translate && global.translate.nomenclature) {
      global.translate.nomenclature.append(fromLang, toLang, entries);
    }
    return Promise.resolve();
  }

  function customVocabulary(vocabulary, root, analyze) {
    const map = vocabulary || {};
    const entries = Object.entries(map).filter(([from, to]) =>
      from && typeof to === 'string');
    if (entries.length === 0) return;
    const scope = root || document.body;
    if (!scope) return;
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node || typeof node.nodeValue !== 'string') continue;
      let next = node.nodeValue;
      entries.forEach(([from, to]) => {
        if (next.indexOf(from) !== -1) next = next.split(from).join(to);
      });
      if (next !== node.nodeValue) node.nodeValue = next;
    }
  }

  function watchAndIgnore(selectors) {
    const list = Array.isArray(selectors) ? selectors.filter(Boolean) : [];
    if (list.length === 0 || !document.documentElement) return;
    const mark = function(root) {
      list.forEach((selector) => {
        try {
          const nodes = [];
          if (root && root.matches && root.matches(selector)) nodes.push(root);
          if (root && root.querySelectorAll) {
            root.querySelectorAll(selector).forEach((node) => nodes.push(node));
          }
          nodes.forEach((node) => {
            node.classList.add('no-translate');
            node.setAttribute('translate', 'no');
          });
        } catch (_) {}
      });
    };
    mark(document);
    if (!global.__arkTranslationIgnoreObserver) {
      global.__arkTranslationIgnoreObserver = new MutationObserver((records) => {
        records.forEach((record) => record.addedNodes.forEach(mark));
      });
      global.__arkTranslationIgnoreObserver.observe(
        document.body || document.documentElement,
        { childList: true, subtree: true }
      );
    }
  }

  global.translateLoader = translateLoader;
  global.customVocabulary = customVocabulary;
  global.appendTerms = appendTerms;
  global.watchAndIgnore = watchAndIgnore;
  global._postTranslateProcess = function() {};
  global._BypassCSP = function() {
    return Promise.reject(new Error('Remote translation script loading is disabled'));
  };
})(window);
