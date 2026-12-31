import { SiteProfile, SiteLink } from '../../types'

@Component
export struct Toolbar {
  profile: SiteProfile = {} as SiteProfile
  @Prop isTranslationEnabled: boolean = false
  onTranslationToggle: () => void = () => {}
  onHome: () => void = () => {}
  onRefresh: () => void = () => {}
  webContainerWidth: number = 0

  build() {
    Row() {
      Row({ space: this.profile?.toolbar?.groupSpacing || 9 }) {
        if (this.profile?.enableTranslation === true) {
          this.TranslationButton()
        }
        if (this.profile?.toolbar?.showHome) {
          this.HomeButton()
        }
        if (this.profile?.toolbar?.showRefresh) {
          this.RefreshButton()
        }
      }
      .layoutWeight(1)
      .height('100%')
      .padding({ left: 12 })
      .alignItems(VerticalAlign.Center)
      .justifyContent(FlexAlign.Start)

      Row() {
        Text(this.profile?.toolbar?.title || this.profile?.siteName || '')
          .fontSize(16)
          .lineHeight(this.profile?.toolbar?.titleLineHeight || 24)
          .fontColor('#111111')
          .fontWeight(FontWeight.Medium)
          .textAlign(TextAlign.Center)
          .maxLines(1)
      }
      .layoutWeight(2)
      .height('100%')
      .justifyContent(FlexAlign.Center)
      .alignItems(VerticalAlign.Center)

      Blank()
        .layoutWeight(1)
    }
    .width('100%')
    .height(this.profile?.toolbar?.height || 50)
    .backgroundColor('#ffffff')
    .alignItems(VerticalAlign.Center)
  }

  @Builder
  private TranslationButton() {
    Stack({ alignContent: Alignment.Center }) {
      Image(this.isTranslationEnabled ? $r('app.media.toolbar_translate_active') : $r('app.media.toolbar_translate'))
        .width(this.profile?.toolbar?.iconSize || 17)
        .height(this.profile?.toolbar?.iconSize || 17)
        .objectFit(ImageFit.Contain)
    }
    .width(this.profile?.toolbar?.slotSize || 20)
    .height(this.profile?.toolbar?.slotSize || 20)
    .backgroundColor(Color.Transparent)
    .accessibilityText((this.profile?.siteName || 'Web') +
      (this.isTranslationEnabled ? ' translation enabled' : ' translation disabled'))
    .onClick(() => {
      this.onTranslationToggle()
    })
  }

  @Builder
  private HomeButton() {
    Stack({ alignContent: Alignment.Center }) {
      Image($r('app.media.toolbar_home'))
        .width(this.profile?.toolbar?.iconSize || 17)
        .height(this.profile?.toolbar?.iconSize || 17)
        .objectFit(ImageFit.Contain)
    }
    .width(this.profile?.toolbar?.slotSize || 20)
    .height(this.profile?.toolbar?.slotSize || 20)
    .backgroundColor(Color.Transparent)
    .accessibilityText((this.profile?.siteName || 'Web') + ' home')
    .onClick(() => {
      this.onHome()
    })
  }

  @Builder
  private RefreshButton() {
    Stack({ alignContent: Alignment.Center }) {
      Image($r('app.media.toolbar_refresh'))
        .width(this.profile?.toolbar?.iconSize || 17)
        .height(this.profile?.toolbar?.iconSize || 17)
        .objectFit(ImageFit.Contain)
    }
    .width(this.profile?.toolbar?.slotSize || 20)
    .height(this.profile?.toolbar?.slotSize || 20)
    .backgroundColor(Color.Transparent)
    .accessibilityText((this.profile?.siteName || 'Web') + ' refresh')
    .onClick(() => {
      this.onRefresh()
    })
  }
}