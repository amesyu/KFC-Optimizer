import assert from 'node:assert/strict'
import test from 'node:test'
import { optimize } from '../frontend/src/application/optimize.js'
import { expandCatalog, validateCatalog } from '../frontend/src/domain/catalog.js'
import { menu, pick, readCatalog, tinyCatalog } from './fixtures.mjs'

const countOf = (result, id) => result.selection.filter(entry => entry.menuId === id).reduce((sum, entry) => sum + entry.count, 0)

test('セットの注文上限は、サイズ違いなど展開後の組み合わせの合計に適用する', async () => {
  // A + (BかC) のセットは150円。上限1なので2セット目は単品で買う。
  const set = menu('set', 'Aセット', 150, [pick(1, 'A'), pick(1, 'B', 'C')], { limit: 1 })
  const catalog = tinyCatalog([set])
  const result = await optimize(catalog, { target: { A: 2, B: 1, C: 1 }, exact: true })
  assert.equal(result.status, 'Optimal')
  assert.equal(countOf(result, 'set'), 1)
  assert.equal(result.total_price, 150 + 100 + 100)
})

test('標準カタログのバーガーセットに上限1を設定すると、2セット目は買えない', async () => {
  const lunch = readCatalog('lunch')
  const id = lunch.menus.find(item => item.name === 'オリジナルチキンバーガーセット（ランチ）').id
  const limited = { ...lunch, menus: lunch.menus.map(item => item.id === id ? { ...item, limit: 1 } : item) }
  const target = { オリジナルチキンバーガー: 2, ポテトS: 2, ドリンクM: 1, ドリンクL: 1 }
  const before = await optimize(lunch, { target, exact: true })
  const after = await optimize(limited, { target, exact: true })
  assert.equal(countOf(before, id), 2)
  assert.equal(countOf(after, id), 1)
  assert.ok(after.total_price > before.total_price)
})

test('option.quantity は1回選んだときに入る個数として計算する', async () => {
  const pack = menu('pack', 'A2個パック', 150, [pick(1, { name: 'A', quantity: 2, price_delta: 0 })])
  const catalog = tinyCatalog([pack])
  assert.deepEqual(expandCatalog(catalog).find(entry => entry.menuId === 'pack').orderItems, { A: 2 })
  const result = await optimize(catalog, { target: { A: 2 }, exact: true })
  assert.equal(result.total_price, 150)
  assert.equal(countOf(result, 'pack'), 1)
})

test('旧形式(v4)のポテトの選択肢にあるグラム数は個数として扱わない', () => {
  const lunch = readCatalog('lunch')
  assert.equal(lunch.version, 4)
  const potato = lunch.menus.find(item => item.name === 'ポテト単品')
  assert.equal(potato.groups[0].options[0].quantity, 80)
  const catalog = validateCatalog(lunch)
  assert.equal(catalog.version, 5)
  const entries = expandCatalog(catalog).filter(entry => entry.name === 'ポテト単品')
  assert.deepEqual(entries.map(entry => entry.orderItems), [{ ポテトS: 1 }, { ポテトL: 1 }, { BOXポテト: 1 }])
  assert.deepEqual(entries.map(entry => entry.items['ポテト(g)']), [80, 160, 400])
  // 正規化済みのカタログを再度読み込んでも数量は変わらない。
  assert.deepEqual(validateCatalog(catalog).menus, catalog.menus)
})

test('換算先を設定した単品は、たどった先の単位で計算する', async () => {
  const lunch = readCatalog('lunch')
  const catalog = {
    ...lunch,
    item_parents: { ...lunch.item_parents, チョコパイ: 'ビスケット' },
    item_quantities: { ...lunch.item_quantities, チョコパイ: 2 },
  }
  const result = await optimize(catalog, { target: { ビスケット: 2 }, exact: false })
  assert.equal(result.total_price, 290)
})

test('条件を満たす組み合わせがない場合は NO_SOLUTION', async () => {
  const catalog = { ...tinyCatalog(), menus: [menu('pair', 'A2個', 150, [pick(2, 'A')])] }
  const result = await optimize(catalog, { target: { A: 1 }, exact: true })
  assert.equal(result.status, 'NO_SOLUTION')
})

test('時間内に最安を証明できなくても、見つかった組み合わせは解なしにしない', async () => {
  const target = {
    オリジナルチキン: 97, ポテトS: 113, ドリンクM: 61, ビスケット: 47,
    オリジナルチキンバーガー: 59, チョコパイ: 33, コールスローS: 29,
  }
  const result = await optimize(readCatalog('lunch'), { target, exact: true }, { timeLimit: 0.2 })
  assert.ok(['Optimal', 'Feasible'].includes(result.status), result.status)
  assert.ok(result.selection.length > 0)
  assert.ok(result.total_price > 0)
})
