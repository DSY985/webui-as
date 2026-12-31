import { common } from '@kit.AbilityKit'
import { TranslationConfig } from '../../types'
import { ResourceUtils } from '../../utils/ResourceUtils'
import { TranslationSdkRuntime } from './TranslationSdkRuntime'

// Provider work and DOM translation belong to the supplied SDK. The separate
// site adapter owns only vocabulary, public-page boundaries and the title note.
export class AfishaTranslationRuntime {
  private sdk: TranslationSdkRuntime
  private context: common.UIAbilityContext
  private adapter: string = ''

  constructor(context: common.UIAbilityContext) {
    this.context = context
    this.sdk = new TranslationSdkRuntime(context)
  }

  async generate(config: TranslationConfig): Promise<string> {
    if (!this.adapter) {
      this.adapter = await ResourceUtils.readRawFile(this.context, 'scripts/afisha_translation_adapter.js')
    }
    const sdkScript = await this.sdk.generate(config)
    const encoded = JSON.stringify(config).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
    return `
      ;(function() {
        if (window.__arkControlledTranslation) {
          window.__arkControlledTranslation.disable();
          delete window.__arkControlledTranslation;
        }
        if (!window.__arkAfishaTranslationAdapter) {
          window.__arkAfishaPrepareBeforeSdk = window.__arkPreparePage;
        }
      })();
      ${sdkScript};
      (function(config) { ${this.adapter}\n })(${encoded});
    `
  }
}
