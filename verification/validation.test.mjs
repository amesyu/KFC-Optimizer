import assert from 'node:assert/strict'
import test from 'node:test'
import { optimize } from '../frontend/src/application/optimize.js'
import { CatalogError, inspectCatalog, MAX_CATALOG_VARIANTS, validateCatalog } from '../frontend/src/domain/catalog.js'
import { menu, pick, readCatalog, tinyCatalog } from './fixtures.mjs'

const lunch = readCatalog('lunch')
const tag = 'パック・バーレル'
const withMenus = (catalog, change) => ({ ...catalog, menus: catalog.menus.map(change) })

test('標準カタログにはエラーも警告もない', () => {
  for (const period of ['lunch', 'dinner']) {
    const { errors, warnings } = inspectCatalog(readCatalog(period))
    assert.deepEqual(errors, [])
    assert.deepEqual(warnings, [])
  }
})

test('自分のタグを同時購入の条件にしたメニューは保存できない', () => {
  const catalog = withMenus(lunch, item => item.name === 'チョコパイ2個' ? { ...item, attributes: [tag] } : item)
  assert.throws(() => validateCatalog(catalog), /チョコパイ2個.*自分のタグ/)
})

test('購入条件のタグが循環するメニューは保存できない', () => {
  const catalog = tinyCatalog([
    menu('x', 'Xセット', 50, [pick(1, 'A')], { attributes: ['X'], requires_any_attributes: ['Y'] }),
    menu('y', 'Yセット', 50, [pick(1, 'B')], { attributes: ['Y'], requires_any_attributes: ['X'] }),
  ])
  assert.throws(() => validateCatalog(catalog), /循環/)
  // 条件なしで買えるメニューから始まる連鎖は問題ない。
  const chain = tinyCatalog([
    menu('p', 'Pセット', 300, [pick(3, 'C')], { attributes: ['Y'] }),
    menu('x', 'Xセット', 50, [pick(1, 'A')], { attributes: ['X'], requires_any_attributes: ['Y'] }),
    menu('z', 'Zセット', 50, [pick(1, 'B')], { requires_any_attributes: ['X'] }),
  ])
  assert.doesNotThrow(() => validateCatalog(chain))
})

test('購入条件が配列でないJSONは、条件を消さずに読み込みを拒否する', async () => {
  const catalog = withMenus(lunch, item => item.name === 'チョコパイ2個' ? { ...item, requires_any_attributes: tag } : item)
  assert.throws(() => validateCatalog(catalog), /同時購入が必要なタグ.*配列/)
  await assert.rejects(() => optimize(catalog, { target: { チョコパイ: 2 }, exact: false }), CatalogError)
  assert.throws(() => validateCatalog(withMenus(lunch, (item, index) => index ? item : { ...item, disabled: 'true' })), /true か false/)
  assert.throws(() => validateCatalog(withMenus(lunch, (item, index) => index ? item : { ...item, groups: {} })), /groups/)
})

test('追加料金で合計が0円未満になるメニューは保存できない。割引自体は使える', () => {
  const negative = tinyCatalog([menu('s', 'セット', 790, [pick(1, 'A', { name: 'B', price_delta: -800 })])])
  assert.throws(() => validateCatalog(negative), /-10円/)
  const twice = tinyCatalog([menu('s', 'セット', 790, [pick(2, 'A', { name: 'B', price_delta: -400 })])])
  assert.throws(() => validateCatalog(twice), /0円以上/)
  const discount = tinyCatalog([menu('s', 'セット', 790, [pick(1, 'A', { name: 'B', price_delta: -100 })])])
  assert.doesNotThrow(() => validateCatalog(discount))
})

