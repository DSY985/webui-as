import { abilityAccessCtrl, common, Permissions } from '@kit.AbilityKit'
import { webview } from '@kit.ArkWeb'
import { geoLocationManager } from '@kit.LocationKit'
import { SiteProfile, SiteLink } from '../../types'
import { NavigationController } from './useNavigation'
import { GestureHandler } from './useGestures'
import { ExternalSchemeHandler } from './ExternalSchemeHandler'

const ISOLATED_TRANSLATION_REFRESH_MS = 900
const ISOLATED_TRANSLATION_RETRY_LIMIT = 2
const ISOLATED_TRANSLATION_BATCH_SIZE = 24
const ISOLATED_TRANSLATION_FAILURE_COOLDOWN_MS = 30000

interface IsolatedTranslationItem {
  id: string
  text: string
  attempts?: number
}

interface IsolatedTranslationBatch {
  items: IsolatedTranslationItem[]
}

interface IsolatedTranslationResult {
  id?: string
  status?: number
  translated?: string
  error?: string
}

interface IsolatedTranslationBatchResult {
  items: IsolatedTranslationResult[]
}

interface TranslationStatusReport {
  document: number
  unavailable: boolean
}

export interface WebContainerController {
  onBackPress(): boolean

  reload(): void

  navigateToUrl(url: string): void

  navigateHome(): void

  executeTranslation(targetLang: string, bootstrapScript?: string): void

  resetTranslation(sourceLang: string): void
}

@Component
export struct WebContainer {
  profile: SiteProfile = {} as SiteProfile
  onUrlChange: (url: string) => void = () => {
  }
  onPageLoad: () => void = () => {
  }
  onWebContainerReady: (controller: WebContainer) => void = () => {
  }
  onExitToDesktop: () => void = () => {
  }
  onTranslationUnavailable: (unavailable: boolean) => void = () => {
  }
  currentUrl: string = ''
  translateScript: string = ''
  purifyScript: string = ''
  @Prop isTranslationEnabled: boolean = false
  private controller: webview.WebviewController = new webview.WebviewController()
  private translationWorkerController: webview.WebviewController = new webview.WebviewController()
  private navigation: NavigationController | null = null
  private requestHeaders: Array<webview.WebHeader> = []
  private userAgentApplied: boolean = false
  private gestureHandler: GestureHandler = new GestureHandler()
  private webContainerWidth: number = 0
  private verticalTouchActive: boolean = false
  private verticalTouchStartX: number = 0
  private verticalTouchStartY: number = 0
  private verticalTouchLastY: number = 0
  private renderExitCount: number = 0
  private activeTranslateScript: string = ''
  private translationRequested: boolean = false
  private translationDocument: number = 0
  private translationCommandGeneration: number = 0
  private translationInjectedDocument: number = -1
  private purifyInjectedDocument: number = -1
  private purifyInFlightDocument: number = -1
  private purifyPendingPageEndDocument: number = -1
  private purifyPageEndDocument: number = -1
  private translationWorkerAttached: boolean = false
  private translationWorkerOriginReady: boolean = false
  private isolatedTranslationRunning: boolean = false
  private isolatedTranslationQueue: IsolatedTranslationItem[] = []
  private isolatedTranslationPollAttempt: number = 0
  private isolatedTranslationBatchAttempt: number = 0
  private isolatedTranslationRefreshGeneration: number = 0
  private isolatedTranslationConsecutiveFailures: number = 0
  private isolatedTranslationUnavailableUntil: number = 0
  @State private translationWorkerUrl: string = 'resource://rawfile/translation/worker.html'
  @State private renderFailureMessage: string = ''

  private isTranslationActiveBridge = (): boolean => this.translationRequested

  private reportTranslationStatusBridge = (report: string): boolean => {
    try {
      const status = JSON.parse(report) as TranslationStatusReport
      if (!this.translationRequested || status.document !== this.translationDocument ||
        typeof status.unavailable !== 'boolean') {
        return false
      }
      this.onTranslationUnavailable(status.unavailable)
      return true
    } catch (_) {
      return false
    }
  }

  private requestLocationBridge = (requestId: string): void => {
    console.info('[WebContainer] requestLocation requestId:', requestId)
    if (!geoLocationManager.isLocationEnabled()) {
      console.warn('[WebContainer] location service not enabled')
      this.sendLocationResult(requestId, false, 0, 0, 0, 2, 'Location service is not enabled')
      return
    }
    const hostContext = this.getUIContext().getHostContext() as common.UIAbilityContext | undefined
    if (!hostContext) {
      console.error('[WebContainer] requestLocation: no host context')
      this.sendLocationResult(requestId, false, 0, 0, 0, 1, 'No host context')
      return
    }
    const permissions: Permissions[] = [
      'ohos.permission.LOCATION',
      'ohos.permission.APPROXIMATELY_LOCATION'
    ]
    abilityAccessCtrl.createAtManager().requestPermissionsFromUser(hostContext, permissions)
      .then((result) => {
        const granted = result.authResults.every((value: number) => value === 0)
        if (!granted) {
          console.warn('[WebContainer] requestLocation: permission denied')
          this.sendLocationResult(requestId, false, 0, 0, 0, 1, 'Permission denied')
          return
        }
        const request: geoLocationManager.CurrentLocationRequest = {
          priority: geoLocationManager.LocationRequestPriority.FIRST_FIX
        }
        geoLocationManager.getCurrentLocation(request)
          .then((location: geoLocationManager.Location) => {
            console.info('[WebContainer] location obtained lat:', location.latitude,
              'lng:', location.longitude, 'acc:', location.accuracy)
            this.sendLocationResult(requestId, true, location.latitude, location.longitude,
              location.accuracy, 0, '')
          })
          .catch((error: Error) => {
            console.error('[WebContainer] getCurrentLocation error:', error.message)
            this.sendLocationResult(requestId, false, 0, 0, 0, 2, error.message)
          })
      })
      .catch((error: Error) => {
        console.error('[WebContainer] requestLocation permission error:', error.message)
        this.sendLocationResult(requestId, false, 0, 0, 0, 1, error.message)
      })
  }

