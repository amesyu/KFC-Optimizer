import React, { useEffect, useMemo, useRef, useState } from 'react'
import { editSlotOf, saveCatalog, savePreset } from '../catalogStore'
import { CatalogError, formatProblems, inspectCatalog, isItemEnabled, isPathDisabled } from '../domain/catalog'
import { isStandalone, newMenu, setEnabled } from '../domain/admin'
import { menuItems } from './menuItems'
import { ProductForm, SetForm } from './AdminForms'
import AdminSettings from './AdminSettings'
import Icon from './Icon'
import './admin.css'

const searchKey = value => value.normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 96))

function productRows(catalog, products) {
  return products.map(product => ({
    id: product.name, ...product, product,
    enabled: !catalog.disabled_items.includes(product.name),
    blocked: !isItemEnabled(catalog, catalog.item_parents[product.name]),
    blockedBy: catalog.item_parents[product.name],
  }))
}

function setRows(catalog, products) {
  const images = new Map(products.map(item => [item.name, item.image]))
  return catalog.menus.filter(menu => !isStandalone(menu)).map(menu => {
    const firstItem = menu.groups[0]?.options[0]?.name
    return {
      id: menu.id, name: menu.name, category: menu.path[0], price: menu.base_price,
      menu, image: images.get(firstItem), enabled: !menu.disabled,
      blocked: isPathDisabled(catalog, menu.path),
      unavailable: menu.limit === 0 || menu.groups.some(group => group.choose_count &&
        !group.options.some(option => isItemEnabled(catalog, option.name))),
    }
  })
}

export default function AdminCatalog({ catalog, presets, active, onPresetsChanged }) {
  const [sets, setSets] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [panel, setPanel] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(null)
  const products = useMemo(() => menuItems(catalog, true), [catalog])
  const singles = useMemo(() => productRows(catalog, products), [catalog, products])
  const bundles = useMemo(() => setRows(catalog, products), [catalog, products])
  const rows = sets ? bundles : singles
  const categories = [...new Set(rows.map(row => row.category))]
  const filter = categories.includes(category) ? category : ''
  const search = searchKey(query.trim())
  const visible = rows.filter(row => (!filter || row.category === filter) && searchKey(row.name).includes(search))

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(timer)
  }, [notice])

  function show(next) {
    setError('')
    setNotice('')
    setPanel(next)
  }

  function resetFilters() {
    setCategory('')
    setQuery('')
  }

  function finish(id, message) {
    onPresetsChanged(id)
    if (panel?.adding || panel?.type === 'settings') resetFilters()
    show(null)
    setPending(null)
    setNotice(message)
  }

  // すべての変更はここを通る。異常データは保存せず、入力ミスの可能性がある内容は確認してから保存する。
  // overwrite: 保存先の編集版を置き換えることを確認済み / confirmed: 警告を確認済み
  function commit(change, message = '変更を保存しました', { overwrite = false, confirmed = false } = {}) {
    try {
      const report = inspectCatalog(change())
      if (report.errors.length) throw new CatalogError(report.errors)
      if (!confirmed) {
        // 文言ではなくキーで比べ、金額や件数が変わっただけの警告を再表示しない。
        const known = new Set(inspectCatalog(catalog).warningKeys)
        const added = report.warnings.filter((_, index) => !known.has(report.warningKeys[index]))
        if (added.length && !window.confirm(`次の点を確認してください。\n\n${formatProblems(added)}\n\nこのまま保存しますか？`)) return
      }
      // 自分で保存したプリセットを編集しているときは、そのプリセットを更新する。
      if (!overwrite && !active.builtIn && !active.local) {
        return finish(savePreset(active.name, report.catalog, active.id).id, message)
      }
      // 標準版から編集を始めたとき、既存の編集版を黙って置き換えない。
      const slot = editSlotOf(report.catalog)
      const existing = presets.find(preset => preset.id === slot.id)
      if (!overwrite && existing && active.id !== slot.id) {
        setPending({ catalog: report.catalog, message, slot, existing })
        return
      }
      finish(saveCatalog(report.catalog), message)
    } catch (exception) {
      setError(exception.message)
    }
  }

  function resolvePending(choice, presetName = '') {
    const { catalog: next, message, slot } = pending
    if (choice === 'open') return finish(slot.id, `「${slot.name}」を開きました。今回の変更は保存していません`)
    if (choice === 'overwrite') return finish(saveCatalog(next), message)
    const name = presetName.trim()
    if (presets.some(preset => preset.name === name)) throw new Error('同じ名前のプリセットがあります。別の名前を入力してください。')
    const saved = savePreset(name, next)
    finish(saved.id, `「${saved.name}」として保存しました`)
  }

  function toggle(row) {
    const message = row.name + (row.enabled ? 'の販売を停止しました' : 'の販売を再開しました')
    commit(() => row.menu
      ? { ...catalog, menus: catalog.menus.map(menu => menu.id === row.id ? { ...menu, disabled: row.enabled } : menu) }
      : setEnabled(catalog, row.name, !row.enabled), message)
  }

  function openBlocker(row) {
    const parent = singles.find(item => item.name === row.blockedBy)
    if (parent) edit(parent)
    else show({ type: 'settings', groups: true })
  }

  function edit(row) {
    show(sets
      ? { type: 'set', menu: row?.menu ?? newMenu([filter || 'セットメニュー']), adding: !row }
      : { type: 'product', product: row?.product, adding: !row })
  }

  function duplicate(menu) {
    show({ type: 'set', adding: true, menu: { ...menu, id: newMenu(menu.path).id, name: menu.name + '（コピー）' } })
  }

  const title = panel?.type === 'settings' ? '管理設定'
    : (panel?.type === 'set' ? 'セット' : '単品') + (panel?.adding ? 'を追加' : 'を編集')

  return <div className="admin-page">
    <div className="manage-heading">
      <h2 className="page-title">メニュー管理</h2>
      <div className="manage-actions">
        <button className="secondary" onClick={() => show({ type: 'settings' })}><Icon name="tools" size={17} />管理設定</button>
        <button className="primary" onClick={() => edit()}><Icon name="plus" size={19} />{sets ? 'セット' : '単品'}を追加</button>
      </div>
    </div>

    <section className="card inventory">
      <div className="inventory-bar">
        <div className="inventory-tabs">
          {['単品', 'セット・パック'].map((label, index) =>
            <button key={label} aria-pressed={sets === !!index}
              onClick={() => { setSets(!!index); resetFilters(); setError('') }}>
              {label}<span>{index ? bundles.length : singles.length}</span>
            </button>)}
        </div>
        <div className="inventory-filter">
          <label className="search">
            <Icon name="search" size={18} />
            <input type="search" aria-label="名前で検索" placeholder={sets ? 'セット名で検索' : '商品名で検索'}
              value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <select aria-label="カテゴリで絞り込み" value={filter} onChange={event => setCategory(event.target.value)}>
            <option value="">すべてのカテゴリ</option>
            {categories.map(name => <option key={name}>{name}</option>)}
          </select>
        </div>
      </div>
      {!panel && error && <p className="form-error" role="alert">{error}</p>}
      <div className="inventory-row inventory-labels">
        <span>{sets ? 'セット名' : '商品名'}</span><span>カテゴリ</span><span>{sets ? '基本価格' : '単品価格'}</span><span>販売状態</span><span />
      </div>
      {visible.map(row => <div className="inventory-row" key={row.id}>
        <button className="row-product" onClick={() => edit(row)}>
          {row.image && <img src={row.image} alt="" />}
          <span>{row.name}<small>{row.category}</small></span>
        </button>
        <span className="row-category">{row.category}</span>
        <b className="row-price">{row.price == null ? '未設定' : '¥' + row.price.toLocaleString('ja-JP')}</b>
        <div className="row-state">
          {row.blocked || row.unavailable
            ? <button className="blocked" onClick={() => row.blocked ? openBlocker(row) : edit(row)}>
                {row.blocked ? '一括停止中' : '条件を確認'}
              </button>
            : <button className="sale-toggle" role="switch" aria-label={row.name + 'の販売'} aria-checked={row.enabled} onClick={() => toggle(row)}>
                <i />{row.enabled ? '販売中' : '停止中'}
              </button>}
        </div>
        <button className="edit-row" aria-label={row.name + 'を編集'} onClick={() => edit(row)}>
          <Icon name="edit" size={16} /><span>編集</span>
        </button>
      </div>)}
      {!visible.length && <div className="inventory-empty">
        <p>該当する{sets ? 'セット' : '商品'}がありません</p>
        {(filter || query) && <button className="secondary" onClick={resetFilters}>絞り込みを解除</button>}
      </div>}
    </section>

    {notice && <div className="notice" role="status"><Icon name="check" size={17} />{notice}</div>}
    {panel && <AdminDialog key={panel.menu?.id || panel.type} title={title} close={() => show(null)}>
      {panel.type === 'settings'
        ? <AdminSettings {...{ catalog, presets, active, onPresetsChanged, commit, error }} groups={panel.groups} close={() => { resetFilters(); show(null) }} />
        : panel.type === 'product'
          ? <ProductForm {...{ catalog, commit, error }} close={() => show(null)} product={panel.product} category={filter} />
          : <SetForm {...{ catalog, products, commit, duplicate, error }} close={() => show(null)} initial={panel.menu} adding={panel.adding} />}
    </AdminDialog>}
    {pending && <AdminDialog key="save-target" title="保存先を選択" close={() => setPending(null)}>
      <SaveTarget pending={pending} active={active} resolve={resolvePending} cancel={() => setPending(null)} />
    </AdminDialog>}
  </div>
}