test('桁違いの価格や不正な数値は保存できない', () => {
  const huge = tinyCatalog([menu('s', 'セット', 1e12, [pick(1, 'A')])])
  assert.throws(() => validateCatalog(huge), /基本価格/)
  const fraction = tinyCatalog([menu('s', 'セット', 100, [pick(1, { name: 'A', price_delta: 0.5 })])])
  assert.throws(() => validateCatalog(fraction), /追加料金/)
  assert.throws(() => validateCatalog({ ...tinyCatalog(), item_prices: { A: -1 } }), /単品価格/)
  assert.throws(() => validateCatalog({ ...tinyCatalog(), item_quantities: { A: 0 } }), /1点あたりの数量/)
  assert.throws(() => validateCatalog({ ...tinyCatalog(), item_parents: { A: 'Z' } }), /換算先/)
  const quantity = tinyCatalog([menu('s', 'セット', 100, [pick(1, { name: 'A', quantity: 0, price_delta: 0 })])])
  assert.throws(() => validateCatalog(quantity), /数量/)
})

test('複数の問題はまとめて報告する', () => {
  const catalog = tinyCatalog([
    menu('s', 'セット1', -5, [pick(1, 'A')]),
    menu('t', 'セット2', 100, [pick(1, 'A', { name: 'B', price_delta: -200 })]),
  ])
  const { errors } = inspectCatalog(catalog)
  assert.equal(errors.length, 2)
})

test('入力ミスの可能性がある内容は警告として返す', () => {
  const catalog = tinyCatalog([
    menu('free', '無料セット', 0, [pick(1, 'A')]),
    menu('big', '高額セット', 50000, [pick(1, 'A')]),
    menu('orphan', '条件付き', 50, [pick(1, 'B')], { requires_any_attributes: ['存在しないタグ'] }),
    menu('dup', 'A単品', 100, [pick(1, 'A')]),
  ])
  catalog.items.push('D')
  const { errors, warnings } = inspectCatalog(catalog)
  assert.deepEqual(errors, [])
  for (const pattern of [/0円/, /50,000円/, /存在しないタグ/, /「A単品」という名前/, /「D」はどのメニューにも/]) {
    assert.ok(warnings.some(warning => pattern.test(warning)), pattern.source)
  }
})

test('カタログ全体の組み合わせ数に上限がある', () => {
  // 1メニュー約5万通りのセットを3つ並べると、個別には通っても全体の上限を超える。
  const items = Array.from({ length: 30 }, (_, index) => 'I' + index)
  const big = id => menu(id, '大型' + id, 1000, [pick(4, ...items)])
  const catalog = { version: 5, items, menus: [...items.map(item => menu('s-' + item, item, 100, [pick(1, item)])), big('a'), big('b'), big('c')] }
  const { errors } = inspectCatalog(catalog)
  assert.ok(errors.some(error => error.includes(MAX_CATALOG_VARIANTS.toLocaleString())), errors.join('\n'))
})

test('想定外の形式でも例外で止めず、エラーとして返す', () => {
  for (const folders of [[null], [{ path: 'x' }], 'x']) {
    const { errors } = inspectCatalog({ ...tinyCatalog(), folders })
    assert.ok(errors.length > 0, JSON.stringify(folders))
  }
})

test('警告は金額や件数が変わっても同じキーで比較できる', () => {
  const at = price => inspectCatalog(tinyCatalog([menu('big', '高額セット', price, [pick(1, 'A')])]))
  const [before, after] = [at(40000), at(50000)]
  assert.notDeepEqual(before.warnings, after.warnings)
  assert.deepEqual(before.warningKeys, after.warningKeys)
})

test('全体の組み合わせ数は販売中のメニューだけで数える', () => {
  const items = Array.from({ length: 30 }, (_, index) => 'I' + index)
  const big = (id, disabled) => menu(id, '大型' + id, 1000, [pick(4, ...items)], { disabled })
  const singles = items.map(item => menu('s-' + item, item, 100, [pick(1, item)]))
  const catalog = { version: 5, items, menus: [...singles, big('a', false), big('b', true), big('c', true)] }
  assert.deepEqual(inspectCatalog(catalog).errors, [])
})
