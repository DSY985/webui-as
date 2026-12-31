import { common } from '@kit.AbilityKit'

const EXTERNAL_SCHEME_PREFIXES: string[] = [
  'tel:',
  'mailto:',
  'sms:',
  'smsto:',
  'geo:',
  'intent:'
]

export class ExternalSchemeHandler {
  static isExternalScheme(url: string): boolean {
    const lowerUrl = (url || '').trim().toLowerCase()
    return EXTERNAL_SCHEME_PREFIXES.some((scheme: string) => lowerUrl.startsWith(scheme))
  }

  static open(url: string, hostContext: common.UIAbilityContext | undefined, source: string = 'WebView'): boolean {
    if (!ExternalSchemeHandler.isExternalScheme(url)) {
      return false
    }

    console.info('[' + source + '] external scheme intercepted:', url)
    if (!hostContext) {
      console.warn('[' + source + '] external scheme ignored: host context missing')
      return true
    }

    try {
      hostContext.startAbility({
        action: 'ohos.want.action.viewData',
        uri: url
      }).catch((error: Error) => {
        console.warn('[' + source + '] external scheme startAbility failed:', JSON.stringify(error))
      })
    } catch (error) {
      console.warn('[' + source + '] external scheme ignored:', JSON.stringify(error))
    }
    return true
  }
}