  aboutToAppear(): void {
    this.activeTranslateScript = this.translateScript
    this.requestHeaders = (this.profile.requestHeaders || [])
      .filter((header) => header.key.length > 0 && header.value.length > 0)
      .map((header): webview.WebHeader => {
        return { headerKey: header.key, headerValue: header.value }
      })
    this.ensureNavigation()
    this.gestureHandler = new GestureHandler()
    this.onWebContainerReady(this)
  }

  aboutToDisappear(): void {
    this.resetTranslation(this.profile?.translation?.sourceLanguage || 'ru')
  }

  private applyProfileUserAgent(): boolean {
    if (this.userAgentApplied) {
      return true
    }
    const userAgent = this.profile.userAgent || ''
    if (userAgent.length === 0) {
      this.userAgentApplied = true
      return true
    }
    try {
      this.controller.setCustomUserAgent(userAgent)
      this.userAgentApplied = true
      console.info('[WebContainer] custom user agent:', this.controller.getCustomUserAgent())
      return true
    } catch (error) {
      console.error('[WebContainer] custom user agent failed:', JSON.stringify(error))
      return false
    }
  }

  private sendLocationResult(requestId: string, success: boolean, lat: number, lng: number,
    accuracy: number, errorCode: number, errorMsg: string): void {
    const rid = JSON.stringify(requestId)
    const msg = JSON.stringify(errorMsg)
    const ok = success ? 'true' : 'false'
    const script = `window.__arkGeoResult(${rid}, ${ok}, ${lat}, ${lng}, ${accuracy}, ${errorCode}, ${msg})`
    this.controller.runJavaScript(script)
      .then(() => {
        console.info('[WebContainer] sendLocationResult ok requestId:', requestId, 'success:', success)
      })
      .catch((err: Error) => {
        console.error('[WebContainer] sendLocationResult failed:', err.message)
      })
  }

  private ensureNavigation(): void {
    if (!this.navigation && this.profile && this.profile.siteRoot) {
      this.navigation = new NavigationController(this.controller, this.profile, this.requestHeaders)
    }
  }

  private resolveCacheMode(): CacheMode {
    const mode = this.profile?.webCacheMode || 'default'
    if (mode === 'default') {
      return CacheMode.Default
    }
    if (mode === 'online') {
      return CacheMode.Online
    }
    if (mode === 'cache-only') {
      return CacheMode.Only
    }
    return CacheMode.None
  }

