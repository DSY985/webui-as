import { common } from '@kit.AbilityKit'
import { router } from '@kit.ArkUI'
import { ConfigLoader } from '../modules/config/ConfigLoader'
import { WebContainer } from '../modules/web/WebContainer'
import { Toolbar } from '../modules/ui/Toolbar'
import { AfishaTranslationRuntime } from '../modules/translate/AfishaTranslationRuntime'
import { PurifyScriptGenerator } from '../modules/purify/PurifyScript'
import { SiteProfile } from '../types'

@Entry
@Component
struct Template {
  private configLoader: ConfigLoader | null = null
  @State private profile: SiteProfile | null = null
  @State private currentUrl: string = ''
  @State private isTranslationEnabled: boolean = false
  @State private isLoading: boolean = true
  @State private errorMessage: string = ''
  @State private webContainerRef: WebContainer | null = null
  @State private translationUnavailable: boolean = false
  private translationRuntime: AfishaTranslationRuntime | null = null
  private translationChoice: number = 0

  aboutToAppear(): void {
    const context = getContext(this) as common.UIAbilityContext
    this.configLoader = new ConfigLoader(context)
    this.initProfile()
  }

  onBackPress(): boolean {
    console.info('[Template] onBackPress, currentUrl:', this.currentUrl)
    if (this.webContainerRef) {
      return this.webContainerRef.onBackPress()
    }
    return true
  }

  private async initProfile(): Promise<void> {
    console.info('[Template] initProfile started')
    if (!this.configLoader) {
      this.errorMessage = 'Config loader not initialized'
      this.isLoading = false
      return
    }
    try {
      const context = getContext(this) as common.UIAbilityContext
      this.translationRuntime = new AfishaTranslationRuntime(context)
      const preloadPromise = Promise.all([
        PurifyScriptGenerator.preload(context)
      ])
      await preloadPromise
      const params = router.getParams() as Record<string, string> | undefined
      const requestedUrl = params?.url || ''
      const profile = await this.configLoader.loadProfileForUrl(requestedUrl)
      console.info('[Template] loadProfileForUrl returned')
      if (profile && profile.siteRoot) {
        this.profile = profile
        this.currentUrl = profile.homeLink?.zh ||  profile.homeLink?.ru || profile.homeLink?.en || profile.siteRoot || ''
        console.info('[Template] Profile loaded, siteRoot:', profile.siteRoot, 'homeUrl:', this.currentUrl)
      } else {
        this.errorMessage = 'Failed to load profile'
        console.error('[Template] Profile invalid')
      }
    } catch (e) {
      this.errorMessage = 'Config load error'
      console.error('[Template] Config load failed')
    } finally {
      this.isLoading = false
    }
  }

  build() {
    Stack() {
      Column() {
        if (this.isLoading) {
          LoadingProgress()
            .width(50)
            .height(50)
            .color('#1890ff')
          Text('Loading...')
            .fontSize(14)
            .fontColor('#999999')
            .margin({ top: 10 })
        } else if (this.errorMessage) {
          Text(this.errorMessage)
            .fontSize(14)
            .fontColor('#ff0000')
          Button('Go Back')
            .onClick(() => {
              router.back()
            })
        } else if (this.profile && this.profile.siteRoot) {
          Toolbar({
            profile: this.profile,
            isTranslationEnabled: this.isTranslationEnabled,
            onTranslationToggle: () => this.toggleTranslation(),
            onHome: () => this.navigateHome(),
            onRefresh: () => this.reloadPage()
          })

          if (this.isTranslationEnabled && this.translationUnavailable) {
            Text('部分内容未翻译，翻译服务暂时不可用，请稍后重试。')
              .fontSize(12)
              .fontColor('#854d0e')
              .width('100%')
              .padding({ left: 12, right: 12, top: 6, bottom: 6 })
              .backgroundColor('#fff7e6')
          }

          WebContainer({
            profile: this.profile,
            currentUrl: this.currentUrl,
            // Generate the large translation runtime only after the user opts in.
            translateScript: '',
            purifyScript: this.profile.enablePurify
              ? PurifyScriptGenerator.generate(this.profile.purify)
              : '',
            isTranslationEnabled: this.isTranslationEnabled,
            onTranslationUnavailable: (unavailable: boolean) => {
              this.translationUnavailable = unavailable
            },
            onUrlChange: (url: string) => {
              this.currentUrl = url
            },
            onPageLoad: () => {},
            onWebContainerReady: (ref: WebContainer) => {
              this.webContainerRef = ref
            },
            onExitToDesktop: () => {
              this.exitToDesktop()
            }
          })
        } else {
          Text('No profile loaded')
            .fontSize(14)
            .fontColor('#999999')
          Button('Go Back')
            .onClick(() => {
              router.back()
            })
        }
      }
      .width('100%')
      .height('100%')
    }
    .width('100%')
    .height('100%')
    .backgroundColor('#0a1520')
  }

  private toggleTranslation(): void {
    const choice = ++this.translationChoice
    this.translationUnavailable = false
    const wasEnabled = this.isTranslationEnabled
    console.info('[Template] translation toggle requested, current:', wasEnabled)
    this.isTranslationEnabled = !this.isTranslationEnabled
    console.info('[Template] translation state changed:', this.isTranslationEnabled)

    if (this.isTranslationEnabled) {
      if (this.webContainerRef && this.profile?.enableTranslation && this.translationRuntime) {
        const target = this.profile.translation.targetLanguage
        this.translationRuntime.generate(this.profile.translation)
          .then((script: string) => {
            if (choice !== this.translationChoice || !this.isTranslationEnabled) {
              return
            }
            this.webContainerRef?.executeTranslation(target, script)
          })
          .catch(() => {
            if (choice === this.translationChoice && this.isTranslationEnabled) {
              this.translationUnavailable = true
            }
          })
      }
      return
    }

    if (this.webContainerRef) {
      this.webContainerRef.resetTranslation(this.profile?.translation?.sourceLanguage || 'ru')
    }
  }

  private navigateHome(): void {
    if (this.webContainerRef) {
      this.webContainerRef.navigateHome()
    } else if (this.profile) {
      this.currentUrl = this.profile.homeLink?.zh ||this.profile.homeLink?.ru || this.profile.siteRoot || ''
    }
  }

  private reloadPage(): void {
    if (this.webContainerRef) {
      this.webContainerRef.reload()
    }
  }

  private exitToDesktop(): void {
    try {
      const hostContext = this.getUIContext().getHostContext() as common.UIAbilityContext | undefined
      if (hostContext) {
        hostContext.terminateSelf()
          .catch((error: Error) => {
            console.error('[Template] terminateSelf failed:', JSON.stringify(error))
          })
      }
    } catch (error) {
      console.error('[Template] exitToDesktop failed:', JSON.stringify(error))
    }
  }
}
