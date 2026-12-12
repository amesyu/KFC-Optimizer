import { validateCatalog } from './domain/catalog.js'

const CATALOG_STORAGE_KEY = 'kfc-optimizer-catalog-v3'
const PRESET_STORAGE_KEY = 'kfc-optimizer-presets-v1'
const ACTIVE_KEY = 'kfc-optimizer-active-preset'
// 上書き・削除の直前の値を1世代だけ残す。読み込めないデータは別のキーに退避して消さない。
const BACKUP_SUFFIX = '-backup'
const UNREADABLE_SUFFIX = '-unreadable-'

/**
 * 端末に保存するカタログとプリセットの管理。
 * periods は時間帯ごとの公開カタログ、getStorage は localStorage 互換のオブジェクトを返す関数。
 */
export function createCatalogStore(periods, getStorage = () => globalThis.localStorage) {
  function periodOf(catalog) {
    return periods.find(period => period.id === catalog.meal_period)?.id
  }

  function storageKey(period) {
    return period ? CATALOG_STORAGE_KEY + '-' + period : CATALOG_STORAGE_KEY
  }

  /** 編集したカタログの保存先。時間帯ごとに1つ、時間帯のないカタログは「端末のメニュー」。 */
  function editSlotOf(catalog) {
    const period = periods.find(entry => entry.id === periodOf(catalog))
    return period
      ? { id: 'edited-' + period.id, name: period.name + '（編集版）', key: storageKey(period.id) }
      : { id: 'current', name: '端末のメニュー', key: storageKey(null) }
  }

  const slots = [...periods.map(period => editSlotOf({ meal_period: period.id })), editSlotOf({})]

  function isReadableCatalog(raw) {
    try {
      validateCatalog(JSON.parse(raw))
      return true
    } catch {
      return false
    }
  }

  function isReadablePresetList(raw) {
    try {
      return Array.isArray(JSON.parse(raw))
    } catch {
      return false
    }
  }

  function writeWithBackup(key, value, readable) {
    const previous = getStorage().getItem(key)
    if (previous !== null && previous !== value) {
      if (!readable(previous)) {
        // 読み込めないデータは自動で消さず、日時付きのキーに残す。退避できなければ保存しない。
        try {
          getStorage().setItem(key + UNREADABLE_SUFFIX + Date.now(), previous)
        } catch {
          throw new Error('読み込めない保存データを退避できなかったため、保存を中止しました。端末の空き容量を確認してください。')
        }
      }
      try {
        getStorage().setItem(key + BACKUP_SUFFIX, previous)
      } catch {
        // バックアップは補助的なものなので、容量不足でも本体の保存は続ける。
      }
    }
    if (value === null) getStorage().removeItem(key)
    else getStorage().setItem(key, value)
  }

  function initialPresetId(presets) {
    try {
      const selected = getStorage().getItem(ACTIVE_KEY)
      if (presets.some(preset => preset.id === selected && !preset.broken)) return selected
    } catch {
      // Storage may be unavailable in private browsing.
    }
    return 'default-lunch'
  }

  function rememberPreset(id) {
    try {
      getStorage().setItem(ACTIVE_KEY, id)
    } catch {
      // The selected catalog is still usable for this session.
    }
  }

  function saveCatalog(input) {
    const catalog = validateCatalog(input)
    const slot = editSlotOf(catalog)
    writeWithBackup(slot.key, JSON.stringify(catalog), isReadableCatalog)
    return slot.id
  }

  function resetCatalog(catalog) {
    const slot = editSlotOf(catalog)
    writeWithBackup(slot.key, null, isReadableCatalog)
    return 'default-' + (periodOf(catalog) || 'lunch')
  }

  function presetId(entry, index) {
    return entry && typeof entry === 'object' && entry.id != null ? String(entry.id) : `invalid-${index}`
  }

  function readStoredPresets() {
    const raw = getStorage().getItem(PRESET_STORAGE_KEY)
    if (raw === null) return { raw, list: [] }
    try {
      const list = JSON.parse(raw)
      return { raw, list: Array.isArray(list) ? list : null }
    } catch {
      return { raw, list: null }
    }
  }

  function writeStoredPresets(list) {
    writeWithBackup(PRESET_STORAGE_KEY, JSON.stringify(list), isReadablePresetList)
  }

  /**
   * 読み込めたプリセットに加え、読み込めなかったものも broken: true として返す。
   * 壊れたデータは選択肢には出さないが、管理画面で確認・書き出し・削除できるようにする。
   */
  function loadPresets() {
    const presets = periods.map(({ id, name, catalog }) => ({
      id: 'default-' + id, name, builtIn: true, catalog: validateCatalog(catalog),
    }))
    // Keep local changes separate from the published menus and from older device data.
    for (const slot of slots) {
      let saved = null
      try {
        saved = getStorage().getItem(slot.key)
        if (saved) presets.push({ id: slot.id, name: slot.name, local: true, catalog: validateCatalog(JSON.parse(saved)) })
      } catch (error) {
        // One unreadable copy should not hide the other menus.
        if (saved) presets.push({ id: slot.id, name: slot.name, local: true, broken: true, error: error.message, raw: saved })
      }
    }
    let stored
    try {
      stored = readStoredPresets()
    } catch {
      return presets
    }
    if (stored.list === null) {
      presets.push({ id: 'invalid-storage', name: '保存済みプリセット', broken: true, error: '保存データがJSONの配列として読み込めません', raw: stored.raw })
      return presets
    }
    // プリセットは1件ずつ検証し、壊れた1件が他のプリセットを巻き込まないようにする。
    stored.list.forEach((entry, index) => {
      const id = presetId(entry, index)
      const name = entry && typeof entry === 'object' && typeof entry.name === 'string' ? entry.name.trim() : ''
      try {
        if (!name) throw new Error('プリセット名がありません')
        presets.push({ id, name, builtIn: false, catalog: validateCatalog(entry.catalog) })
      } catch (error) {
        presets.push({ id, name: name || `名前のないプリセット（${index + 1}件目）`, builtIn: false, broken: true, error: error.message, raw: entry })
      }
    })
    return presets
  }

  function savePreset(name, input, existingId = null) {
    const presetName = String(name).trim()
    if (!presetName) throw new Error('プリセット名を入力してください')
    const catalog = validateCatalog(input)
    const { list } = readStoredPresets()
    // 読み込めないプリセットもそのまま残す。配列全体が読めない場合は writeWithBackup が退避する。
    const kept = (list || []).filter((entry, index) => presetId(entry, index) !== existingId)
    const preset = { id: existingId || `preset-${Date.now()}`, name: presetName, catalog }
    writeStoredPresets([...kept, preset])
    return { ...preset, builtIn: false }
  }

  function deletePreset(id) {
    const slot = slots.find(entry => entry.id === id)
    if (slot) {
      writeWithBackup(slot.key, null, isReadableCatalog)
      return
    }
    const { list } = readStoredPresets()
    writeStoredPresets((list || []).filter((entry, index) => presetId(entry, index) !== id))
  }

  return { periodOf, editSlotOf, initialPresetId, rememberPreset, saveCatalog, resetCatalog, loadPresets, savePreset, deletePreset }
}
