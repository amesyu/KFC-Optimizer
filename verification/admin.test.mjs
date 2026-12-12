import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isStandalone, newMenu, newOption, removeProduct, saveMenu, saveProduct, setEnabled } from '../frontend/src/domain/admin.js'
import { expandCatalog, validateCatalog } from '../frontend/src/domain/catalog.js'

const original = validateCatalog(JSON.parse(readFileSync(new URL('../config/menu_catalog_lunch.json', import.meta.url), 'utf8')))
const form = { name: 'テスト商品', price: 280, category: 'サイド', enabled: true, sell: true, quantity: 1 }
const withProduct = validateCatalog(saveProduct(original, null, form))

test('単品を追加すると計算に使える。停止と削除もできる', () => {
  const sales = catalog => expandCatalog(catalog).filter(entry => entry.orderItems[form.name])
  assert.equal(sales(withProduct)[0].price, form.price)
  assert.equal(sales(setEnabled(withProduct, form.name, false)).length, 0)
  const removed = validateCatalog(removeProduct(withProduct, form.name))
  assert.equal(removed.items.includes(form.name), false)
  assert.equal(sales(removed).length, 0)
  assert.equal(original.items.includes(form.name), false)
})

test('セットは単品1点だけの構成でも単品販売と区別する', () => {
  const menu = { ...newMenu(['テスト']), name: '限定セット', base_price: 200,
    groups: [{ choose_count: 1, options: [newOption(form.name)] }] }
  const catalog = validateCatalog(saveMenu(withProduct, menu))
  assert.equal(isStandalone(catalog.menus.at(-1)), false)
  assert.throws(() => removeProduct(catalog, form.name), /限定セット/)
  const edited = validateCatalog(saveProduct(catalog, form, { ...form, price: 310, name: '新商品' }))
  assert.equal(edited.menus.at(-1).base_price, 200)
  assert.equal(edited.menus.at(-1).groups[0].options[0].name, '新商品')
  assert.equal(edited.menus.at(-2).base_price, 310)
  assert.equal(edited.item_prices['新商品'], 310)
  assert.equal(edited.item_prices[form.name], undefined)
})

test('ポテトLの価格変更は他のサイズやセットの追加料金に影響しない', () => {
  const product = { name: 'ポテトL', price: 490 }
  const updated = validateCatalog(saveProduct(original, product, {
    ...form, name: product.name, price: 520, parent: 'ポテト(g)', quantity: 160,
  }))
  const prices = updated.menus.find(menu => menu.name === 'ポテト単品').groups[0].options
  assert.deepEqual(prices.map(option => option.price_delta), [290, 520, 990])
  assert.deepEqual(updated.menus.filter(menu => !isStandalone(menu)), original.menus.filter(menu => !isStandalone(menu)))
})

test('候補が多すぎるセットは組み合わせを生成する前に保存を止める', () => {
  const menu = { ...newMenu(['テスト']), name: '上限テスト',
    groups: [{ choose_count: 100, options: original.items.slice(1, 12).map(newOption) }] }
  assert.throws(() => validateCatalog(saveMenu(original, menu)), /組み合わせが多すぎます/)
})
