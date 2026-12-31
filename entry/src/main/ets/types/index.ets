export type SiteLanguage = 'ru' | 'en' | 'zh' | 'chinese_simplified'

export interface SiteLink {
  ru?: string
  en?: string
  zh?: string
}

export interface SiteMenuItem {
  id: string
  title: string
  icon: string
  link: SiteLink
  children: SiteMenuItem[]
}

export interface ToolbarConfig {
  height: number
  titleLineHeight: number
  iconSize: number
  slotSize: number
  groupSpacing: number
  showRefresh: boolean
  showHome: boolean
  showTranslation: boolean
  title: string
}

export interface FormValueTranslationConfig {
  mode?: 'off' | 'auto' | 'selectors'
  selectors?: string[]
  excludeSelectors?: string[]
  includeEditable?: boolean | string
  translateNumeric?: boolean
  pollInterval?: number
}

export interface TranslationConfig {
  engine?: 'translation-sdk-v1' | 'controlled-dom-v1'
  targetLanguage: SiteLanguage
  sourceLanguage: string
  translationMode?: 'once' | 'auto' | 'dynamic'
  preVocabularyMap?: Record<string, string>
  fixVocabularyMap?: Record<string, string>
  fallbackDictionary?: Record<string, string>
  ignoreSelectors?: string[]
  iframeAllowOrigins?: string[]
  formValueTranslation?: FormValueTranslationConfig
  ignoreClasses: string[]
  ignoreTags: string[]
  cdnUrls: string[]
  enableImageScrollFix: boolean
  conservativeMode?: boolean
  autoRetranslate?: boolean
  viewportPadding?: number
  maxTranslationNodes?: number
  translateConcurrency?: number
  autoTranslateDelayMs?: number
  autoTranslateMinIntervalMs?: number
  translateFetchTimeoutMs?: number
  controlledMode?: boolean
  titleOnlyMode?: boolean
  backgroundTranslation?: boolean
  backgroundBatchSize?: number
  backgroundIdleDelayMs?: number
  maxTranslationTextLength?: number
  translationProvider?: string
  translationProviders?: string[]
  providerProbeTimeoutMs?: number
  providerCacheTtlMs?: number
  isolatedWebViewFallback?: boolean
  isolatedBatchSize?: number
  isolatedConcurrency?: number
  isolatedRefreshMs?: number
  isolatedRetryLimit?: number
  isolatedFailureCooldownMs?: number
}

export interface PurifyConfig {
  domain: string,
  hideSelectors: string[]
  hideTextKeywords: string[]
  hideAncestorRules?: string[][]
  overlaySelectors: string[]
  closeClickSelectors?: string[]
  urlNormalizationRules: string[][]
  enableVerticalScrollTrapFix: boolean
}

export interface WebTabPolicy {
  enabled: boolean
  maximumTabs: number
  maximumLiveTabs: number
}

export interface BrowserHeader {
  key: string
  value: string
}

export interface SiteProfile {
  siteName: string
  siteRoot: string
  userAgent?: string
  requestHeaders?: BrowserHeader[]
  homeLink: SiteLink
  enableTranslation: boolean
  enableMenu: boolean
  enablePurify: boolean
  enableGestures: boolean
  enableNativeTouchScroll: boolean
  webCacheMode?: string
  toolbar: ToolbarConfig
  translation: TranslationConfig
  purify: PurifyConfig
  browserTabs?: WebTabPolicy
  menu: SiteMenuItem[]
}
