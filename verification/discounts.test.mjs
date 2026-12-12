import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { optimize } from '../frontend/src/application/optimize.js'
import { expandCatalog, validateCatalog } from '../frontend/src/domain/catalog.js'

const catalog = validateCatalog(JSON.parse(readFileSync(new URL('../config/menu_catalog_lunch.json', import.meta.url), 'utf8')))
const tag = 'パック・バーレル'
const isProvider = menu => menu.attributes.includes(tag)
const isDiscount = menu => menu.requires_any_attributes.includes(tag)

test('パックとバーレル全11種が対象で、限定商品は同じ商品2点で390円', () => {
  const providers = catalog.menus.filter(isProvider)
  assert.equal(providers.length, 11)
  assert.deepEqual(providers, catalog.menus.filter(menu => /パック|バーレル/.test(menu.name)))
  const discounts = expandCatalog(catalog).filter(isDiscount)
  assert.deepEqual(discounts.map(menu => menu.orderItems), [
    { ポテトS: 2 }, { チョコパイ: 2 }, { クリスピー: 2 }, { ビスケット: 2 }, { コールスローS: 2 },
  ])
  assert.equal(discounts[0].items['ポテト(g)'], 160)
  for (const menu of discounts) {
    assert.equal(menu.price, 390)
    assert.deepEqual(menu.requires_any_attributes, [tag])
    assert.equal(isProvider(menu), false)
  }
})

test('パックを購入しないときは通常価格を適用する', async () => {
  const result = await optimize(catalog, { target: { チョコパイ: 2 }, exact: false })
  assert.equal(result.total_price, 580)
  assert.equal(result.selection.some(isDiscount), false)
})

test('トクトク4ピースパックとポテトS2個を組み合わせられる', async () => {
  const result = await optimize(catalog, { target: { オリジナルチキン: 4, ポテトS: 4 }, exact: true })
  assert.equal(result.total_price, 1590 + 390)
  assert.equal(result.selection.find(isProvider).name, 'トクトク4ピースパック')
  assert.deepEqual(result.selection.find(isDiscount).orderItems, { ポテトS: 2 })
})

test('バーレル1点と複数の限定商品を同時購入でき、100組を超えても計算できる', async () => {
  const menus = catalog.menus.filter(menu => menu.name === 'オリジナルチキン10ピースバーレル' || isDiscount(menu))
  const target = { オリジナルチキン: 10, チョコパイ: 202, クリスピー: 2 }
  const result = await optimize({ ...catalog, menus }, { target, exact: true })
  assert.equal(result.total_price, 3300 + 102 * 390)
  assert.equal(result.selection.find(isProvider).count, 1)
  assert.equal(result.selection.find(menu => menu.name === 'チョコパイ2個').count, 101)
})

test('対象パックとバーレルをすべて販売停止にすると限定商品も使えない', async () => {
  const menus = catalog.menus.map(menu => isProvider(menu) ? { ...menu, disabled: true } : menu)
  const result = await optimize({ ...catalog, menus }, { target: { ビスケット: 2 }, exact: true })
  assert.equal(result.total_price, 580)
  assert.equal(result.selection.some(isDiscount), false)
})
