export class GestureHandler {
  private readonly backGestureHotZoneWidth: number = 8
  private readonly backGestureTriggerDistance: number = 56
  private readonly backGestureAxisRatio: number = 1.5
  private webContainerWidth: number = 0
  private edgeTouchId: number = -1
  private edgeTouchStartX: number = 0
  private edgeTouchStartY: number = 0

  setWebContainerWidth(width: number): void {
    const validWidth = Number.isFinite(width) && width > 0 ? width : 0
    if (this.webContainerWidth !== validWidth) {
      this.edgeTouchId = -1
      this.webContainerWidth = validWidth
    }
  }

  private begin(event: TouchEvent): void {
    this.edgeTouchId = -1
    if (event.touches.length !== 1 || this.webContainerWidth <= 0) return

    const touch = event.touches[0]
    // Both coordinates must agree that this Down started at the left edge.
    if (!Number.isFinite(touch.windowX) || !Number.isFinite(touch.x) || !Number.isFinite(touch.windowY) ||
      touch.windowX < 0 || touch.windowX > this.backGestureHotZoneWidth ||
      touch.x < 0 || touch.x > this.backGestureHotZoneWidth) return

    this.edgeTouchId = touch.id
    this.edgeTouchStartX = touch.windowX
    this.edgeTouchStartY = touch.windowY
  }

  handleTouchIntercept(event: TouchEvent): HitTestMode {
    if (event.type === TouchType.Down) this.begin(event)
    if (event.type === TouchType.Cancel || event.touches.length > 1) this.edgeTouchId = -1
    // Leave hit testing and webpage scrolling to ArkWeb.
    return HitTestMode.Transparent
  }

  handleTouch(event: TouchEvent, onBack: () => void): void {
    if (event.type === TouchType.Down) {
      this.begin(event)
      return
    }
    if (event.type === TouchType.Cancel || event.touches.length > 1) {
      this.edgeTouchId = -1
      return
    }
    if (this.edgeTouchId < 0 || (event.type !== TouchType.Move && event.type !== TouchType.Up)) return

    const touch = event.type === TouchType.Up
      ? event.changedTouches.find((point: TouchObject) => point.id === this.edgeTouchId)
      : event.touches.find((point: TouchObject) => point.id === this.edgeTouchId)
    if (!touch || !Number.isFinite(touch.windowX) || !Number.isFinite(touch.windowY)) {
      this.edgeTouchId = -1
      return
    }

    const distance = touch.windowX - this.edgeTouchStartX
    const verticalDistance = Math.abs(touch.windowY - this.edgeTouchStartY)
    if (distance < -8 || (verticalDistance > 12 && verticalDistance >= Math.abs(distance))) {
      this.edgeTouchId = -1
      return
    }
    if (event.type === TouchType.Up) {
      this.edgeTouchId = -1
      if (distance >= this.backGestureTriggerDistance && distance > verticalDistance * this.backGestureAxisRatio) {
        onBack()
      }
    }
  }
}
