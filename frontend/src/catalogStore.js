import lunch from '../../config/menu_catalog_lunch.json'
import dinner from '../../config/menu_catalog_dinner.json'
import { createCatalogStore } from './catalogStorage.js'

export const {
  periodOf, editSlotOf, initialPresetId, rememberPreset,
  saveCatalog, resetCatalog, loadPresets, savePreset, deletePreset,
} = createCatalogStore([
  { id: 'lunch', name: 'ランチ', catalog: lunch },
  { id: 'dinner', name: 'ディナー', catalog: dinner },
])
