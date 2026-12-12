// GLPK.js（本番）と PuLP（検算用）が同じカタログ規則で同じ金額を出すことを確認する。
// python3 と pulp がない環境ではスキップする。
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { optimize } from '../frontend/src/application/optimize.js'
import { menu, pick, readCatalog, tinyCatalog } from './fixtures.mjs'

const python = process.env.PYTHON || 'python3'
const script = fileURLToPath(new URL('./pulp_reference.py', import.meta.url))
const available = spawnSync(python, ['-c', 'import pulp'], { encoding: 'utf8' }).status === 0

function withLimit(catalog, name, limit) {
  return { ...catalog, menus: catalog.menus.map(item => item.name === name ? { ...item, limit } : item) }
}

function cases() {
  const lunch = readCatalog('lunch')
  const dinner = readCatalog('dinner')
  const burger = 'オリジナルチキンバーガー'
  const orders = [
    { [burger]: 1, ポテトS: 1, ドリンクM: 1 },
    { [burger]: 2, ポテトL: 1, ドリンクL: 2 },
    { オリジナルチキン: 4, ポテトS: 4 },
    { オリジナルチキン: 10, チョコパイ: 4, ビスケット: 2 },
    { クリスピー: 3, 'ナゲット（5ピース）': 2, コールスローS: 1 },
    { BOXポテト: 1, ポテトS: 1, ドリンクS: 2 },
    { チョコパイ: 2 },
    { オリジナルチキン: 2, ポテトS: 1, ドリンクM: 1 },
  ]
  const list = []
  for (const catalog of [lunch, dinner]) {
    for (const target of orders) {
      for (const exact of [false, true]) list.push({ catalog, target, exact })
    }
  }
  // 管理画面で作れる独自設定
  list.push({ catalog: withLimit(lunch, 'オリジナルチキンバーガーセット（ランチ）', 1), target: { [burger]: 2, ポテトS: 2, ドリンクM: 1, ドリンクL: 1 }, exact: true })
  list.push({
    catalog: { ...lunch, item_parents: { ...lunch.item_parents, チョコパイ: 'ビスケット' }, item_quantities: { ...lunch.item_quantities, チョコパイ: 2 } },
    target: { ビスケット: 2 }, exact: false,
  })
  list.push({ catalog: tinyCatalog([menu('pack', 'A2個パック', 150, [pick(1, { name: 'A', quantity: 2, price_delta: 0 })])]), target: { A: 3 }, exact: true })
  list.push({ catalog: tinyCatalog([menu('set', 'Aセット', 150, [pick(1, 'A'), pick(1, 'B', 'C')], { limit: 1 })]), target: { A: 2, B: 1, C: 1 }, exact: true })
  return list
}

test('GLPK.js と PuLP の計算結果が一致する', { skip: !available && `${python} で pulp を読み込めません` }, async () => {
  const list = cases()
  const run = spawnSync(python, [script, '--stdin'], { input: JSON.stringify(list), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  assert.equal(run.status, 0, run.stderr)
  const reference = JSON.parse(run.stdout)
  for (const [index, { catalog, target, exact }] of list.entries()) {
    const result = await optimize(catalog, { target, exact })
    assert.equal(reference[index].status, 'Optimal', JSON.stringify(target))
    assert.equal(result.total_price, reference[index].total_price, `${index}: ${JSON.stringify(target)} exact=${exact}`)
  }
})