  build() {
    Stack({ alignContent: Alignment.TopStart }) {
      if (this.isIsolatedTranslationEnabled()) {
        Web({
          src: this.translationWorkerUrl,
          controller: this.translationWorkerController,
          incognitoMode: true
        })
          .width('100%')
          .height('100%')
          .opacity(0.01)
          .zIndex(10)
          .hitTestBehavior(HitTestMode.None)
          .javaScriptAccess(true)
          .domStorageAccess(false)
          .databaseAccess(false)
          .onlineImageAccess(false)
          .geolocationAccess(false)
          .mixedMode(MixedMode.None)
          .onControllerAttached(() => {
            this.translationWorkerAttached = true
            console.info('[WebContainer] isolated translation worker attached')
          })
          .onPageEnd((event) => {
            const url = event.url || ''
            if (url.startsWith('https://translate.googleapis.com/')) {
              this.translationWorkerOriginReady = true
              this.translateIsolatedBatch()
            }
          })
          .onErrorReceive((event) => {
            console.warn('[WebContainer] isolated translation worker error:',
              event.request.getRequestUrl())
          })
          .onHttpErrorReceive((event) => {
            const url = event.request.getRequestUrl()
            if (url === 'https://translate.googleapis.com/' &&
              event.response.getResponseCode() === 404) {
              this.translationWorkerOriginReady = true
              setTimeout(() => this.translateIsolatedBatch(), 300)
            }
          })
      }

      Web({
        src: this.currentUrl || 'about:blank',
        controller: this.controller
      })
        .width('100%')
        .height('100%')
        .backgroundColor('#ffffff')
        .cacheMode(this.resolveCacheMode())
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .databaseAccess(true)
        .onlineImageAccess(true)
        .geolocationAccess(true)
        .metaViewport(true)
        .overviewModeAccess(true)
        .mixedMode(MixedMode.All)
        .javaScriptProxy({
          object: {
            execute(): boolean {
              return true
            },
            reset(): void {
            },
            onJsLoaded(success: boolean): void {
              console.info('[WebContainer] JS load callback:', success)
            },
            onPerfReport(report: string): boolean {
              console.info('[WebContainer] perf report:', report)
              return true
            },
            requestLocation: this.requestLocationBridge,
            isTranslationActive: this.isTranslationActiveBridge,
            reportTranslationStatus: this.reportTranslationStatusBridge,
          },
          name: 'nativeBridge',
          methodList: ['execute', 'reset', 'onJsLoaded', 'onPerfReport', 'requestLocation',
            'isTranslationActive', 'reportTranslationStatus'],
          controller: this.controller
        })
        .onGeolocationShow((event) => {
          const origin = event.origin
          const geolocation = event.geolocation
          console.info('[WebContainer] onGeolocationShow origin:', origin)
          const hostContext = this.getUIContext().getHostContext() as common.UIAbilityContext | undefined
          console.info('[WebContainer] onGeolocationShow hostContext:', !!hostContext,
            'originMatch:', origin.toLowerCase().startsWith('https://afisha.ru'))
          if (!hostContext || !origin.toLowerCase().startsWith('https://afisha.ru')) {
            console.warn('[WebContainer] onGeolocationShow denied — hostContext or origin mismatch')
            geolocation.invoke(origin, false, false)
            return
          }
          const permissions: Permissions[] = [
            'ohos.permission.LOCATION',
            'ohos.permission.APPROXIMATELY_LOCATION'
          ]
          console.info('[WebContainer] onGeolocationShow requesting permissions:', JSON.stringify(permissions))
          abilityAccessCtrl.createAtManager().requestPermissionsFromUser(hostContext, permissions)
            .then((result) => {
              const granted = result.authResults.some((value: number) => value === 0)
              console.info('[WebContainer] onGeolocationShow authResults:',
                JSON.stringify(result.authResults), 'granted:', granted)
              geolocation.invoke(origin, granted, granted)
            })
            .catch((error: Error) => {
              console.error('[WebContainer] onGeolocationShow permission error:', error.message)
              geolocation.invoke(origin, false, false)
            })
        })
        .onConsole((event) => {
          console.info('[WebContainer]', event.message.getMessageLevel(), event.message.getMessage(),
            event.message.getSourceId() || '', event.message.getLineNumber() || 0)
          return true
        })
        .onOverrideUrlLoading((request: WebResourceRequest) => {
          const targetUrl = request.getRequestUrl()
          const mainFrame = request.isMainFrame()
          console.info('[WebContainer] override url:' + targetUrl + ' mainFrame:' + mainFrame)

          if (this.handleExternalScheme(targetUrl)) {
            return true
          }

          if (mainFrame && this.repairUrlIfNeeded(targetUrl)) {
            return true
          }
          return false
        })
        .onControllerAttached(() => {
          this.applyProfileUserAgent()
        })
        .onProgressChange((event) => {
          if (event.newProgress >= 10 && this.purifyScript &&
            this.purifyInjectedDocument !== this.translationDocument) {
            this.applyPurificationToDocument()
          }
          if (event.newProgress >= 10 && this.translationRequested &&
            this.translationInjectedDocument !== this.translationDocument) {
            this.applyTranslationToDocument()
          }
        })
        .onPageEnd((event) => {
          console.info('[WebContainer] Page end:', event.url)
          this.ensureNavigation()
          if (!this.userAgentApplied && this.applyProfileUserAgent()) {
            const targetUrl = event.url || this.currentUrl
            if (targetUrl && this.navigation) {
              this.navigation.safeLoadUrl(targetUrl)
              return
            }
          }
          this.controller.runJavaScript(`
(function() {
  if (window.__arkGeoBridge) return 'already';
  window.__arkGeoBridge = true;
  window.__arkGeoCallbacks = {};
  window.__arkGeoWatchCounter = 0;
  window.__arkGeoResult = function(requestId, success, lat, lng, acc, errorCode, errorMsg) {
    var cb = window.__arkGeoCallbacks[requestId];
    if (!cb) return;
    delete window.__arkGeoCallbacks[requestId];
    if (success) {
      if (cb.success) cb.success({
        coords: {
          latitude: lat,
          longitude: lng,
          accuracy: acc,
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null
        },
        timestamp: Date.now()
      });
    } else {
      if (cb.error) cb.error({
        code: errorCode,
        message: errorMsg,
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3
      });
    }
  };
  if (navigator.permissions && navigator.permissions.query) {
    var origQuery = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = function(desc) {
      if (desc && desc.name === 'geolocation') {
        console.info('[WebContainer] permissions.query geolocation -> granted (bridge)');
        return Promise.resolve({
          state: 'granted',
          onchange: null,
          addEventListener: function() {},
          removeEventListener: function() {}
        });
      }
      return origQuery(desc);
    };
  }
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition = function(success, error, options) {
      var requestId = 'g' + Date.now() + '_' + Math.random();
      window.__arkGeoCallbacks[requestId] = { success: success, error: error };
      console.info('[WebContainer] getCurrentPosition -> bridge', requestId);
      try {
        window.nativeBridge.requestLocation(requestId);
      } catch(e) {
        delete window.__arkGeoCallbacks[requestId];
        if (error) error({ code: 2, message: 'Native bridge error: ' + String(e), PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
      }
    };
    navigator.geolocation.watchPosition = function(success, error, options) {
      var watchId = ++window.__arkGeoWatchCounter;
      var requestId = 'w' + watchId;
      window.__arkGeoCallbacks[requestId] = { success: success, error: error };
      console.info('[WebContainer] watchPosition -> bridge', requestId);
      try {
        window.nativeBridge.requestLocation(requestId);
      } catch(e) {
        delete window.__arkGeoCallbacks[requestId];
        if (error) error({ code: 2, message: 'Native bridge error: ' + String(e), PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
      }
      return watchId;
    };
    navigator.geolocation.clearWatch = function(watchId) {
      delete window.__arkGeoCallbacks['w' + watchId];
    };
  }
  console.info('[WebContainer] geolocation bridge installed');
  return 'installed';
})()
          `).then((result: string) => {
            console.info('[WebContainer] geolocation bridge:', result)
          }).catch((err: Error) => {
            console.warn('[WebContainer] geolocation bridge inject failed:', err.message)
          })

          if (this.navigation) {
            this.currentUrl = this.navigation.normalizeUrl(event.url || this.currentUrl)
          }
          this.onUrlChange(this.currentUrl)

          if (this.purifyScript) {
            this.applyPurificationToDocument(true)
          }

          // Keep translation lazy. Once enabled, retain the generated runtime
          // and reapply it after later navigation/reload completes.
          if ((this.activeTranslateScript || this.translateScript) && this.translationRequested) {
            this.applyTranslationToDocument()
          } else if (!this.purifyScript) {
            this.controller.runJavaScript(`
              (function() {
                if (window.__arkPreparePage) {
                  return window.__arkPreparePage();
                }
                return 'missing';
              })()
            `).catch(() => {
            })
          }

          this.onPageLoad()
        })
        .onPageBegin((event) => {
          console.info('[WebContainer] Page begin:', event.url)
          this.translationDocument += 1
          this.translationCommandGeneration += 1
          this.onTranslationUnavailable(false)
          this.translationInjectedDocument = -1
          this.purifyInjectedDocument = -1
          this.purifyInFlightDocument = -1
          this.purifyPendingPageEndDocument = -1
          this.purifyPageEndDocument = -1
          this.renderFailureMessage = ''
          const targetUrl = event.url || this.currentUrl
          if (ExternalSchemeHandler.isExternalScheme(targetUrl)) {
            this.handleExternalScheme(targetUrl)
            return
          }
          if (this.navigation && this.repairUrlIfNeeded(targetUrl)) {
            return
          }
          this.ensureNavigation()
          if (this.navigation) {
            this.currentUrl = this.navigation.normalizeUrl(targetUrl)
          }
        })
        .onErrorReceive((event) => {
          console.error('[WebContainer] Error:', JSON.stringify(event))
        })
        .onRenderExited((event) => {
          this.translationCommandGeneration += 1
          this.onTranslationUnavailable(false)
          this.renderExitCount += 1
          const reason = event.renderExitReason
          this.renderFailureMessage = 'Web content stopped (reason ' + reason + '). Tap Retry to continue.'
          console.error('[WebContainer] render process exited, reason:', reason,
            'count:', this.renderExitCount, 'url:', this.currentUrl)
        })
        .onSizeChange((_, newValue) => {
          this.webContainerWidth = typeof newValue.width === 'number' ? newValue.width : 0
          this.gestureHandler.setWebContainerWidth(this.webContainerWidth)
        })
        .onTouchIntercept((event: TouchEvent) => {
          return this.profile?.enableGestures
            ? this.gestureHandler.handleTouchIntercept(event)
            : HitTestMode.Transparent
        })
        .onTouch((event: TouchEvent) => {
          if (this.profile?.enableNativeTouchScroll === true) {
            this.handleNativeVerticalScroll(event)
          }
          if (this.profile?.enableGestures) {
            this.gestureHandler.handleTouch(event, () => {
              this.handleBackGesture()
            })
          }
        })
        .width('100%')
        .layoutWeight(1)

      if (this.renderFailureMessage) {
        Column({ space: 14 }) {
          Text((this.profile?.siteName || 'Web') + ' page needs to restart')
            .fontSize(18)
            .fontWeight(FontWeight.Bold)
            .fontColor('#1f2937')
          Text(this.renderFailureMessage)
            .fontSize(13)
            .fontColor('#6b7280')
            .textAlign(TextAlign.Center)
          Button('Retry')
            .onClick(() => {
              this.renderFailureMessage = ''
              this.reload()
            })
        }
        .width('100%')
        .height('100%')
        .padding(28)
        .justifyContent(FlexAlign.Center)
        .backgroundColor('#ffffff')
      }
    }
    .onSizeChange((_, newValue) => {
      this.webContainerWidth = typeof newValue.width === 'number' ? newValue.width : 0
      this.gestureHandler.setWebContainerWidth(this.webContainerWidth)
    })
    .width('100%')
    .layoutWeight(1)
  }

