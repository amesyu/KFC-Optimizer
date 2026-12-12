import assert from 'node:assert/strict'
import test from 'node:test'
import { createCatalogStore } from '../frontend/src/catalogStorage.js'
import { setEnabled } from '../frontend/src/domain/admin.js'
import { memoryStorage, readCatalog } from './fixtures.mjs'

const PRESETS = 'kfc-optimizer-presets-v1'
const LUNCH = 'kfc-optimizer-catalog-v3-lunch'

function setup(initial) {
  const storage = memoryStorage(initial)
  const store = createCatalogStore([
    { id: 'lunch', name: 'ランチ', catalog: readCatalog('lunch') },
    { id: 'dinner', name: 'ディナー', catalog: readCatalog('dinner') },
  ], () => storage)
  return { storage, store }
}

const lunch = () => readCatalog('lunch')
const keysWith = (storage, text) => [...storage.data.keys()].filter(key => key.includes(text))

test('壊れたプリセットが1件あっても、他のプリセットは読み込める', () => {
  const stored = [
    { id: 'a', name: 'A', catalog: lunch() },
    { id: 'b', name: 'B', catalog: { items: 'broken' } },
  ]
  const { store } = setup({ [PRESETS]: JSON.stringify(stored) })
  const presets = store.loadPresets()
  assert.equal(presets.find(preset => preset.id === 'a').broken, undefined)
  const broken = presets.find(preset => preset.id === 'b')
  assert.equal(broken.broken, true)
  assert.ok(broken.error)
})

test('新しいプリセットを保存しても、壊れたプリセットは消さない', () => {
  const stored = [
    { id: 'a', name: 'A', catalog: lunch() },
    { id: 'b', name: 'B', catalog: { items: 'broken' } },
  ]
  const { storage, store } = setup({ [PRESETS]: JSON.stringify(stored) })
  store.savePreset('C', lunch())
  const saved = JSON.parse(storage.getItem(PRESETS))
  assert.deepEqual(saved.map(entry => entry.id).slice(0, 2), ['a', 'b'])
  assert.equal(saved[2].name, 'C')
  assert.deepEqual(JSON.parse(storage.getItem(PRESETS + '-backup')), stored)
  store.deletePreset('b')
  assert.deepEqual(JSON.parse(storage.getItem(PRESETS)).map(entry => entry.name), ['A', 'C'])
})

test('JSONとして読めないプリセット領域は、上書き前に別のキーへ退避する', () => {
  const { storage, store } = setup({ [PRESETS]: '{oops' })
  assert.equal(store.loadPresets().find(preset => preset.broken).id, 'invalid-storage')
  store.savePreset('C', lunch())
  assert.equal(JSON.parse(storage.getItem(PRESETS)).length, 1)
  const [quarantined] = keysWith(storage, '-unreadable-')
  assert.equal(storage.getItem(quarantined), '{oops')
})

test('標準版から編集すると既存の編集版と衝突することを検出でき、上書き時は前の内容を残す', () => {
  const { storage, store } = setup()
  const firstEdit = setEnabled(lunch(), 'ビスケット', false)
  assert.equal(store.saveCatalog(firstEdit), 'edited-lunch')
  const presets = store.loadPresets()
  // 標準ランチから再編集した場合の保存先は既存の編集版なので、管理画面は保存先の選択を求める。
  const slot = store.editSlotOf(lunch())
  assert.equal(slot.id, 'edited-lunch')
  assert.ok(presets.some(preset => preset.id === slot.id && !preset.broken))
  const secondEdit = setEnabled(lunch(), 'チョコパイ', false)
  store.saveCatalog(secondEdit)
  assert.deepEqual(JSON.parse(storage.getItem(LUNCH)).disabled_items, ['チョコパイ'])
  assert.deepEqual(JSON.parse(storage.getItem(LUNCH + '-backup')).disabled_items, ['ビスケット'])
})

test('読み込めない編集版は一覧に broken として残り、上書きしても退避される', () => {
  const { storage, store } = setup({ [LUNCH]: '{"items": 1}' })
  const broken = store.loadPresets().find(preset => preset.id === 'edited-lunch')
  assert.equal(broken.broken, true)
  store.saveCatalog(lunch())
  assert.equal(storage.getItem(keysWith(storage, LUNCH + '-unreadable-')[0]), '{"items": 1}')
  assert.equal(store.loadPresets().find(preset => preset.id === 'edited-lunch').broken, undefined)
})
