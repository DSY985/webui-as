import { PurifyConfig } from '../../types'
import { ResourceUtils } from '../../utils/ResourceUtils'
import { common } from '@kit.AbilityKit'

export class PurifyScriptGenerator {
  private static cachedScript: string = ''

  static async preload(context: common.UIAbilityContext) {
    if (PurifyScriptGenerator.cachedScript) {
      return
    }
    PurifyScriptGenerator.cachedScript = await ResourceUtils.readRawFile(context, 'scripts/purify.js')
  }

  static generate(config: PurifyConfig): string {
    const domain = JSON.stringify(config.domain || '')
    const hideSelectorList = JSON.stringify(config.hideSelectors || [])
    const hideSelectors = (config.hideSelectors || []).join(',')
    const hideSelectorText = JSON.stringify(hideSelectors)
    const keywords = JSON.stringify(config.hideTextKeywords)
    const hideAncestorRules = JSON.stringify(config.hideAncestorRules || [])
    const overlaySelectors = JSON.stringify(config.overlaySelectors || [])
    const closeClickSelectors = JSON.stringify(config.closeClickSelectors || [])
    const rules = JSON.stringify(config.urlNormalizationRules)
    const enableVerticalScrollTrapFix = config.enableVerticalScrollTrapFix === true

    return `
(function() {
  if (!document.documentElement || !document.body) return 'not-ready';
  window.__arkCurrentSiteDomain = ${domain}
  if (window.__arkPurifyBootstrapped) {
    return window.__arkPreparePage ? window.__arkPreparePage() : 'missing';
  }
  window.__arkPurifyHideSelectors = ${hideSelectorList};
  window.__arkPurifyHideSelectorText = ${hideSelectorText};
  window.__arkPurifyKeywords = ${keywords};
  window.__arkPurifyHideAncestorRules = ${hideAncestorRules};
  window.__arkPurifyOverlaySelectors = ${overlaySelectors};
  window.__arkPurifyCloseClickSelectors = ${closeClickSelectors};
  window.__arkPurifyRules = ${rules};
  window.__arkPurifyEnableVerticalScrollTrapFix = ${enableVerticalScrollTrapFix};

  ${PurifyScriptGenerator.cachedScript}

  window.__arkPreparePage = preparePage;
  var result = preparePage();
  window.__arkPurifyBootstrapped = true;
  return result;
})();
`
  }
}