  onBackPress(): boolean {
    return this.performBackNavigation(false)
  }

  private performBackNavigation(fromLeftEdge: boolean): boolean {
    this.ensureNavigation()
    if (!this.navigation) {
      return true
    }

    // Same-document navigation can change the URL without PageBegin/PageEnd.
    // Never exit based on the last load callback's URL.
    let pageUrl = ''
    try {
      pageUrl = this.controller.getUrl().trim()
    } catch (error) {
      console.warn('[WebContainer] current page URL unavailable for Back:', JSON.stringify(error))
    }
    if (pageUrl && this.navigation.isHomeUrl(pageUrl)) {
      if (fromLeftEdge) {
        console.info('[WebContainer] Left edge exits from confirmed home')
        this.onExitToDesktop()
      }
      return true
    }
    try {
      if (this.controller.accessBackward()) {
        console.info('[WebContainer] web backward')
        this.controller.backward()
        return true
      }
    } catch (error) {
      console.error('[WebContainer] accessBackward failed:', JSON.stringify(error))
    }

    // While the controller is attaching, a blank URL cannot confirm home or
    // a child. Consume Back without terminating the service.
    if (pageUrl && pageUrl !== 'about:blank') {
      console.info('[WebContainer] fallback to home')
      this.navigateHome()
    }
    return true
  }

