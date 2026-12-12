import assert from 'node:assert/strict'
import test from 'node:test'
import { optimize } from '../frontend/src/application/optimize.js'
import { menuItems, priceOrder } from '../frontend/src/components/menuItems.js'
import { validateCatalog } from '../frontend/src/domain/catalog.js'
import { menu, pick, readCatalog, tinyCatalog } from './fixtures.mjs'

const lunch = validateCatalog(readCatalog('lunch'))
const dinner = validateCatalog(readCatalog('dinner'))
const campaign = ['生姜香る温辛チキン', 'クレイジーディップチキン（4ピース）', 'チキンクリームポットパイ',
  'ガリマヨ厚切りベーコンチキンバーガー', 'マッケンチーズチキンバーガー', 'ドゥーム特典（ソース・シーズニング・シール）']

test('販売グループを停止すると、買えなくなった商品は注文画面に出ない', () => {
  const names = catalog => menuItems(catalog).map(item => item.name)
  for (const name of campaign) assert.ok(names(lunch).includes(name), name)
  const stopped = validateCatalog({
    ...lunch,
    folders: lunch.folders.map(folder => folder.path[0] === 'キャンペーン' ? { ...folder, disabled: true } : folder),
  })
  const visible = names(stopped)
  for (const name of campaign) assert.ok(!visible.includes(name), name)
  assert.ok(visible.includes('オリジナルチキン'))
})

test('購入条件のメニューが買えない限定商品は注文画面に出ない。セットでしか買えない商品は印を付ける', () => {
  const catalog = validateCatalog(tinyCatalog([
    menu('set', 'Cセット', 150, [pick(1, 'A'), pick(1, 'C')]),
    menu('limited', 'B限定', 50, [pick(1, 'B')], { requires_any_attributes: ['パック'] }),
  ]))
  const onlyLimited = validateCatalog({
    ...catalog,
    menus: catalog.menus.filter(item => !['single-b', 'single-c'].includes(item.id)),
  })
  const items = new Map(menuItems(onlyLimited).map(item => [item.name, item]))
  assert.equal(items.has('B'), false)
  assert.equal(items.get('C').setOnly, true)
  assert.equal(items.get('A').setOnly, false)
})

test('個数制限のあるキャンペーン価格は、単品合計でも上限までしか使わない', async () => {
  const limited = validateCatalog({ ...dinner, menus: dinner.menus.map(item => item.promotion ? { ...item, limit: 1 } : item) })
  const products = menuItems(limited)
  const crispy = products.find(item => item.name === 'クリスピー')
  assert.equal(crispy.price, 140)
  assert.equal(crispy.limitNote, '1点まで')
  const counts = { クリスピー: 2 }
  assert.equal(priceOrder([crispy], counts).total, 140 + 290)
  assert.equal(priceOrder([crispy], counts, false).total, 2 * 290)
  const result = await optimize(limited, { target: counts, exact: false })
  assert.equal(result.total_price, 430)
})

test('単品価格が分からない商品があると単品合計は出さない', () => {
  const item = { name: 'X', price: null, tiers: [], fallbackPrice: null }
  assert.equal(priceOrder([item], { X: 1 }).total, null)
})

test('購入できる単位の判定は、展開した組み合わせから求めた結果と一致する', async () => {
  const { expandCatalog, purchasableVectors } = await import('../frontend/src/domain/catalog.js')
  const stopped = validateCatalog({
    ...lunch,
    disabled_items: ['ビスケット'],
    folders: lunch.folders.map(folder => folder.path[0] === 'キャンペーン' ? { ...folder, disabled: true } : folder),
  })
  for (const catalog of [lunch, dinner, stopped]) {
    const expanded = new Set(expandCatalog(catalog).filter(entry => entry.limit !== 0).flatMap(entry => Object.keys(entry.items)))
    assert.deepEqual([...purchasableVectors(catalog)].sort(), [...expanded].sort())
  }
})
