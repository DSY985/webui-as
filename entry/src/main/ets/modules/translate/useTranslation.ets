import { webview } from '@kit.ArkWeb'
import { TranslationConfig } from '../../types'

export class TranslationController {
  private controller: webview.WebviewController
  private config: TranslationConfig
  private isTranslationEnabled: boolean = false

  constructor(controller: webview.WebviewController, config: TranslationConfig) {
    this.controller = controller
    this.config = config
  }

  get isEnabled(): boolean {
    return this.isTranslationEnabled
  }

  toggle(): void {
    this.isTranslationEnabled = !this.isTranslationEnabled
    if (this.isTranslationEnabled) {
      this.applyTranslation()
    } else {
      this.reloadPage()
    }
  }

  syncForCurrentPage(translateScript: string): void {
    if (!this.isTranslationEnabled) {
      return
    }

    const targetLanguage = this.config.targetLanguage
    this.controller.runJavaScript(translateScript)
      .then(() => this.controller.runJavaScript(`
        (function() {
          if (!window.__arkApplyTranslation) {
            let attempts = 0;
            const timer = setInterval(function() {
              attempts += 1;
              if (window.__arkApplyTranslation) {
                clearInterval(timer);
                window.__arkApplyTranslation('${targetLanguage}');
                return;
              }
              if (attempts >= 12) {
                clearInterval(timer);
              }
            }, 500);
            return 'waiting';
          }
          return window.__arkApplyTranslation('${targetLanguage}');
        })()
      `))
      .catch((err: Error) => {
        console.error('[Translation] syncForCurrentPage error:', err.message)
      })
  }

  private applyTranslation(): void {
    // Will be called after page load with the full script
  }

  private reloadPage(): void {
    try {
      this.controller.refresh()
    } catch (error) {
      console.error('[Translation] reload failed:', JSON.stringify(error))
    }
  }
}