  navigateToUrl(url: string): void {
    this.ensureNavigation()
    if (this.navigation) {
      this.currentUrl = this.navigation.normalizeUrl(url)
      this.navigation.safeLoadUrl(this.currentUrl)
      this.onUrlChange(this.currentUrl)
    }
  }

  navigateTo(link: SiteLink): void {
    this.ensureNavigation()
    if (this.navigation) {
      this.navigation.navigateTo(link)
      this.currentUrl = this.navigation.url
      this.onUrlChange(this.currentUrl)
    }
  }

  navigateHome(): void {
    this.ensureNavigation()
    if (this.navigation) {
      this.navigation.navigateHome()
      this.currentUrl = this.navigation.url
      this.onUrlChange(this.currentUrl)
    }
  }

  reload(): void {
    // The page may have navigated through source links or history without
    // updating NavigationController's stored URL. Refresh ArkWeb's actual page.
    try {
      this.controller.refresh()
    } catch (error) {
      console.error('[WebContainer] reload failed:', JSON.stringify(error))
    }
  }

  executeTranslation(targetLang: string, bootstrapScript: string = ''): void {
    if (bootstrapScript) {
      this.activeTranslateScript = bootstrapScript
    }
    this.translationRequested = true
    this.applyTranslationToDocument(targetLang)
  }

  private applyPurificationToDocument(afterPageEnd: boolean = false): void {
    const documentRevision = this.translationDocument
    if (!this.purifyScript) {
      return
    }
    if (afterPageEnd) {
      if (this.purifyPageEndDocument === documentRevision) {
        return
      }
      this.purifyPageEndDocument = documentRevision
    }
    if (this.purifyInFlightDocument === documentRevision) {
      if (afterPageEnd) {
        this.purifyPendingPageEndDocument = documentRevision
      }
      return
    }
    this.purifyInFlightDocument = documentRevision
    this.controller.runJavaScript(this.purifyScript).then((result: string) => {
      const state = this.decodeJavaScriptString(result)
      if (documentRevision === this.translationDocument &&
        (state === 'prepared' || state === 'excluded-afisha-document')) {
        this.purifyInjectedDocument = documentRevision
      }
      this.finishPurificationAttempt(documentRevision)
    }).catch((error: Error) => {
      this.finishPurificationAttempt(documentRevision)
      console.error('[WebContainer] purify script error:', error.message)
    })
  }

  private finishPurificationAttempt(documentRevision: number): void {
    if (this.purifyInFlightDocument === documentRevision) {
      this.purifyInFlightDocument = -1
    }
    if (documentRevision === this.translationDocument &&
      this.purifyPendingPageEndDocument === documentRevision) {
      this.purifyPendingPageEndDocument = -1
      this.applyPurificationToDocument()
    }
  }

  private applyTranslationToDocument(targetLang: string = ''): void {
    if (!this.translationRequested) {
      return
    }
    const bootstrap = this.activeTranslateScript || this.translateScript
    if (!bootstrap) {
      return
    }
    const documentRevision = this.translationDocument
    const command = ++this.translationCommandGeneration
    const encodedLanguage = JSON.stringify(targetLang ||
      this.profile?.translation?.targetLanguage || 'chinese_simplified')
    // Reserve this document before scheduling bootstrap. A queued command may
    // not activate a replacement document or undo a newer source-language choice.
    this.controller.runJavaScript(`
      (function() {
        if ((window.__arkNativeTranslationCommand || 0) > ${command}) return 'superseded';
        window.__arkNativeTranslationCommand = ${command};
        return 'reserved';
      })();
    `).then(() => {
      if (!this.translationRequested || documentRevision !== this.translationDocument ||
        command !== this.translationCommandGeneration) {
        return
      }
      return this.controller.runJavaScript(`
        (function() {
          if (window.__arkNativeTranslationCommand !== ${command}) return 'superseded';
          window.__arkAfishaHostDocument = ${documentRevision};
          ${bootstrap}
          if (window.__arkNativeTranslationCommand !== ${command}) return 'superseded';
          return window.__arkApplyTranslation ? window.__arkApplyTranslation(${encodedLanguage}) : 'missing';
        })();
      `).then((result: string) => {
        if (this.translationRequested && documentRevision === this.translationDocument &&
          command === this.translationCommandGeneration) {
          this.translationInjectedDocument = documentRevision
          console.info('[WebContainer] SDK translation state:', result)
        }
      })
    }).catch((error: Error) => {
      console.error('[WebContainer] translation inject failed:', error.message)
    })
  }

