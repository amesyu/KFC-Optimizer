import React, { useState } from 'react'
import Icon from './Icon'
import Photo from './Photo'
import { yen } from './menuItems'
import './result.css'

function totalsFor(selection) {
  const totals = new Map()
  for (const entry of selection) {
    for (const [name, count] of Object.entries(entry.orderItems)) {
      totals.set(name, (totals.get(name) || 0) + count * entry.count)
    }
  }
  return totals
}

function PriceSummary({ price, subtotal, optimal }) {
  const savings = subtotal == null ? null : subtotal - price
  return <div className="result-total">
    <div>
      <span>{optimal ? '最安の合計金額' : '見つかった組み合わせの合計金額'}</span>
      <strong>{yen(price)}</strong>
    </div>
    {savings == null ? <small>単品価格が未設定の商品があります</small>
      : <div className="price-comparison">
        <span>単品合計　{yen(subtotal)}</span>
        {savings > 0 ? <b>{yen(savings)} お得</b>
          : <span>{savings === 0 ? '単品合計と同額' : '単品合計より ' + yen(-savings) + ' 高い'}</span>}
      </div>}
  </div>
}

function describeEntry(entry) {
  const items = Object.entries(entry.orderItems)
  const single = items.length === 1 && items[0][1] === 1 &&
    (entry.name === items[0][0] || entry.name.endsWith('単品'))
  return { title: single ? items[0][0] : entry.name, single, items }
}

function OrderLine({ entry, byName }) {
  const { title, single, items } = describeEntry(entry)
  return <article className="result-line">
    <div className="result-line-title">
      {single && <Photo item={byName.get(items[0][0])} />}
      <h3>{title}</h3>
      <span className="line-count">× {entry.count}</span>
      <div className="line-cost">
        <b>{yen(entry.price * entry.count)}</b>
        {entry.count > 1 && <small>単価 {yen(entry.price)}</small>}
      </div>
    </div>
    {entry.requires_any_attributes.length > 0 &&
      <p className="per-set">{entry.requires_any_attributes.join(' または ')}の購入者限定</p>}
    {!single && items.length > 0 && <>
      {entry.count > 1 && <p className="per-set">1セットあたりの内容</p>}
      <ul className="set-contents">
        {items.map(([name, count]) => <li key={name}>
          <Photo item={byName.get(name)} />
          <span>{name}</span>
          <b>× {count}</b>
        </li>)}
      </ul>
    </>}
  </article>
}

function Comparison({ selection, counts, byName }) {
  const actual = totalsFor(selection)
  const requested = Object.keys(counts).filter(name => counts[name] > 0)
  const names = [...new Set([...requested, ...actual.keys()])]
  const potatoNames = names.filter(name => byName.get(name)?.grams)
  const changedSizes = potatoNames.some(name => (counts[name] || 0) !== (actual.get(name) || 0))
  const potatoGrams = getCount => potatoNames.reduce((sum, name) => sum + byName.get(name).grams * (getCount(name) || 0), 0)
  const selectedGrams = potatoGrams(name => counts[name])
  const actualGrams = potatoGrams(name => actual.get(name))
  return <>
    <table className="result-comparison">
      <thead><tr><th>商品</th><th>選んだ数</th><th>注文する数</th></tr></thead>
      <tbody>
        {names.map(name => {
          const before = counts[name] || 0
          const after = actual.get(name) || 0
          return <tr key={name}>
            <th scope="row"><div><Photo item={byName.get(name)} />{name}</div></th>
            <td>{before || '—'}</td>
            <td className={before !== after ? 'changed' : ''}>{after || '—'}</td>
          </tr>
        })}
      </tbody>
    </table>
    {changedSizes && selectedGrams > 0 && <p className="potato-summary">
      {selectedGrams === actualGrams
        ? `ポテトはサイズが変わっても合計${actualGrams}gで、選んだ量と同じです。`
        : `ポテトの合計量　${selectedGrams}g → ${actualGrams}g`}
    </p>}
  </>
}

