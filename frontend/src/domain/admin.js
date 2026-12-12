import { POTATO_OPTION_NAMES, POTATO_VECTOR_NAME } from './catalog.js'

export function isStandalone(menu) {
  return menu.kind !== 'set' && menu.groups.length === 1 && menu.groups[0].choose_count === 1 &&
    menu.groups[0].options.every(option => (option.quantity ?? 1) === 1) &&
    menu.limit === -1 && !menu.attributes.length && !menu.requires_any_attributes.length
}

export function sellsItem(menu, name) {
  return isStandalone(menu) && menu.groups[0].options.some(option => option.name === name)
}

export function setEnabled(catalog, name, enabled) {
  const disabled = new Set(catalog.disabled_items)
  if (enabled) disabled.delete(name)
  else disabled.add(name)
  return { ...catalog, disabled_items: [...disabled] }
}

export function newMenu(path) {
  return {
    id: 'menu-' + (crypto.randomUUID?.() ?? Date.now()), name: '', path, base_price: 0,
    limit: -1, groups: [], disabled: false, attributes: [], requires_any_attributes: [],
  }
}

// quantity は1回選んだときに入る個数。ポテトのグラム換算は item_quantities で行う。
export function newOption(name = '') {
  return { name, quantity: 1, price_delta: 0 }
}

export function saveMenu(catalog, menu) {
  if (!menu.name.trim()) throw new Error('メニュー名を入力してください。')
  if (!menu.groups.length) throw new Error('商品を1つ以上追加してください。')
  if (menu.groups.some(group => group.choose_count < 1)) throw new Error('商品の点数は1点以上にしてください。')
  const next = { ...menu, name: menu.name.trim(), kind: 'set' }
  const menus = catalog.menus.some(entry => entry.id === menu.id)
    ? catalog.menus.map(entry => entry.id === menu.id ? next : entry)
    : [...catalog.menus, next]
  return { ...catalog, menus }
}

// A single price can be represented by a menu base price or a size-specific extra.
function updateSale(menu, oldName, name, price, changePrice) {
  const sale = sellsItem(menu, oldName)
  const single = sale && menu.groups[0].options.length === 1
  const groups = menu.groups.map(group => ({
    ...group,
    options: group.options.map(option => {
      if (option.name !== oldName) return option
      const next = { ...option, name }
      if (sale && changePrice) next.price_delta = single ? 0 : price - menu.base_price
      return next
    }),
  }))
  return {
    ...menu, groups,
    base_price: single && changePrice ? price : menu.base_price,
    name: single && oldName !== name ? menu.name.replace(oldName, () => name) : menu.name,
  }
}

export function saveProduct(catalog, product, form) {
  const oldName = product?.name
  const name = form.name.trim()
  if (!name || name === POTATO_VECTOR_NAME || Object.hasOwn(Object.prototype, name)) {
    throw new Error('別の商品名を入力してください。')
  }
  if (oldName !== name && (catalog.items.includes(name) || POTATO_OPTION_NAMES.includes(name))) {
    throw new Error('同じ名前の商品があります。')
  }
  const price = form.price === '' ? null : Number(form.price)
  if (price === null && form.sell) throw new Error('単品価格を入力してください。')
  if (price !== null && (!Number.isInteger(price) || price < 0)) throw new Error('価格は0円以上の整数で入力してください。')
  const priceChanged = price != null && price !== product?.price
  const next = structuredClone(catalog)
  const existing = next.items.includes(oldName)
  if (existing) next.items[next.items.indexOf(oldName)] = name
  else next.items.push(name)

  next.item_categories ??= {}
  next.item_images ??= {}
  if (oldName && oldName !== name) {
    for (const field of ['item_prices', 'item_quantities', 'item_parents', 'item_categories', 'item_images']) {
      delete next[field][oldName]
    }
    next.disabled_items = next.disabled_items.filter(item => item !== oldName)
    for (const [child, parent] of Object.entries(next.item_parents)) {
      if (parent === oldName) next.item_parents[child] = name
    }
  }
  next.item_prices[name] = price
  next.item_categories[name] = form.category
  if (product?.file) next.item_images[name] = product.file
  next.item_quantities[name] = form.quantity
  if (form.parent) next.item_parents[name] = form.parent
  else delete next.item_parents[name]

  if (oldName && (oldName !== name || priceChanged)) {
    next.menus = next.menus.map(menu => updateSale(menu, oldName, name, price, priceChanged))
  }
  if (form.sales) {
    next.menus = next.menus.map(menu => Object.hasOwn(form.sales, menu.id)
      ? { ...menu, disabled: !form.sales[menu.id] } : menu)
  }
  if (form.sell && !next.menus.some(menu => sellsItem(menu, name))) {
    next.menus.push({
      ...newMenu(['単品']), name: name + '単品', base_price: price,
      groups: [{ choose_count: 1, options: [newOption(name)] }],
    })
  }
  return setEnabled(next, name, form.enabled)
}

export function removeProduct(catalog, name) {
  if (Object.values(catalog.item_parents).includes(name)) throw new Error('他の商品が換算に使っています。')
  const linked = catalog.menus.find(menu => !isStandalone(menu) &&
    menu.groups.some(group => group.options.some(option => option.name === name)))
  if (linked) throw new Error(`「${linked.name}」で使用中です。先にセットから外すか、販売を停止してください。`)
  const next = structuredClone(catalog)
  next.menus = next.menus.filter(menu => {
    if (!sellsItem(menu, name)) return true
    const group = menu.groups[0]
    group.options = group.options.filter(option => option.name !== name)
    return group.options.length > 0
  })
  next.items = next.items.filter(item => item !== name)
  for (const field of ['item_prices', 'item_quantities', 'item_parents', 'item_categories', 'item_images']) {
    if (next[field]) delete next[field][name]
  }
  return setEnabled(next, name, true)
}