  resetTranslation(sourceLang: string): void {
    this.translationRequested = false
    const command = ++this.translationCommandGeneration
    this.onTranslationUnavailable(false)
    this.translationInjectedDocument = -1
    this.isolatedTranslationRefreshGeneration += 1
    this.isolatedTranslationQueue = []
    this.isolatedTranslationRunning = false
    const encodedSource = JSON.stringify(sourceLang || 'auto')
    this.controller.runJavaScript(
      `
      (function() {
        if ((window.__arkNativeTranslationCommand || 0) > ${command}) return 'superseded';
        window.__arkNativeTranslationCommand = ${command};
        if (window.__arkTranslationSdk && window.__arkTranslationSdk.disable) {
          return window.__arkTranslationSdk.disable();
        }
        if (window.__arkApplyTranslation) {
          return window.__arkApplyTranslation(${encodedSource});
        }
        if (window.translate && typeof window.translate.reset === 'function') {
          window.translate.reset();
          return 'legacy-reset';
        }
        return 'missing';
      })()
      `
    ).then((result: string) => {
      console.info('[WebContainer] translation reset result:', result)
    }).catch((error: Error) => {
      console.error('[WebContainer] resetTranslation error:', error.message)
    })
  }

  private decodeJavaScriptString(raw: string): string {
    try {
      return JSON.parse(raw) as string
    } catch (error) {
      return raw
    }
  }

  private decodeJavaScriptJson<T>(raw: string): T {
    const decoded = this.decodeJavaScriptString(raw)
    return JSON.parse(decoded) as T
  }

  private startIsolatedTranslation(): void {
    if (!this.isIsolatedTranslationEnabled() || this.isolatedTranslationRunning) {
      return
    }
    const cooldownRemaining = this.isolatedTranslationUnavailableUntil - Date.now()
    if (cooldownRemaining > 0) {
      this.scheduleIsolatedTranslationRefresh(cooldownRemaining)
      return
    }
    if (!this.translationWorkerAttached) {
      console.warn('[WebContainer] isolated translation worker is not attached')
      return
    }
    const batchSize = this.getIsolatedTranslationBatchSize()
    this.controller.runJavaScript(`
      window.__arkCollectIsolatedTranslationBatch ?
        window.__arkCollectIsolatedTranslationBatch(${batchSize}) :
        JSON.stringify({ items: [] })
    `).then((raw: string) => {
      const batch = this.decodeJavaScriptJson<IsolatedTranslationBatch>(raw)
      if (!batch.items || batch.items.length === 0) {
        this.scheduleIsolatedTranslationRefresh()
        return
      }
      this.isolatedTranslationRunning = true
      this.isolatedTranslationBatchAttempt = 0
      this.isolatedTranslationQueue = batch.items.map((item: IsolatedTranslationItem) => {
        item.attempts = 0
        return item
      })
      if (!this.translationWorkerOriginReady) {
        this.translationWorkerController.loadUrl('https://translate.googleapis.com/')
        return
      }
      this.translateIsolatedBatch()
    }).catch((error: Error) => {
      console.error('[WebContainer] isolated translation collect failed:', error.message)
    })
  }

  private translateIsolatedBatch(): void {
    if (!this.isolatedTranslationRunning || !this.translationWorkerOriginReady ||
      this.isolatedTranslationQueue.length === 0) {
      return
    }
    this.isolatedTranslationPollAttempt = 0
    const items = JSON.stringify(this.isolatedTranslationQueue)
    const concurrency = this.getIsolatedTranslationConcurrency()
    const sourceLanguage = encodeURIComponent(this.profile?.translation?.sourceLanguage || 'auto')
    const targetLanguage = encodeURIComponent(this.resolveIsolatedTargetLanguage())
    this.translationWorkerController.runJavaScript(`
      (function() {
        window.__arkIsolatedTranslationResult = 'pending';
        var items = ${items};
        var nextIndex = 0;
        var results = new Array(items.length);
        async function translateOne(item, index) {
          try {
            var response = await fetch(
              '/translate_a/single?client=gtx&sl=${sourceLanguage}&tl=${targetLanguage}&dt=t&q=' +
              encodeURIComponent(item.text)
            );
            var payload = await response.json();
            var translated = '';
            if (payload && payload[0]) {
              translated = payload[0].map(function(part) {
                return part && part[0] ? part[0] : '';
              }).join('');
            }
            results[index] = {
              id: item.id,
              status: response.status,
              translated: translated
            };
          } catch (error) {
            results[index] = { id: item.id, error: String(error) };
          }
        }
        async function worker() {
          while (nextIndex < items.length) {
            var index = nextIndex++;
            await translateOne(items[index], index);
          }
        }
        var workers = [];
        for (var i = 0; i < Math.min(${concurrency}, items.length); i++) {
          workers.push(worker());
        }
        Promise.all(workers).then(function() {
          window.__arkIsolatedTranslationResult =
            JSON.stringify({ items: results });
        }).catch(function(error) {
          window.__arkIsolatedTranslationResult =
            JSON.stringify({ items: [], error: String(error) });
        });
        return 'started';
      })()
    `).then(() => {
      setTimeout(() => this.pollIsolatedTranslationResult(), 250)
    }).catch((error: Error) => {
      console.warn('[WebContainer] isolated translation batch start failed:', error.message)
      this.finishIsolatedTranslationBatch([])
    })
  }

