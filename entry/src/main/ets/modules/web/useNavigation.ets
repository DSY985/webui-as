import { webview } from '@kit.ArkWeb'
import { SiteProfile, SiteLink } from '../../types'

export class NavigationController {
  private controller: webview.WebviewController
  private profile: SiteProfile
  private headers: Array<webview.WebHeader>
  private currentUrl: string = ''

  constructor(controller: webview.WebviewController, profile: SiteProfile,
    headers: Array<webview.WebHeader> = []) {
    this.controller = controller
    this.profile = profile
    this.headers = headers
    this.currentUrl = profile?.homeLink?.zh || profile?.homeLink?.ru || profile?.siteRoot || ''
  }

  get url(): string {
    return this.currentUrl
  }

  set url(value: string) {
    this.currentUrl = value
  }

  navigateTo(link: SiteLink): void {
    const url = link.zh || link.ru || link.en || this.profile.siteRoot
    this.currentUrl = url
    this.safeLoadUrl(url)
  }

  navigateHome(): void {
    const homeLink = this.profile.homeLink || { ru: this.profile.siteRoot }
    this.navigateTo(homeLink)
  }

  safeLoadUrl(url: string): void {
    try {
      const userAgent = this.profile.userAgent || ''
      if (userAgent.length > 0) {
        this.controller.setCustomUserAgent(userAgent)
      }
      this.controller.loadUrl(this.normalizeUrl(url), this.headers)
    } catch (error) {
      console.error('[Navigation] loadUrl failed:', JSON.stringify(error))
    }
  }

  reload(): void {
    this.safeLoadUrl(this.currentUrl)
  }

  goBack(): boolean {
    try {
      if (this.controller.accessBackward()) {
        this.controller.backward()
        return true
      }
    } catch (error) {
      console.error('[Navigation] goBack failed:', JSON.stringify(error))
    }
    return false
  }

  isHomeUrl(url: string): boolean {
    const siteOrigin = this.profile.siteRoot ? `${this.profile.siteRoot}/` : ''
    let normalizedUrl = url.trim()
    if (normalizedUrl.length === 0) {
      return true
    }
    if (this.profile.siteRoot && normalizedUrl.startsWith(this.profile.siteRoot)) {
      normalizedUrl = normalizedUrl.substring(this.profile.siteRoot.length)
    }
    if (!normalizedUrl.startsWith('/')) {
      normalizedUrl = `/${normalizedUrl}`
    }
    normalizedUrl = normalizedUrl.replace(/\/+$/, '')
    const homeLink = this.profile.homeLink || { ru: '', en: '' }
    return normalizedUrl === '' || normalizedUrl === '/' ||
      url === homeLink.ru || url === homeLink.en || url === siteOrigin
  }

  normalizeUrl(url: string): string {
    let normalizedUrl = url
    const purify = this.profile.purify
    if (!purify || !purify.urlNormalizationRules) {
      return normalizedUrl
    }
    const rules = purify.urlNormalizationRules
    rules.forEach((rule: string[]) => {
      if (rule.length >= 2) {
        while (normalizedUrl.includes(rule[0])) {
          normalizedUrl = normalizedUrl.replace(rule[0], rule[1])
        }
      }
    })
    return normalizedUrl
  }

  isHome(): boolean {
    return this.isHomeUrl(this.currentUrl)
  }
}
