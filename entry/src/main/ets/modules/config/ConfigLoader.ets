import { common } from '@kit.AbilityKit'
import { SiteProfile, ToolbarConfig, TranslationConfig, PurifyConfig } from '../../types'
import { ResourceUtils } from '../../utils/ResourceUtils'

export class ConfigLoader {
  private context: common.UIAbilityContext
  private cache: Map<string, SiteProfile> = new Map()

  constructor(context: common.UIAbilityContext) {
    this.context = context
  }

  async loadProfileForUrl(url: string): Promise<SiteProfile> {
    const domain = this.extractDomain(url)
    console.info('[ConfigLoader] loadProfileForUrl domain:', domain)
    if (this.cache.has(domain)) {
      return this.cache.get(domain)!
    }

    let config: SiteProfile = this.getHardcodedDefault()
    console.info('[ConfigLoader] Initial config siteRoot:', config.siteRoot)

    try {
      const defaultJson: SiteProfile = await this.loadJson('profiles/default.json') as SiteProfile
      console.info('[ConfigLoader] default.json loaded, siteRoot:', defaultJson.siteRoot)
      config = this.deepMerge(config, defaultJson)
      console.info('[ConfigLoader] After default merge, siteRoot:', config.siteRoot)
    } catch (e) {
      console.error('[ConfigLoader] Failed to load default.json')
    }

    try {
      const templateConfig: SiteProfile = await this.loadJson('profiles/template_config.json') as SiteProfile
      console.info('[ConfigLoader] template_config.json loaded, siteRoot:', templateConfig.siteRoot)
      if (templateConfig.siteRoot) {
        config = this.deepMerge(config, templateConfig)
        console.info('[ConfigLoader] After template_config merge, siteRoot:', config.siteRoot)
      }
    } catch (e) {
      console.warn('[ConfigLoader] No template_config.json, using default.json only')
    }

    try {
      const domainJson: SiteProfile = await this.loadJson('profiles/domains/' + domain + '.json') as SiteProfile
      console.info('[ConfigLoader] domain.json loaded, siteRoot:', domainJson.siteRoot)
      config = this.deepMerge(config, domainJson)
      console.info('[ConfigLoader] After domain merge, siteRoot:', config.siteRoot)
    } catch (e) {
      console.warn('[ConfigLoader] No domain config for:', domain)
    }

    const subdomain = this.extractSubdomain(url)
    if (subdomain !== null) {
      try {
        const subJson: SiteProfile = await this.loadJson('profiles/subdomains/' + subdomain + '.json') as SiteProfile
        config = this.deepMerge(config, subJson)
      } catch (e) {
        console.warn('[ConfigLoader] No subdomain config for:', subdomain)
      }
    }

    this.cache.set(domain, config)
    console.info('[ConfigLoader] Final config siteRoot:', config.siteRoot)
    return config
  }

