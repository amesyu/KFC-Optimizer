import React, { useState } from 'react'
import { POTATO_OPTION_NAMES, POTATO_VECTOR_NAME, MAX_INPUT_COUNT, isItemEnabled, isPathDisabled } from '../domain/catalog'
import { newOption, removeProduct, saveMenu, saveProduct, sellsItem } from '../domain/admin'
import { categories } from './menuItems'
import Icon from './Icon'

function Editor({ save, close, error, remove, children }) {
  return <form className="admin-form" onSubmit={event => { event.preventDefault(); save() }}>
    <div className="form-content">{children}</div>
    <footer>
      {error && <p className="form-error" role="alert">{error}</p>}
      {remove && <button className="remove-link" type="button" onClick={remove}><Icon name="trash" size={16} />削除</button>}
      <button type="button" className="secondary" onClick={close}>キャンセル</button>
      <button type="submit" className="primary">保存する</button>
    </footer>
  </form>
}

function Price({ value, onChange, label, required = true, extra = false }) {
  return <span className="price-field">
    <input type="number" min={extra ? undefined : 0} required={required} aria-label={label}
      value={value} onChange={event => onChange(event.target.value)} />
    <span>円</span>
  </span>
}

export function ProductForm({ catalog, product, category, commit, close, error }) {
  const original = product?.name
  const sales = catalog.menus.filter(menu => sellsItem(menu, original))
  const potato = POTATO_OPTION_NAMES.includes(original)
  const [form, setForm] = useState({
    name: original || '',
    category: product?.category || category || 'その他',
    price: product?.price ?? '',
    enabled: !catalog.disabled_items.includes(original),
    sell: !product || !!sales.length,
    sales: Object.fromEntries(sales.map(menu => [menu.id, !menu.disabled])),
    parent: catalog.item_parents[original] || '',
    quantity: product?.grams || catalog.item_quantities[original] || 1,
  })
  const change = patch => setForm({ ...form, ...patch })

  function remove() {
    if (window.confirm(`「${original}」と単品の販売設定を削除しますか？`)) {
      commit(() => removeProduct(catalog, original), '商品を削除しました')
    }
  }

  return <Editor close={close} error={error} remove={product && !potato ? remove : null}
    save={() => commit(() => saveProduct(catalog, product, form), '商品を保存しました')}>
    <div className="name-field">
      {product?.image && <img alt="" src={product.image} />}
      <label>商品名<input value={form.name} required readOnly={potato} placeholder="例）オリジナルチキン"
        onChange={event => change({ name: event.target.value })} /></label>
    </div>
    <div className="paired-fields">
      <label>カテゴリ
        <select aria-label="カテゴリ" value={form.category} onChange={event => change({ category: event.target.value })}>
          {Object.keys(categories).slice(1).map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <label>単品価格<Price label="単品価格" value={form.price} required={form.sell} onChange={price => change({ price })} /></label>
    </div>
    {sales.length > 0 && <p className="field-help">注文画面と単品販売の価格をまとめて変更します。セット価格は変わりません。</p>}
    {!sales.length && <label className="check-field">
      <input type="checkbox" checked={form.sell} onChange={event => change({ sell: event.target.checked })} />
      単品でも販売する
    </label>}
    <label className="check-field">
      <input type="checkbox" checked={form.enabled} onChange={event => change({ enabled: event.target.checked })} />
      注文画面とセットで使う
    </label>
    {potato && <p className="field-help">ポテトは1点を{product.grams}gとして計算します。</p>}
    <details className="more-fields">
      <summary>詳細設定</summary>
      {sales.map(sale => <label className="check-field" key={sale.id}>
        <input type="checkbox" checked={form.sales[sale.id]}
          onChange={event => change({ sales: { ...form.sales, [sale.id]: event.target.checked } })} />
        {sale.path[0]} ／ {sale.name}{sale.groups[0].options.length > 1 ? '（全種類共通）' : ''}
        {isPathDisabled(catalog, sale.path) && '・グループ停止中'}
      </label>)}
      {!potato && <>
        <p className="hint">他の商品と同じ単位で計算する場合は換算先を指定します。</p>
        <div className="paired-fields">
          <label>換算先
            <select value={form.parent} onChange={event => change({ parent: event.target.value, quantity: 1 })}>
              <option value="">換算しない</option>
              {catalog.items.filter(item => item !== original).map(item => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>1点あたりの数量<input type="number" min="1" max="1000" required value={form.quantity}
            onChange={event => change({ quantity: event.target.value === '' ? '' : Number(event.target.value) })} /></label>
        </div>
      </>}
    </details>
  </Editor>
}

const splitTags = text => text.split(/[,、，]/).map(value => value.trim()).filter(Boolean)
const replaceAt = (list, index, value) => list.map((current, i) => i === index ? value : current)
const removeAt = (list, index) => list.filter((_, i) => i !== index)

export function SetForm({ catalog, products, initial, adding, commit, duplicate, close, error }) {
  const [menu, setMenu] = useState(initial)
  const [tags, setTags] = useState(initial.attributes.join(', '))
  const [requires, setRequires] = useState(initial.requires_any_attributes.join(', '))
  const paths = [...new Set([...catalog.folders.map(folder => folder.path[0]), menu.path[0], 'セットメニュー'])]
  const knownTags = [...new Set(catalog.menus.filter(item => item.id !== menu.id).flatMap(item => item.attributes))]
  const change = patch => setMenu({ ...menu, ...patch })
  function addGroup(choice) {
    const group = { choose_count: 1, options: choice ? [newOption(), newOption()] : [newOption()] }
    change({ groups: [...menu.groups, group] })
  }
  function readMenu() {
    return {
      ...menu, base_price: Number(menu.base_price), limit: menu.limit === '' ? -1 : Number(menu.limit),
      attributes: splitTags(tags), requires_any_attributes: splitTags(requires),
      groups: menu.groups.map(group => ({
        ...group, choose_count: Number(group.choose_count),
        options: group.options.map(option => ({ ...option, price_delta: Number(option.price_delta) })),
      })),
    }
  }
  function remove() {
    if (window.confirm(`「${initial.name}」を削除しますか？`)) {
      commit(() => ({ ...catalog, menus: catalog.menus.filter(item => item.id !== menu.id) }), 'セットを削除しました')
    }
  }
  return <Editor close={close} error={error} remove={adding ? null : remove}
    save={() => commit(() => saveMenu(catalog, readMenu()), 'セットを保存しました')}>
    <label>セット名<input value={menu.name} required placeholder="例）チキンとポテトのセット"
      onChange={event => change({ name: event.target.value })} /></label>
    <div className="paired-fields">
      <label>カテゴリ
        <select value={menu.path[0]} onChange={event => {
          const category = event.target.value
          change({ category, path: category === initial.path[0] ? initial.path : [category] })
        }}>
          {paths.map(path => <option key={path}>{path}</option>)}
        </select>
      </label>
      <label>基本価格<Price label="基本価格" value={menu.base_price} onChange={base_price => change({ base_price })} /></label>
    </div>
    {isPathDisabled(catalog, menu.path) && <p className="field-help">このカテゴリは一括停止中です。「管理設定」の「販売グループ」から再開できます。</p>}
    {menu.groups.some(group => group.options.every(option => option.name && !isItemEnabled(catalog, option.name))) &&
      <p className="field-help">販売停止中の商品があるため、このセットは計算できません。単品の販売状態を確認してください。</p>}
    <div className="recipe-heading"><h3>セット内容</h3>
      {!adding && <button type="button" onClick={() => duplicate(readMenu())}><Icon name="copy" size={16} />複製して編集</button>}
    </div>
    {!menu.groups.length && <p className="hint">セットに入れる商品を追加してください。</p>}
    {menu.groups.map((group, index) => <Ingredient key={index} group={group} products={products}
      update={patch => change({ groups: replaceAt(menu.groups, index, { ...group, ...patch }) })}
      remove={() => change({ groups: removeAt(menu.groups, index) })} />)}
    <div className="recipe-actions">
      <button type="button" className="secondary" onClick={() => addGroup(false)}><Icon name="plus" size={16} />商品を追加</button>
      <button type="button" className="secondary" onClick={() => addGroup(true)}><Icon name="plus" size={16} />選べる商品を追加</button>
    </div>
    <label className="check-field"><input type="checkbox" checked={!menu.disabled}
      onChange={event => change({ disabled: !event.target.checked })} />販売する</label>
    <details className="more-fields">
      <summary>個数制限・購入条件</summary>
      <label>注文できる上限<input type="number" min="0" max={MAX_INPUT_COUNT} value={menu.limit === -1 ? '' : menu.limit}
        placeholder="制限なし" onChange={event => change({ limit: event.target.value })} /></label>
      <label>このセットのタグ<input value={tags} onChange={event => setTags(event.target.value)} placeholder="例）パック・バーレル" /></label>
      <label>同時購入が必要なタグ<input value={requires} onChange={event => setRequires(event.target.value)} /></label>
      <p className="hint">複数のタグはカンマで区切ります。いずれかのタグを持つメニューと一緒に注文する場合だけ、このセットを使えます。このセット自身のタグは同時購入の条件にできません。</p>
      {knownTags.length > 0 && <p className="hint">登録済みのタグ：{knownTags.join('、')}</p>}
    </details>
  </Editor>
}

function Ingredient({ group, products, update, remove }) {
  const choices = group.options.length > 1
  const [expanded, setExpanded] = useState(group.options.some(option => !option.name))
  const open = expanded || group.options.some(option => !option.name || option.price_delta === '')
  const label = group.options.map(option => {
    if (!option.name) return ''
    const delta = Number(option.price_delta)
    return option.name + (delta ? ` (${delta > 0 ? '+' : ''}${delta}円)` : '')
  }).filter(Boolean).join(' / ')
  const quantity = <label className="unit-count">
    <input aria-label={choices ? '選ぶ点数' : '個数'} type="number" required min="1" max={MAX_INPUT_COUNT}
      value={group.choose_count} onChange={event => update({ choose_count: event.target.value })} />点
  </label>
  const removeButton = <button type="button" className="icon-button" aria-label="セットから外す" onClick={remove}><Icon name="trash" size={17} /></button>

  function selectItem(option, index) {
    return <select aria-label="商品を選択" required value={option.name}
      onChange={event => update({ options: replaceAt(group.options, index, { ...newOption(event.target.value), price_delta: option.price_delta }) })}>
      <option value="">商品を選択</option>
      {products.map(item => <option key={item.name}>{item.name}</option>)}
      {option.name === POTATO_VECTOR_NAME && <option>{option.name}</option>}
    </select>
  }

  if (!choices) {
    const option = group.options[0]
    return <div className="fixed-item">
      {selectItem(option, 0)}{quantity}{removeButton}
      {option.price_delta !== 0 && <label>追加料金<Price extra value={option.price_delta}
        onChange={price_delta => update({ options: [{ ...option, price_delta }] })} /></label>}
    </div>
  }

  return <div className="choice-block">
    <div className="choice-heading">
      <button type="button" aria-expanded={open} onClick={() => setExpanded(!open)}>
        <Icon name={open ? 'down' : 'right'} size={16} />{group.options.length}種類から選択
      </button>
      {quantity}{removeButton}
    </div>
    {!open ? <button type="button" className="choice-summary" onClick={() => setExpanded(true)}>{label || '商品を選択'}</button>
      : <>
        <div className="choice-row choice-labels"><span>商品</span><span>追加料金</span></div>
        {group.options.map((option, index) => <div className="choice-row" key={index}>
          {selectItem(option, index)}
          <Price extra label="追加料金" value={option.price_delta}
            onChange={price_delta => update({ options: replaceAt(group.options, index, { ...option, price_delta }) })} />
          <button type="button" className="icon-button" aria-label="候補から外す"
            onClick={() => update({ options: removeAt(group.options, index) })}><Icon name="close" size={17} /></button>
        </div>)}
        <button type="button" className="add-option" onClick={() => update({ options: [...group.options, newOption()] })}>
          <Icon name="plus" size={16} />候補を追加
        </button>
      </>}
  </div>
}