function CopyOrder({ result }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState('')
  async function copy() {
    const lines = result.selection.map(entry => {
      const { single, items, title } = describeEntry(entry)
      const line = title + ' × ' + entry.count + '　' + yen(entry.price * entry.count)
      if (single || !items.length) return line
      const contents = items.map(([name, count]) => name + ' × ' + count).join('、')
      return line + '\n  ' + (entry.count > 1 ? '1セットあたり　' : '') + contents
    })
    const text = [...lines, '合計　' + yen(result.total_price)].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setManual(text)
    }
  }
  return <>
    {manual && <textarea className="manual-order" readOnly aria-label="コピー用の注文内容" autoFocus
      onFocus={event => event.target.select()} value={manual} />}
    <button className="primary" onClick={manual ? () => setManual('') : copy} aria-live="polite">
      <Icon name={manual ? 'close' : copied ? 'check' : 'copy'} size={17} />
      {manual ? 'コピー欄を閉じる' : copied ? 'コピーしました' : '注文内容をコピー'}
    </button>
  </>
}

const FAILURE_TITLES = {
  TIME_LIMIT: '計算時間の上限に達しました',
  NO_SOLUTION: '条件に合う組み合わせが見つかりませんでした',
  UNBOUNDED: 'カタログの価格設定に問題があります',
  UNDEFINED: '計算を完了できませんでした',
  ERROR: '計算中にエラーが発生しました',
}

function failureHint(status, exact) {
  if (status === 'NO_SOLUTION') {
    return exact ? '「完全一致」をオフにするか、商品の数量を変更してお試しください。' : '商品の数量や販売状態を確認して、もう一度お試しください。'
  }
  if (status === 'TIME_LIMIT') return '商品の数量を減らすか、時間をおいてもう一度お試しください。'
  return '管理画面でカタログの価格や購入条件を確認してください。'
}

export default function Result({ result, subtotal, products, counts, exact, close }) {
  const [compare, setCompare] = useState(false)
  const optimal = result.status === 'Optimal'
  // Feasible は条件を満たす組み合わせだが、最安であることは保証されていない。
  const solved = optimal || result.status === 'Feasible'
  const byName = new Map(products.map(item => [item.name, item]))
  const menuCount = solved ? result.selection.reduce((sum, entry) => sum + entry.count, 0) : 0
  return <>
    <header className="result-heading">
      <h2 className="page-title">計算結果</h2>
      <button className="icon-button" aria-label="閉じる" onClick={close}><Icon name="close" size={22} /></button>
    </header>
    {solved ? <>
      {!optimal && <p className="result-warning" role="alert">
        計算時間内に最安であることを確認できませんでした。条件を満たす組み合わせのうち、見つかったものを表示しています。
      </p>}
      <PriceSummary price={result.total_price} subtotal={subtotal} optimal={optimal} />
      <div className="result-tabs" role="group" aria-label="結果の表示">
        <button aria-pressed={!compare} onClick={() => setCompare(false)}>注文するメニュー<span>{menuCount}点</span></button>
        <button aria-pressed={compare} onClick={() => setCompare(true)}>選んだ商品と比較</button>
      </div>
      <section className="result-scroll" key={compare} aria-label={compare ? '商品の比較' : '注文メニューの内訳'} tabIndex={0}>
        {compare ? <Comparison selection={result.selection} counts={counts} byName={byName} />
          : result.selection.map((entry, index) => <OrderLine key={index} entry={entry} byName={byName} />)}
      </section>
    </> : <section className="result-failure" role="alert">
      <h3>{FAILURE_TITLES[result.status] || FAILURE_TITLES.ERROR}</h3>
      {result.message && result.message !== FAILURE_TITLES[result.status] && <p>{result.message}</p>}
      <p>{failureHint(result.status, exact)}</p>
    </section>}
    <footer className="result-actions">
      <button className="secondary" onClick={close}>注文内容に戻る</button>
      {solved && <CopyOrder result={result} />}
    </footer>
  </>
}