function SaveTarget({ pending, active, resolve, cancel }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const { slot, existing } = pending

  function run(choice, presetName) {
    try {
      resolve(choice, presetName)
    } catch (exception) {
      setError(exception.message)
    }
  }

  return <div className="form-content choice-dialog">
    <p>「{active.name}」を編集しました。保存先の「{slot.name}」には、以前の編集内容がすでに保存されています。</p>
    {existing.broken && <p className="form-warning">既存の「{slot.name}」は読み込めない状態です。上書きしても以前のデータは端末内に退避されます。</p>}
    <div className="choice-actions">
      {!existing.broken && <button type="button" className="secondary" onClick={() => run('open')}>
        「{slot.name}」を開く<small>今回の変更は保存せず、以前の編集内容に切り替えます</small>
      </button>}
      <form className="setting-row" onSubmit={event => { event.preventDefault(); run('new', name) }}>
        <input aria-label="新しいプリセット名" placeholder="新しいプリセット名" value={name} onChange={event => setName(event.target.value)} />
        <button className="secondary" disabled={!name.trim()}>新しいプリセットとして保存</button>
      </form>
      <button type="button" className="danger" onClick={() => {
        if (window.confirm(`「${slot.name}」の以前の編集内容を、今回の内容で置き換えますか？`)) run('overwrite')
      }}>
        「{slot.name}」を上書き<small>以前の編集内容は置き換わります</small>
      </button>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <footer><button type="button" className="secondary" onClick={cancel}>キャンセル</button></footer>
  </div>
}

function AdminDialog({ title, close, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog className="admin-dialog" aria-label={title} ref={ref} onCancel={close}>
    <header><h2>{title}</h2><button className="icon-button" aria-label="閉じる" onClick={close}><Icon name="close" /></button></header>
    {children}
  </dialog>
}
