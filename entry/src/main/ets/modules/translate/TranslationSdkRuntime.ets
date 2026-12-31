import { common } from '@kit.AbilityKit'
import { util } from '@kit.ArkTS'
import { TranslationConfig } from '../../types'

const SDK_VERSION: string = '1.2.0'
const ENGINE_RAWFILE: string = 'translation-sdk/translate.min.js'
const LOADER_RAWFILE: string = 'translation-sdk/translate-loader.js'
const CONTROLLER_RAWFILE: string = 'translation-sdk/translation-controller.js'
const RUNTIME_RAWFILE: string = 'translation-sdk/translation-sdk.js'

export class TranslationSdkRuntime {
  private context: common.UIAbilityContext
  private cachedRuntimeSource: string = ''

  constructor(context: common.UIAbilityContext) {
    this.context = context
  }

  async generate(config: TranslationConfig): Promise<string> {
    if (!this.cachedRuntimeSource) {
      const engine = await this.loadRawfile(ENGINE_RAWFILE)
      const loader = await this.loadRawfile(LOADER_RAWFILE)
      const controller = await this.loadRawfile(CONTROLLER_RAWFILE)
      const runtime = await this.loadRawfile(RUNTIME_RAWFILE)
      this.cachedRuntimeSource = [
        engine,
        'window.translate = translate;',
        loader,
        controller,
        runtime
      ].join('\n;\n')
    }

    const encodedConfig = JSON.stringify(config)
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029')

    return `
(function(__arkSdkConfig) {
  if (window.__arkTranslationSdk &&
      window.__arkTranslationSdk.version === '${SDK_VERSION}') {
    window.__arkTranslationSdk.configure(__arkSdkConfig);
    return 'configured';
  }
  ${this.cachedRuntimeSource}
  return window.__arkTranslationSdk.install(__arkSdkConfig);
})(${encodedConfig})
`
  }

  private async loadRawfile(path: string): Promise<string> {
    try {
      const bytes: Uint8Array = await this.context.resourceManager.getRawFileContent(path)
      const decoder = util.TextDecoder.create('utf-8', { ignoreBOM: true })
      const content = decoder.decodeToString(bytes, { stream: false })
      if (!content || content.length < 16) {
        throw new Error('Translation SDK rawfile is empty: ' + path)
      }
      return content
    } catch (error) {
      throw new Error('Failed to load Translation SDK rawfile: ' + path)
    }
  }
}
