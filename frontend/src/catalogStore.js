import lunch from '../../config/menu_catalog_lunch.json'
import dinner from '../../config/menu_catalog_dinner.json'
import { validateCatalog } from './domain/catalog.js'

const CATALOG_STORAGE_KEY = 'kfc-optimizer-catalog-v3'
const PRESET_STORAGE_KEY = 'kfc-optimizer-presets-v1'
const ACTIVE_KEY = 'kfc-optimizer-active-preset'
const periods = [
  { id: 'lunch', name: 'ランチ', catalog: lunch },
  { id: 'dinner', name: 'ディナー', catalog: dinner },
]

export function periodOf(catalog) {
  return periods.find(period => period.id === catalog.meal_period)?.id
}

function storageKey(period) {
  return period ? CATALOG_STORAGE_KEY + '-' + period : CATALOG_STORAGE_KEY
}

export function initialPresetId(presets) {
  try {
    const selected = localStorage.getItem(ACTIVE_KEY)
    if (presets.some(preset => preset.id === selected)) return selected
  } catch {
    // Storage may be unavailable in private browsing.
  }
  return 'default-lunch'
}

export function rememberPreset(id) {
  try {
    localStorage.setItem(ACTIVE_KEY, id)
  } catch {
    // The selected catalog is still usable for this session.
  }
}

export function saveCatalog(input) {
  const catalog = validateCatalog(input)
  const period = periodOf(catalog)
  localStorage.setItem(storageKey(period), JSON.stringify(catalog))
  return period ? 'edited-' + period : 'current'
}

export function resetCatalog(catalog) {
  const period = periodOf(catalog)
  localStorage.removeItem(storageKey(period))
  return 'default-' + (period || 'lunch')
}

export function loadPresets() {
  const defaults = periods.map(({ id, name, catalog }) => ({
    id: 'default-' + id, name, builtIn: true, catalog: validateCatalog(catalog),
  }))
  // Keep local changes separate from the published menus and from older device data.
  for (const { id, name } of [...periods, { id: null, name: '端末のメニュー' }]) {
    try {
      const saved = localStorage.getItem(storageKey(id))
      if (saved) defaults.push({
        id: id ? 'edited-' + id : 'current', name: id ? name + '（編集版）' : name,
        local: true, catalog: validateCatalog(JSON.parse(saved)),
      })
    } catch {
      // One unreadable copy should not hide the other menus.
    }
  }
  try {
    const stored = JSON.parse(localStorage.getItem(PRESET_STORAGE_KEY) || '[]')
    if (!Array.isArray(stored)) return defaults
    const custom = stored.map(preset => ({
      id: String(preset.id),
      name: String(preset.name).trim(),
      builtIn: false,
      catalog: validateCatalog(preset.catalog),
    })).filter(preset => preset.name)
    return [...defaults, ...custom]
  } catch {
    return defaults
  }
}

export function savePreset(name, input, existingId = null) {
  const presetName = String(name).trim()
  if (!presetName) throw new Error('プリセット名を入力してください')
  const catalog = validateCatalog(input)
  const custom = loadPresets().filter(preset => !preset.builtIn && !preset.local && preset.id !== existingId).map(preset => ({ id: preset.id, name: preset.name, catalog: preset.catalog }))
  const preset = { id: existingId || `preset-${Date.now()}`, name: presetName, catalog }
  const next = [...custom.filter(item => item.name !== presetName), preset]
  localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(next))
  return { ...preset, builtIn: false }
}

export function deletePreset(id) {
  const next = loadPresets().filter(preset => !preset.builtIn && !preset.local && preset.id !== id).map(preset => ({ id: preset.id, name: preset.name, catalog: preset.catalog }))
  localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(next))
}
