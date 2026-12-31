import { TranslationConfig, PurifyConfig } from '../../types'
import { common } from '@kit.AbilityKit'
import { ResourceUtils } from '../../utils/ResourceUtils'

export class TranslateScriptGenerator {
  private static cachedScript: string = ''
  private static cachedScriptControlled: string = ''

  static async preload(context: common.UIAbilityContext) {
    TranslateScriptGenerator.cachedScript = await ResourceUtils.readRawFile(context, 'scripts/translate.js')
    TranslateScriptGenerator.cachedScriptControlled =
      await ResourceUtils.readRawFile(context, 'scripts/translate_controlled.js')
  }

  static generate(config: TranslationConfig, purifyConfig?: PurifyConfig): string {
    if (config.controlledMode === true || config.titleOnlyMode === true) {
      return TranslateScriptGenerator.generateControlledScript(config)
    }

    const targetLang = config.targetLanguage
    const sourceLang = config.sourceLanguage
    const enableImageScrollFix = config.enableImageScrollFix === true
    const ignoreClasses =
      JSON.stringify(config.ignoreClasses || ['no-translate', 'price', 'icon', 'svg', 'img', 'button', 'logo'])
    const ignoreTags = JSON.stringify(
      config.ignoreTags || ['script', 'style', 'noscript', 'link', 'meta', 'input', 'textarea', 'select', 'option'])
    const cdnUrl1 = (config.cdnUrls && config.cdnUrls[0]) || ''
    const cdnUrl2 = (config.cdnUrls && config.cdnUrls[1]) || ''
    const cdnUrl2Check = cdnUrl2 ? `'${cdnUrl2}'` : 'null'
    const urlRules = JSON.stringify(
      (purifyConfig && purifyConfig.urlNormalizationRules) || [['/zh/zh', '/zh'], ['/en/en', '/en'], ['/ru/ru', '/ru']])
    const conservativeMode = config.conservativeMode === true
    const autoRetranslate = config.autoRetranslate !== false
    const viewportPadding = config.viewportPadding || 700
    const maxTranslationNodes = config.maxTranslationNodes || 180

    return `
(function() {
  if (window.__arkTranslateBootstrapped) return;
  window.__arkTranslateBootstrapped = true;
  window.__arkTargetLanguage = '${sourceLang}';
  window.__arkPendingTranslation = false;
  window.__arkTranslateLibraryLoaded = false;
  window.__arkTranslateTimer = null;
  window.__arkLastRunAt = 0;
  window.__arkExecutingTranslation = false;
  window.__arkMutationPausedUntil = 0;
  window.__arkObserver = null;
  window.__arkInteractionBound = false;
  window.__arkImageScrollBound = false;
  window.__arkTargetLang = ${targetLang};
  window.__arkSourceLang = ${sourceLang};
  window.__arkConservativeTranslate = ${conservativeMode};
  window.__arkAutoRetranslate = ${autoRetranslate};
  window.__arkUrlRules = ${urlRules};
  window.__arkIgnoreClasses = ${ignoreClasses};
  window.__arkIgnoreTags = ${ignoreTags};
  window.__arkViewportPadding =  ${viewportPadding};
  window.__arkMaxTranslationNodes =  ${maxTranslationNodes};
  window.__arkEnableImageScrollFix =  ${enableImageScrollFix};
  window.__arkCdnUrl1 =  ${cdnUrl1};
  window.__arkCdnUrl2Check =  ${cdnUrl2Check};

  ${TranslateScriptGenerator.cachedScript}
})();
`
  }

  private static generateControlledScript(config: TranslationConfig): string {
    const encodedConfig = JSON.stringify(config)
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029')
    return `
(function(config) {
  ${TranslateScriptGenerator.cachedScriptControlled}
})(${encodedConfig});
`
  }
}
