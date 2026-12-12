import { readFileSync } from 'node:fs'

export function readCatalog(period) {
  return JSON.parse(readFileSync(new URL(`../config/menu_catalog_${period}.json`, import.meta.url), 'utf8'))
}

export function menu(id, name, basePrice, groups, extra = {}) {
  return {
    id, name, path: ['テスト'], base_price: basePrice, limit: -1, disabled: false,
    attributes: [], requires_any_attributes: [], groups, ...extra,
  }
}

export const pick = (count, ...options) => ({
  choose_count: count,
  options: options.map(option => typeof option === 'string' ? { name: option, price_delta: 0 } : option),
})

/** A, B, C を各100円で単品販売する小さなカタログ。 */
export function tinyCatalog(menus = []) {
  return {
    version: 5,
    items: ['A', 'B', 'C'],
    item_prices: { A: 100, B: 100, C: 100 },
    menus: [
      menu('single-a', 'A単品', 100, [pick(1, 'A')]),
      menu('single-b', 'B単品', 100, [pick(1, 'B')]),
      menu('single-c', 'C単品', 100, [pick(1, 'C')]),
      ...menus,
    ],
  }
}

/** localStorage と同じ getItem/setItem/removeItem を持つメモリ上のストレージ。 */
export function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
  }
}
