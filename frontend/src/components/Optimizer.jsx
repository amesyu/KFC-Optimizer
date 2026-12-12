import React, { useEffect, useMemo, useRef, useState } from 'react'
import OptimizerWorker from '../workers/optimizer.worker?worker'
import { MAX_TARGET_QUANTITY, validateTarget } from '../domain/catalog'
import Icon from './Icon'
import { categories, menuItems, priceOrder, SHOW_MENU_PHOTOS, yen } from './menuItems'
import Photo from './Photo'
import Result from './Result'
import './optimizer.css'

// solver自体は10秒で打ち切るが、カタログ展開を含めて応答がない場合はWorkerごと止める。
const WORKER_TIMEOUT_MS = 60000

const searchable = text => text.normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 96))

export default function Optimizer({ catalog, active }) {
  const workerRef = useRef(null)
  const watchdogRef = useRef(null)
  const [counts, setCounts] = useState({})
  const [category, setCategory] = useState('すべて')
  const [query, setQuery] = useState('')
  const [exact, setExact] = useState(false)
  const [cartOpen, setCartOpen] = useState(false)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const products = useMemo(() => menuItems(catalog), [catalog])
  const search = searchable(query.trim())
  const visible = products.filter(item => (category === 'すべて' || item.category === category)
    && searchable(item.name).includes(search))
  const order = products.filter(item => counts[item.name] > 0)
  const total = order.reduce((sum, item) => sum + counts[item.name], 0)
  // キャンペーンの個数制限を考慮した単品合計と、通常価格だけの合計を分けて表示する。
  const pricing = useMemo(() => priceOrder(order, counts), [order, counts])
  const regular = useMemo(() => priceOrder(order, counts, false).total, [order, counts])
  const subtotal = pricing.total

  useEffect(() => {
    setCounts(prev => Object.fromEntries(products.filter(item => prev[item.name] > 0).map(item => [item.name, prev[item.name]])))
    setCategory('すべて')
    setQuery('')
  }, [products])

  useEffect(() => {
    setLoading(false)
    setError('')
    setResult(null)
    // 注文やカタログが変わったら、計算中のWorkerと打ち切り用のタイマーを両方止める。
    return () => {
      clearTimeout(watchdogRef.current)
      workerRef.current?.terminate()
    }
  }, [catalog, counts, exact, active])

  function change(name, count) {
    if (Number.isInteger(count) && count >= 0 && count <= MAX_TARGET_QUANTITY) {
      setCounts(current => ({ ...current, [name]: count }))
    }
  }

  function solve() {
    setError('')
    const target = Object.fromEntries(order.map(({ name }) => [name, counts[name]]))
    try {
      validateTarget(target, catalog)
      const worker = new OptimizerWorker()
      workerRef.current = worker
      setLoading(true)
      clearTimeout(watchdogRef.current)
      const watchdog = setTimeout(() => {
        if (workerRef.current !== worker) return
        worker.terminate()
        setLoading(false)
        setResult({ status: 'TIME_LIMIT', message: '計算に時間がかかりすぎたため中断しました' })
      }, WORKER_TIMEOUT_MS)
      watchdogRef.current = watchdog
      const finish = () => {
        clearTimeout(watchdog)
        worker.terminate()
        setLoading(false)
      }
      worker.onmessage = event => {
        finish()
        if (event.data.type === 'error') setError(event.data.message)
        else setResult(event.data.result)
      }
      worker.onerror = event => {
        finish()
        setError(event.message || '計算を開始できませんでした')
      }
      worker.postMessage({ catalog, request: { target, exact } })
    } catch (exception) {
      setLoading(false)
      setError(exception.message)
    }
  }

  const cart = <Order {...{ order, counts, change, exact, setExact, subtotal, regular, lines: pricing.lines, total, error, loading, solve }}
    clear={() => setCounts({})} close={() => setCartOpen(false)} />

  return <div className="optimizer-page">
    <section className="menu-panel">
      <div className="menu-heading">
        <h2 className="page-title">メニューを選ぶ</h2>
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="商品名で検索" aria-label="商品名で検索" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
      </div>
      <div className="filters" role="group" aria-label="カテゴリ">
        {Object.entries(categories).map(([label, icon]) => <button key={label} aria-pressed={category === label}
          onClick={() => setCategory(label)}><Icon name={icon} size={18} />{label}</button>)}
      </div>
      <div className="product-grid">
        {visible.map(item => <Product key={item.name} item={item} count={counts[item.name] || 0} change={change} />)}
      </div>
      {!visible.length && <div className="empty-search">
        <Icon name="search" size={32} /><p>該当する商品がありません</p>
        <button className="secondary" onClick={() => { setCategory('すべて'); setQuery('') }}>絞り込みを解除</button>
      </div>}
      <p className="hint">※ {SHOW_MENU_PHOTOS && '画像はイメージです。'}価格は選択中のカタログに基づきます。{catalog.as_of && `（基準日 ${catalog.as_of}）`}</p>
    </section>
    {!cartOpen && <aside className="desktop-cart card">{cart}</aside>}
    <div className="mobile-bar">
      <button onClick={() => setCartOpen(true)}><Icon name="bag" />注文内容を見る <span>{total}点</span><Icon name="right" /></button>
    </div>
    {cartOpen && !result && <Modal label="注文内容" close={() => setCartOpen(false)}>{cart}</Modal>}
    {result && <Modal label="計算結果" className="result-dialog" close={() => setResult(null)}>
      <Result result={result} subtotal={subtotal} products={products} counts={counts} exact={exact} close={() => setResult(null)} />
    </Modal>}
  </div>
}