  private pollIsolatedTranslationResult(): void {
    this.isolatedTranslationPollAttempt += 1
    this.translationWorkerController.runJavaScript(
      `window.__arkIsolatedTranslationResult || 'missing'`
    ).then((raw: string) => {
      const value = this.decodeJavaScriptString(raw)
      if ((value === 'pending' || value === 'missing') &&
        this.isolatedTranslationPollAttempt < 24) {
        setTimeout(() => this.pollIsolatedTranslationResult(), 250)
        return
      }
      if (value === 'pending' || value === 'missing') {
        this.finishIsolatedTranslationBatch([])
        return
      }
      const result = JSON.parse(value) as IsolatedTranslationBatchResult
      this.finishIsolatedTranslationBatch(result.items || [])
    }).catch((error: Error) => {
      console.warn('[WebContainer] isolated translation poll failed:', error.message)
      this.finishIsolatedTranslationBatch([])
    })
  }

  private finishIsolatedTranslationBatch(results: IsolatedTranslationResult[]): void {
    const translatedResults = results.filter((result: IsolatedTranslationResult) =>
    result.status === 200 && !!result.translated && !!result.id)
    const translatedIds = new Set<string>()
    translatedResults.forEach((result: IsolatedTranslationResult) => {
      translatedIds.add(result.id || '')
    })
    const failedItems = this.isolatedTranslationQueue.filter((item: IsolatedTranslationItem) =>
    !translatedIds.has(item.id))
    const payload = JSON.stringify(translatedResults)
    this.controller.runJavaScript(`
      (function() {
        if (!window.__arkApplyIsolatedTranslation) return 0;
        var results = ${payload};
        var changed = 0;
        results.forEach(function(result) {
          changed += window.__arkApplyIsolatedTranslation(
            result.id, result.translated, 'google-webview'
          ) || 0;
        });
        return changed;
      })()
    `).catch((error: Error) => {
      console.warn('[WebContainer] isolated translation batch apply failed:', error.message)
    }).finally(() => {
      if (translatedResults.length > 0) {
        this.isolatedTranslationConsecutiveFailures = 0
      }
      this.isolatedTranslationBatchAttempt += 1
      if (failedItems.length > 0 &&
        this.isolatedTranslationBatchAttempt < this.getIsolatedTranslationRetryLimit()) {
        this.isolatedTranslationQueue = failedItems
        this.translateIsolatedBatch()
        return
      }
      failedItems.forEach((item: IsolatedTranslationItem) => {
        this.releaseIsolatedTranslationTarget(item.id)
      })
      if (translatedResults.length === 0 && failedItems.length > 0) {
        this.isolatedTranslationConsecutiveFailures += 1
      }
      this.isolatedTranslationQueue = []
      this.isolatedTranslationRunning = false
      if (this.isolatedTranslationConsecutiveFailures >= 3) {
        this.openIsolatedTranslationCooldown()
        return
      }
      console.info('[WebContainer] isolated translation batch completed:',
        translatedResults.length, 'changed')
      this.scheduleIsolatedTranslationRefresh(180)
    })
  }

  private releaseIsolatedTranslationTarget(id: string): void {
    const encodedId = JSON.stringify(id)
    this.controller.runJavaScript(`
      window.__arkReleaseIsolatedTranslation ?
        window.__arkReleaseIsolatedTranslation(${encodedId}) : 0
    `).catch((error: Error) => {
      console.warn('[WebContainer] isolated translation release failed:', error.message)
    })
  }

  private openIsolatedTranslationCooldown(): void {
    this.isolatedTranslationUnavailableUntil =
      Date.now() + this.getIsolatedTranslationFailureCooldownMs()
    this.isolatedTranslationConsecutiveFailures = 0
    this.isolatedTranslationQueue.forEach((item: IsolatedTranslationItem) => {
      this.releaseIsolatedTranslationTarget(item.id)
    })
    this.isolatedTranslationQueue = []
    this.isolatedTranslationRunning = false
    console.warn('[WebContainer] isolated translation provider cooling down')
    this.scheduleIsolatedTranslationRefresh(this.getIsolatedTranslationFailureCooldownMs())
  }

