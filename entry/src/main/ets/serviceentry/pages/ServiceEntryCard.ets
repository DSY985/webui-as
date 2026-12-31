@Entry
@Component
struct ServiceEntryCard {
  build() {
    FormLink({ action: 'router', moduleName: 'entry', abilityName: 'EntryAbility' }) {
      Column({ space: 10 }) {
        Image($r('app.media.icon'))
          .width(52)
          .height(52)
          .objectFit(ImageFit.Contain)
        Text($r('app.string.EntryAbility_label'))
          .fontSize(16)
          .fontWeight(FontWeight.Medium)
          .fontColor($r('sys.color.font'))
          .textAlign(TextAlign.Center)
          .maxLines(2)
          .textOverflow({ overflow: TextOverflow.Ellipsis })
      }
      .width('100%')
      .height('100%')
      .padding(10)
      .justifyContent(FlexAlign.Center)
      .backgroundColor($r('sys.color.comp_background_primary'))
    }
    .width('100%')
    .height('100%')
  }
}