function Product({ item, count, change }) {
  const { name, price } = item
  return <article className={count ? 'product selected' : 'product'}>
    <button className="product-main" aria-label={name + 'を追加'} disabled={count >= MAX_TARGET_QUANTITY} onClick={() => change(name, count + 1)}>
      {item.image && <span className="photo"><Photo item={item} /></span>}
      <span className="product-name">{name}{item.grams && <small>（{item.grams}g）</small>}</span>
      <span className="product-price">
        {price != null ? yen(price) : !item.setOnly && <small>単品価格未設定</small>}
        {item.limitNote && <small className="product-note">（{item.limitNote}）</small>}
        {item.setOnly && <small className="product-note set-only">セット限定</small>}
      </span>
      {!count && <span className="add"><Icon name="plus" size={22} /></span>}
    </button>
    {count > 0 && <Stepper name={name} count={count} change={change} />}
  </article>
}

function Stepper({ name, count, change, editable }) {
  const [value, setValue] = useState(null)
  function commit() {
    if (value !== null && value !== '' && Number(value) === 0) change(name, 0)
    setValue(null)
  }
  return <div className="stepper">
    <button aria-label={name + 'を減らす'} onClick={() => change(name, count - 1)}><Icon name="minus" size={16} /></button>
    {editable ? <input aria-label={name + 'の数量'} type="number" inputMode="numeric" min="0" max={MAX_TARGET_QUANTITY}
      value={value ?? count} onFocus={event => event.target.select()}
      onChange={event => {
        const raw = event.target.value
        if (/^\d*$/.test(raw) && Number(raw) <= MAX_TARGET_QUANTITY) {
          setValue(raw)
          if (Number(raw) > 0) change(name, Number(raw))
        }
      }}
      onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} />
      : <span>{count}</span>}
    <button aria-label={name + 'を増やす'} disabled={count >= MAX_TARGET_QUANTITY} onClick={() => change(name, count + 1)}><Icon name="plus" size={16} /></button>
  </div>
}

function EmptyBag() {
  return <svg width="126" height="104" viewBox="0 0 126 104" aria-hidden="true">
    <ellipse cx="64" cy="94" rx="44" ry="4" fill="#eeeae6"/>
    <g stroke="#e69b94" strokeWidth="2.7" fill="none" strokeLinecap="round">
      <path d="m21 32 5 4M34 19l3 7m60-3-4 6m10 8 7-3M17 68h8m-4-4v8m81-12h6m-3-3v6"/>
    </g>
    <g transform="rotate(-7 63 60)" stroke="#a38677" strokeWidth="2.5" strokeLinejoin="round" fill="#fff7ed">
      <path d="M55 41V26a12 12 0 0 1 24 0v15" fill="none"/>
      <path d="M35 35h58l3 54H31z"/>
      <path d="m82 35 2 54h12l-3-54z" fill="#eeddd1"/>
      <path d="M39 36h10l-2 52H37zm21 0h10l1 52H60z" stroke="none" fill="#ef7b73"/>
      <path d="M46 44V29a12 12 0 0 1 24 0v15" fill="none" strokeLinecap="round"/>
    </g>
  </svg>
}

function Order({ order, counts, change, exact, setExact, subtotal, regular, lines, total, loading, error, solve, clear, close }) {
  return <>
    <div className="cart-heading">
      <h2><Icon name="bag" size={24} />注文内容</h2>
      <span className="count" aria-live="polite">{total}点</span>
      {total > 0 && <button className="clear" onClick={clear}><Icon name="trash" size={15} />クリア</button>}
      <button className="close-cart icon-button" aria-label="閉じる" onClick={close}><Icon name="close" /></button>
    </div>
    {total ? <div className="order-list">
      {order.map(item => <div key={item.name} className="order-line">
        <Photo item={item} />
        <div>
          <div className="line-name"><strong>{item.name}</strong><button className="icon-button" aria-label={item.name + 'を削除'} onClick={() => change(item.name, 0)}><Icon name="close" size={16} /></button></div>
          <div className="line-controls">
            <Stepper name={item.name} count={counts[item.name]} change={change} editable />
            <b>{lines.get(item.name) == null ? '—' : yen(lines.get(item.name))}</b>
          </div>
        </div>
      </div>)}
    </div> : <div className="empty-order">
      <EmptyBag />
      <strong>まだ商品がありません</strong>
      <p>メニューから商品を追加してください</p>
    </div>}
    <div className="checkout">
      <div className="subtotal">単品合計<strong>{subtotal === null ? '—' : yen(subtotal)}</strong></div>
      {subtotal !== null && regular !== null && regular !== subtotal &&
        <p className="hint">キャンペーン価格を反映しています（通常価格の合計 {yen(regular)}）。</p>}
      {order.some(item => item.grams) && <p className="hint">ポテトは合計量で計算するため、結果のサイズや個数が変わることがあります。</p>}
      <label className="match">
        <span>完全一致<span>（余りなし）</span></span>
        <input type="checkbox" role="switch" checked={exact} onChange={event => setExact(event.target.checked)} />
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="calculate" onClick={solve} disabled={!total || loading}><Icon name="calculator" size={22} />{loading ? '計算中…' : '最安の組み合わせを計算'}</button>
    </div>
  </>
}

function Modal({ label, className, close, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className={className} aria-label={label} onCancel={close} onClick={event => { if (event.target === ref.current) close() }}>
    <div className="modal-body">{children}</div>
  </dialog>
}
