import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { expandCatalog, normalizeTarget, validateCatalog, validateTarget } from '../frontend/src/domain/catalog.js'

const catalog = validateCatalog(JSON.parse(readFileSync(new URL('../config/menu_catalog_lunch.json', import.meta.url), 'utf8')))

test('ポテトのサイズが違っても同じ量なら同じ条件になる', () => {
  const normalize = target => normalizeTarget(target, catalog)
  assert.deepEqual(normalize({ ポテトS: 1 }), { 'ポテト(g)': 80 })
  assert.deepEqual(normalize({ ポテトS: 2 }), normalize({ ポテトL: 1 }))
  assert.deepEqual(normalize({ ポテトS: 1, ポテトL: 2 }), normalize({ BOXポテト: 1 }))
})

test('注文個数の上限は換算前の個数に適用する', () => {
  assert.doesNotThrow(() => validateTarget({ BOXポテト: 999, ポテトL: 1 }, catalog))
  assert.throws(() => validateTarget({ BOXポテト: 999, ポテトL: 2 }, catalog), /合計数量/)
})

test('セットのポテトは合計量と実際に選んだサイズの両方を保持する', () => {
  const groups = [{ choose_count: 2, options: [{ name: 'ポテトS', price_delta: 0 }, { name: 'ポテトL', price_delta: 200 }] }]
  const entries = expandCatalog({ ...catalog, menus: [{ ...catalog.menus[0], groups }] })
  assert.deepEqual(entries.map(entry => [entry.items['ポテト(g)'], entry.orderItems]), [
    [160, { ポテトS: 2 }],
    [240, { ポテトS: 1, ポテトL: 1 }],
    [320, { ポテトL: 2 }],
  ])
})
