import { common } from '@kit.AbilityKit'
import { util } from '@kit.ArkTS'

export class ResourceUtils {
  /**
   * @throws
   */
  static async readRawFile(context: common.UIAbilityContext, path: string): Promise<string> {
    const arr: Uint8Array = await context.resourceManager.getRawFileContent(path)
    const textDecoder = util.TextDecoder.create('utf-8', { ignoreBOM: true })
    return textDecoder.decodeToString(arr, { stream: false })
  }
}