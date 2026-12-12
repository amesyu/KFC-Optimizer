import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { optimize } from '../frontend/src/application/optimize.js'
import { menuItems } from '../frontend/src/components/menuItems.js'
import { expandCatalog, validateCatalog } from '../frontend/src/domain/catalog.js'

function read(period) {
  const file = new URL(`../config/menu_catalog_${period}.json`, import.meta.url)
  const catalog = validateCatalog(JSON.parse(readFileSync(file, 'utf8')))
  assert.equal(catalog.meal_period, period)
  return catalog
}

const lunch = read('lunch')
const dinner = read('dinner')
const burger = 'オリジナルチキンバーガー'

test('ランチ23種、通常セット20種を分離し、単品とキャンペーンは共通', () => {
  const byFolder = (catalog, name) => catalog.menus.filter(menu => menu.path[0] === name)
  assert.equal(byFolder(lunch, 'ランチメニュー').length, 23)
  assert.equal(byFolder(dinner, 'ランチメニュー').length, 0)
  assert.equal(byFolder(lunch, 'セットメニュー').length, 0)
  assert.equal(byFolder(dinner, 'セットメニュー').length, 20)
  const common = catalog => catalog.menus
    .filter(menu => !['セットメニュー', 'ランチメニュー'].includes(menu.path[0]))
    .map(({ id, ...menu }) => menu)
  assert.deepEqual(common(lunch), common(dinner))
  assert.deepEqual(lunch.items, dinner.items)
  assert.deepEqual(lunch.item_prices, dinner.item_prices)
  assert.equal(lunch.items.includes('チキンフィレバーガー'), false)
  assert.equal(lunch.item_quantities.BOXポテト, 400)
  assert.equal(lunch.item_prices.BOXポテト, 990)
})

test('セットの時間帯別価格、ランチ限定コンビ、ポテトとドリンクのサイズ変更', async () => {
  const cases = [
    [lunch, { [burger]: 1, ポテトS: 1 }, 590],
    [dinner, { [burger]: 1, ポテトS: 1 }, 780],
    [lunch, { [burger]: 1, ポテトS: 1, ドリンクM: 1 }, 790],
    [dinner, { [burger]: 1, ポテトS: 1, ドリンクM: 1 }, 890],
    [lunch, { [burger]: 1, ポテトL: 1, ドリンクL: 1 }, 1040],
    [dinner, { オリジナルチキン: 2, ポテトS: 1, ドリンクM: 1 }, 1020],
  ]
  for (const [catalog, target, price] of cases) {
    const result = await optimize(catalog, { target, exact: true })
    assert.equal(result.total_price, price)
  }
})

test('骨なしへの変更は不可。通常セットのサイドはポテトだけで、ドリンクMから3種類への変更は無料', () => {
  for (const catalog of [lunch, dinner]) {
    const entries = expandCatalog(catalog)
    const boneless = entries.filter(entry => entry.orderItems.骨なしオリジナルチキン)
    assert.equal(boneless.length, 1)
    assert.equal(boneless[0].price, 350)
    const sets = entries.filter(entry => entry.name.startsWith(burger + 'セット'))
    assert.ok(sets.every(entry => entry.orderItems.ポテトS || entry.orderItems.ポテトL))
    for (const drink of ['ホットコーヒー', '挽きたてリッチコーヒー', 'リプトンホットティー']) {
      const set = sets.find(entry => entry.orderItems.ポテトS && entry.orderItems[drink])
      assert.equal(set.price, catalog === lunch ? 790 : 890)
    }
  }
})

test('クリスピー半額の販売を停止すると表示価格と最安計算が通常価格に戻る', async () => {
  const regular = { ...dinner, menus: dinner.menus.map(menu => menu.promotion ? { ...menu, disabled: true } : menu) }
  for (const [catalog, price] of [[dinner, 140], [regular, 290]]) {
    const crispy = menuItems(catalog).find(product => product.name === 'クリスピー')
    assert.equal(crispy.price, price)
    const result = await optimize(catalog, { target: { クリスピー: 2 }, exact: false })
    assert.equal(result.total_price, 2 * price)
  }
})
