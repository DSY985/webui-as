import { FormExtensionAbility, formBindingData } from '@kit.FormKit'

export default class ServiceEntryFormAbility extends FormExtensionAbility {
  onAddForm(): formBindingData.FormBindingData {
    return formBindingData.createFormBindingData({})
  }
}