  private scheduleIsolatedTranslationRefresh(delayMs: number = 0): void {
    // The parent toggles translation and calls executeTranslation in the same
    // callback. ArkUI may update this @Prop after that call, so create the
    // timer from the explicit request and validate the Prop when it fires.
    if (!this.isIsolatedTranslationEnabled()) {
      return
    }
    const refreshDelay = delayMs > 0 ? delayMs : this.getIsolatedTranslationRefreshMs()
    const generation = ++this.isolatedTranslationRefreshGeneration
    setTimeout(() => {
      if (generation !== this.isolatedTranslationRefreshGeneration ||
        !this.isTranslationEnabled) {
        return
      }
      this.startIsolatedTranslation()
    }, refreshDelay)
  }

  private isIsolatedTranslationEnabled(): boolean {
    return this.profile?.translation?.isolatedWebViewFallback === true
  }

  private getIsolatedTranslationBatchSize(): number {
    return Math.max(1, Math.min(
      this.profile?.translation?.isolatedBatchSize || ISOLATED_TRANSLATION_BATCH_SIZE,
      40
    ))
  }

  private getIsolatedTranslationConcurrency(): number {
    return Math.max(1, Math.min(
      this.profile?.translation?.isolatedConcurrency || 4,
      8
    ))
  }

  private getIsolatedTranslationRefreshMs(): number {
    return Math.max(300,
      this.profile?.translation?.isolatedRefreshMs || ISOLATED_TRANSLATION_REFRESH_MS)
  }

  private getIsolatedTranslationRetryLimit(): number {
    return Math.max(1, Math.min(
      this.profile?.translation?.isolatedRetryLimit || ISOLATED_TRANSLATION_RETRY_LIMIT,
      4
    ))
  }

  private getIsolatedTranslationFailureCooldownMs(): number {
    return Math.max(5000, Math.min(
      this.profile?.translation?.isolatedFailureCooldownMs ||
        ISOLATED_TRANSLATION_FAILURE_COOLDOWN_MS,
      300000
    ))
  }

  private resolveIsolatedTargetLanguage(): string {
    const target = this.profile?.translation?.targetLanguage || 'chinese_simplified'
    if (target === 'chinese_simplified' || target === 'zh') {
      return 'zh-CN'
    }
    return target
  }

  goBack(): boolean {
    return this.onBackPress()
  }

  isHome(): boolean {
    this.ensureNavigation()
    if (this.navigation) {
      return this.navigation.isHome()
    }
    return true
  }

  getUrl(): string {
    return this.currentUrl
  }

  private repairUrlIfNeeded(url: string): boolean {
    this.ensureNavigation()
    if (!this.navigation) {
      return false
    }
    const normalizedUrl = this.navigation.normalizeUrl(url)
    if (normalizedUrl === url) {
      return false
    }
    console.warn('[WebContainer] repaired url:' + url + '=>' + normalizedUrl)
    this.currentUrl = normalizedUrl
    try {
      this.controller.loadUrl(normalizedUrl)
    } catch (error) {
      console.error('[WebContainer] loadUrl failed:', JSON.stringify(error))
    }
    return true
  }

  private handleExternalScheme(url: string): boolean {
    try {
      const hostContext = this.getUIContext().getHostContext() as common.UIAbilityContext | undefined
      return ExternalSchemeHandler.open(url, hostContext, 'WebContainer')
    } catch (error) {
      console.warn('[WebContainer] external scheme context failed:', JSON.stringify(error))
      return ExternalSchemeHandler.open(url, undefined, 'WebContainer')
    }
  }

  private handleBackGesture(): void {
    console.info('[WebContainer] left-edge back gesture triggered')
    this.performBackNavigation(true)
  }

  private handleNativeVerticalScroll(event: TouchEvent): void {
    const touch: TouchObject | undefined = event.touches.length > 0
      ? event.touches[0]
      : (event.changedTouches.length > 0 ? event.changedTouches[0] : undefined)

    if (!touch) {
      return
    }

    if (event.type === TouchType.Down) {
      this.verticalTouchActive = true
      this.verticalTouchStartX = touch.windowX
      this.verticalTouchStartY = touch.windowY
      this.verticalTouchLastY = touch.windowY
      return
    }

    if (event.type === TouchType.Move && this.verticalTouchActive) {
      const deltaX = touch.windowX - this.verticalTouchStartX
      const deltaYFromStart = touch.windowY - this.verticalTouchStartY
      if (Math.abs(deltaYFromStart) <= 8 || Math.abs(deltaX) > Math.abs(deltaYFromStart) * 1.2) {
        return
      }
      const scrollDelta = this.verticalTouchLastY - touch.windowY
      this.verticalTouchLastY = touch.windowY
      if (Math.abs(scrollDelta) <= 1) {
        return
      }
      this.controller.runJavaScript(`
        (function() {
          if (window.__arkScrollBy) {
            return window.__arkScrollBy(${scrollDelta});
          }
          window.scrollBy(0, ${scrollDelta});
          return window.scrollY || 0;
        })()
      `).catch(() => {
      })
      return
    }

    if (event.type === TouchType.Up || event.type === TouchType.Cancel) {
      this.verticalTouchActive = false
      this.verticalTouchStartX = 0
      this.verticalTouchStartY = 0
      this.verticalTouchLastY = 0
    }
  }
}