  private async loadJson(path: string): Promise<SiteProfile> {
    try {
      console.info('[ConfigLoader] Loading:', path)
      const content: string = await ResourceUtils.readRawFile(this.context, path)
      console.info('[ConfigLoader] Loaded content length:', content.length)
      if (content.length < 10) {
        console.error('[ConfigLoader] Content too short or empty')
        throw new Error('Rawfile content is empty: ' + path)
      }
      const parsed = JSON.parse(content) as SiteProfile
      console.info('[ConfigLoader] Parsed siteRoot:', parsed.siteRoot)
      return parsed
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e)
      console.error('[ConfigLoader] loadJson error for', path, 'err:', errMsg)
      throw new Error(errMsg)
    }
  }

  private extractDomain(url: string): string {
    try {
      const match = url.match(/https?:\/\/([^\/]+)/)
      if (match && match[1]) {
        return match[1]
      }
    } catch {
    }
    return 'localhost'
  }

  private extractSubdomain(url: string): string | null {
    try {
      const match = url.match(/https?:\/\/([^\/]+)/)
      if (match && match[1]) {
        const hostname = match[1]
        const parts = hostname.split('.')
        if (parts.length > 2) {
          return hostname
        }
      }
    } catch {
    }
    return null
  }

  private deepMerge(target: SiteProfile, source: SiteProfile): SiteProfile {
    const srcToolbar = source.toolbar || target.toolbar
    const srcTranslation = source.translation || target.translation
    const srcPurify = source.purify || target.purify
    const result: SiteProfile = {
      siteName: source.siteName || target.siteName,
      siteRoot: source.siteRoot || target.siteRoot,
      userAgent: source.userAgent || target.userAgent,
      requestHeaders: source.requestHeaders && source.requestHeaders.length > 0 ?
        source.requestHeaders : target.requestHeaders,
      homeLink: source.homeLink || target.homeLink,
      enableTranslation: source.enableTranslation !== undefined ? source.enableTranslation : target.enableTranslation,
      enableMenu: source.enableMenu !== undefined ? source.enableMenu : target.enableMenu,
      enablePurify: source.enablePurify !== undefined ? source.enablePurify : target.enablePurify,
      enableGestures: source.enableGestures !== undefined ? source.enableGestures : target.enableGestures,
      enableNativeTouchScroll: source.enableNativeTouchScroll !== undefined ? source.enableNativeTouchScroll : target.enableNativeTouchScroll,
      webCacheMode: source.webCacheMode || target.webCacheMode || 'default',
      browserTabs: {
        enabled: source.browserTabs?.enabled !== undefined
          ? source.browserTabs.enabled
          : (target.browserTabs?.enabled || false),
        maximumTabs: source.browserTabs?.maximumTabs || target.browserTabs?.maximumTabs || 1,
        maximumLiveTabs: source.browserTabs?.maximumLiveTabs ||
          target.browserTabs?.maximumLiveTabs || 1
      },
      toolbar: this.mergeToolbar(target.toolbar, srcToolbar),
      translation: this.mergeTranslation(target.translation, srcTranslation),
      purify: this.mergePurify(target.purify, srcPurify),
      menu: source.menu && source.menu.length > 0 ? source.menu : target.menu
    }
    return result
  }

  private mergeToolbar(target: ToolbarConfig, source: ToolbarConfig): ToolbarConfig {
    return {
      height: source.height || target.height,
      titleLineHeight: source.titleLineHeight || target.titleLineHeight,
      iconSize: source.iconSize || target.iconSize,
      slotSize: source.slotSize || target.slotSize,
      groupSpacing: source.groupSpacing || target.groupSpacing,
      showRefresh: source.showRefresh !== undefined && source.showRefresh !== null ? source.showRefresh : target.showRefresh,
      showHome: source.showHome !== undefined && source.showHome !== null ? source.showHome : target.showHome,
      showTranslation: source.showTranslation !== undefined && source.showTranslation !== null ? source.showTranslation : target.showTranslation,
      title: source.title || target.title
    }
  }

  private mergeTranslation(target: TranslationConfig, source: TranslationConfig): TranslationConfig {
    const srcIgnoreClasses = source.ignoreClasses || []
    const srcIgnoreTags = source.ignoreTags || []
    const srcIgnoreSelectors = source.ignoreSelectors || []
    const srcIframeAllowOrigins = source.iframeAllowOrigins || []
    const srcFormSelectors = source.formValueTranslation?.selectors || []
    const srcFormExcludeSelectors = source.formValueTranslation?.excludeSelectors || []
    const srcCdnUrls = source.cdnUrls || []
    const srcTranslationProviders = source.translationProviders || []
    return {
      engine: source.engine || target.engine || 'translation-sdk-v1',
      targetLanguage: source.targetLanguage || target.targetLanguage,
      sourceLanguage: source.sourceLanguage || target.sourceLanguage,
      translationMode: source.translationMode || target.translationMode || 'auto',
      preVocabularyMap: source.preVocabularyMap || target.preVocabularyMap || {},
      fixVocabularyMap: source.fixVocabularyMap || target.fixVocabularyMap || {},
      fallbackDictionary: source.fallbackDictionary || target.fallbackDictionary || {},
      ignoreSelectors: srcIgnoreSelectors.length > 0 ? srcIgnoreSelectors : (target.ignoreSelectors || []),
      iframeAllowOrigins: srcIframeAllowOrigins.length > 0 ?
        srcIframeAllowOrigins : (target.iframeAllowOrigins || []),
      formValueTranslation: {
        mode: source.formValueTranslation?.mode || target.formValueTranslation?.mode || 'auto',
        selectors: srcFormSelectors.length > 0 ? srcFormSelectors :
          (target.formValueTranslation?.selectors || []),
        excludeSelectors: srcFormExcludeSelectors.length > 0 ? srcFormExcludeSelectors :
          (target.formValueTranslation?.excludeSelectors || []),
        includeEditable: source.formValueTranslation?.includeEditable !== undefined ?
          source.formValueTranslation.includeEditable :
          (target.formValueTranslation?.includeEditable || 'auto'),
        translateNumeric: source.formValueTranslation?.translateNumeric !== undefined ?
          source.formValueTranslation.translateNumeric :
          (target.formValueTranslation?.translateNumeric || false),
        pollInterval: source.formValueTranslation?.pollInterval ||
          target.formValueTranslation?.pollInterval || 350
      },
      ignoreClasses: srcIgnoreClasses.length > 0 ? srcIgnoreClasses : target.ignoreClasses,
      ignoreTags: srcIgnoreTags.length > 0 ? srcIgnoreTags : target.ignoreTags,
      cdnUrls: srcCdnUrls.length > 0 ? srcCdnUrls : target.cdnUrls,
      enableImageScrollFix: source.enableImageScrollFix !== undefined ? source.enableImageScrollFix : target.enableImageScrollFix,
      conservativeMode: source.conservativeMode !== undefined ? source.conservativeMode : target.conservativeMode,
      autoRetranslate: source.autoRetranslate !== undefined ? source.autoRetranslate : target.autoRetranslate,
      viewportPadding: source.viewportPadding || target.viewportPadding,
      maxTranslationNodes: source.maxTranslationNodes || target.maxTranslationNodes,
      translateConcurrency: source.translateConcurrency || target.translateConcurrency,
      autoTranslateDelayMs: source.autoTranslateDelayMs || target.autoTranslateDelayMs,
      autoTranslateMinIntervalMs: source.autoTranslateMinIntervalMs || target.autoTranslateMinIntervalMs,
      translateFetchTimeoutMs: source.translateFetchTimeoutMs || target.translateFetchTimeoutMs,
      controlledMode: source.controlledMode !== undefined ? source.controlledMode : target.controlledMode,
      titleOnlyMode: source.titleOnlyMode !== undefined ? source.titleOnlyMode : target.titleOnlyMode,
      backgroundTranslation: source.backgroundTranslation !== undefined ? source.backgroundTranslation : target.backgroundTranslation,
      backgroundBatchSize: source.backgroundBatchSize || target.backgroundBatchSize,
      backgroundIdleDelayMs: source.backgroundIdleDelayMs || target.backgroundIdleDelayMs,
      maxTranslationTextLength: source.maxTranslationTextLength || target.maxTranslationTextLength,
      translationProvider: source.translationProvider || target.translationProvider,
      translationProviders: srcTranslationProviders.length > 0 ? srcTranslationProviders : target.translationProviders,
      providerProbeTimeoutMs: source.providerProbeTimeoutMs || target.providerProbeTimeoutMs,
      providerCacheTtlMs: source.providerCacheTtlMs || target.providerCacheTtlMs,
      isolatedWebViewFallback: source.isolatedWebViewFallback !== undefined ?
        source.isolatedWebViewFallback : target.isolatedWebViewFallback,
      isolatedBatchSize: source.isolatedBatchSize || target.isolatedBatchSize,
      isolatedConcurrency: source.isolatedConcurrency || target.isolatedConcurrency,
      isolatedRefreshMs: source.isolatedRefreshMs || target.isolatedRefreshMs,
      isolatedRetryLimit: source.isolatedRetryLimit || target.isolatedRetryLimit,
      isolatedFailureCooldownMs: source.isolatedFailureCooldownMs || target.isolatedFailureCooldownMs
    }
  }

  private mergePurify(target: PurifyConfig, source: PurifyConfig): PurifyConfig {
    const srcHideSelectors = source.hideSelectors || []
    const srcHideTextKeywords = source.hideTextKeywords || []
    const srcUrlRules = source.urlNormalizationRules || []
    const srcOverlaySelectors = source.overlaySelectors || []
    const srcHideAncestorRules = source.hideAncestorRules || []
    const srcCloseClickSelectors = source.closeClickSelectors || []
    const tgtHideSelectors = target.hideSelectors || []
    const tgtHideTextKeywords = target.hideTextKeywords || []
    const tgtUrlRules = target.urlNormalizationRules || []
    const tgtOverlaySelectors = target.overlaySelectors || []
    const tgtHideAncestorRules = target.hideAncestorRules || []
    const tgtCloseClickSelectors = target.closeClickSelectors || []
    return {
      domain: source.domain || target.domain,
      hideSelectors: tgtHideSelectors.concat(srcHideSelectors),
      hideTextKeywords: tgtHideTextKeywords.concat(srcHideTextKeywords),
      hideAncestorRules: tgtHideAncestorRules.concat(srcHideAncestorRules),
      overlaySelectors: tgtOverlaySelectors.concat(srcOverlaySelectors),
      closeClickSelectors: tgtCloseClickSelectors.concat(srcCloseClickSelectors),
      urlNormalizationRules: srcUrlRules.length > 0 ? srcUrlRules : tgtUrlRules,
      enableVerticalScrollTrapFix: source.enableVerticalScrollTrapFix !== undefined ? source.enableVerticalScrollTrapFix : target.enableVerticalScrollTrapFix
    }
  }

  private getHardcodedDefault(): SiteProfile {
    return {
      siteName: '',
      siteRoot: '',
      homeLink: {},
      enableTranslation: true,
      enableMenu: false,
      enablePurify: true,
      enableGestures: true,
      enableNativeTouchScroll: false,
      webCacheMode: 'default',
      toolbar: {
        height: 50,
        titleLineHeight: 24,
        iconSize: 17,
        slotSize: 20,
        groupSpacing: 9,
        showRefresh: true,
        showHome: true,
        showTranslation: true,
        title: ''
      },
      translation: {
        engine: 'translation-sdk-v1',
        targetLanguage: 'chinese_simplified',
        sourceLanguage: 'ru',
        translationMode: 'auto',
        preVocabularyMap: {},
        fixVocabularyMap: {},
        fallbackDictionary: {},
        ignoreSelectors: [],
        iframeAllowOrigins: [],
        formValueTranslation: {
          mode: 'auto',
          selectors: [],
          excludeSelectors: [],
          includeEditable: 'auto',
          translateNumeric: false,
          pollInterval: 350
        },
        ignoreClasses: ['no-translate', 'price', 'icon'],
        ignoreTags: ['script', 'style', 'input', 'textarea', 'select', 'option'],
        enableImageScrollFix: false,
        controlledMode: false,
        titleOnlyMode: false,
        conservativeMode: false,
        autoRetranslate: true,
        viewportPadding: 700,
        maxTranslationNodes: 320,
        translateConcurrency: 12,
        autoTranslateDelayMs: 220,
        autoTranslateMinIntervalMs: 450,
        translateFetchTimeoutMs: 3500,
        backgroundTranslation: true,
        backgroundBatchSize: 80,
        backgroundIdleDelayMs: 700,
        maxTranslationTextLength: 180,
        translationProvider: 'auto',
        translationProviders: ['edge', 'google'],
        providerProbeTimeoutMs: 1200,
        providerCacheTtlMs: 86400000,
        isolatedWebViewFallback: false,
        isolatedBatchSize: 24,
        isolatedConcurrency: 4,
        isolatedRefreshMs: 900,
        isolatedRetryLimit: 2,
        isolatedFailureCooldownMs: 30000,
        cdnUrls: [
          'https://cdnjs.cloudflare.com/ajax/libs/translate.js/3.16.0/translate.min.js',
          'https://cdn.bootcdn.net/ajax/libs/translate.js/3.16.0/translate.min.js'
        ]
      },
      purify: {
        domain: 'localhost',
        hideSelectors: [],
        hideTextKeywords: [],
        hideAncestorRules: [],
        overlaySelectors: [],
        closeClickSelectors: [],
        urlNormalizationRules: [],
        enableVerticalScrollTrapFix: false
      },
      menu: []
    }
  }
}
