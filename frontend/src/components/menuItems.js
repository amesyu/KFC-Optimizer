import { isItemEnabled, isMenuEnabled, itemVector, purchasableVectors, POTATO_OPTION_NAMES, POTATO_QUANTITIES, POTATO_VECTOR_NAME } from '../domain/catalog.js'

export const SHOW_MENU_PHOTOS = false

export const yen = value => '¥' + value.toLocaleString('ja-JP')

export const categories = {
  すべて: 'grid',
  チキン: 'chicken',
  バーガー: 'burger',
  ツイスター: 'wrap',
  サイド: 'fries',
  ドリンク: 'drink',
  その他: 'more',
}

const products = {
  オリジナルチキン: ['チキン', 'chicken.webp'],
  骨なしケンタッキー: ['チキン', 'boneless.webp'],
  レモン香るパリパリ旨塩チキン: ['チキン', 'lemon.webp'],
  クリスピー: ['チキン', 'tenders.webp'],
  ナゲット: ['チキン', 'nuggets.webp'],
  ポテトS: ['サイド', 'fries-s.webp'],
  ポテトL: ['サイド', 'fries-l.webp'],
  BOXポテト: ['サイド', 'fries-box.webp'],
  ビスケット: ['サイド', 'biscuit.webp'],
  コールスローS: ['サイド', 'coleslaw.webp'],
  コールスローM: ['サイド', 'coleslaw.webp'],
  チョコパイ: ['サイド', 'pie.webp'],
  チキンフィレバーガー: ['バーガー', 'filet.webp'],
  チーズチキンフィレバーガー: ['バーガー', 'cheese.webp'],
  ダブルチキンフィレバーガー: ['バーガー', 'double.webp'],
  和風チキンカツバーガー: ['バーガー', 'katsu.webp'],
  辛口チキンフィレバーガー: ['バーガー', 'spicy.webp'],
  竜田バーガー: ['バーガー', 'tatsuta.webp'],
  てりやきツイスター: ['ツイスター', 'teriyaki.webp'],
  ペッパーマヨツイスター: ['ツイスター', 'pepper.webp'],
  ドリンクS: ['ドリンク', 'cola.webp'],
  ドリンクM: ['ドリンク', 'cola.webp'],
  ドリンクL: ['ドリンク', 'cola.webp'],
  ホットコーヒー: ['ドリンク', 'coffee.webp'],
  リプトンホットティー: ['ドリンク', 'tea.webp'],
  'ちゅる～りぃ(ブルーハワイ)': ['ドリンク', 'blue.webp'],
  キッズグッズ: ['その他', 'kids.webp'],
}

// 単品1点を買えるメニューごとの価格。キャンペーンは個数制限があるため、メニュー単位の上限も持つ。
// 管理画面の単品価格は通常価格のまま、注文画面には販売中の特価も反映する。
function standaloneTiers(catalog, includePromotions) {
  const tiers = new Map()
  for (const menu of catalog.menus) {
    if ((menu.kind === 'set' && !(includePromotions && menu.promotion)) ||
        menu.groups.length !== 1 || menu.groups[0].choose_count !== 1 ||
        menu.requires_any_attributes.length || menu.limit === 0 || !isMenuEnabled(catalog, menu)) continue
    for (const option of menu.groups[0].options) {
      if ((option.quantity ?? 1) !== 1 || !isItemEnabled(catalog, option.name)) continue
      const tier = { menuId: menu.id, price: menu.base_price + option.price_delta, limit: menu.limit, promotion: menu.kind === 'set' }
      tiers.set(option.name, [...(tiers.get(option.name) || []), tier])
    }
  }
  tiers.forEach(list => list.sort((left, right) => left.price - right.price))
  return tiers
}

export function menuItems(catalog, includeDisabled = false) {
  const tiers = standaloneTiers(catalog, !includeDisabled)
  // 販売グループの停止や購入条件も考慮し、実際に買えない商品は注文画面に出さない。
  const purchasable = includeDisabled ? null : purchasableVectors(catalog)
  const names = new Set(catalog.items)
  if (names.delete(POTATO_VECTOR_NAME) && (includeDisabled || isItemEnabled(catalog, POTATO_VECTOR_NAME))) {
    POTATO_OPTION_NAMES.forEach(name => names.add(name))
  }
  return [...names]
    .filter(name => includeDisabled || (isItemEnabled(catalog, name) && purchasable.has(itemVector(catalog, name))))
    .map(name => {
      const [defaultCategory, defaultFile] = Object.hasOwn(products, name) ? products[name] : ['その他']
      const custom = catalog.item_categories?.[name]
      const category = custom !== 'すべて' && Object.hasOwn(categories, custom) ? custom : defaultCategory
      const file = catalog.item_images?.[name] || defaultFile
      const itemTiers = tiers.get(name) || []
      const cheapest = itemTiers[0]
      return {
        name, category, file,
        grams: POTATO_OPTION_NAMES.includes(name) ? catalog.item_quantities[name] ?? POTATO_QUANTITIES[name] : null,
        image: SHOW_MENU_PHOTOS && file && import.meta.env.BASE_URL + 'images/menu/' + file,
        price: includeDisabled ? catalog.item_prices[name] ?? cheapest?.price : cheapest?.price ?? catalog.item_prices[name],
        tiers: itemTiers,
        fallbackPrice: catalog.item_prices[name] ?? null,
        setOnly: !includeDisabled && !itemTiers.length,
        limitNote: cheapest && cheapest.limit > 0 ? `${cheapest.limit}点まで` : null,
      }
    })
}

/**
 * 単品で買った場合の参考価格。個数制限のあるキャンペーン価格は上限まで使い、残りは次に安い価格で数える。
 * promotions=false では通常価格だけで計算する。価格が分からない商品があれば total は null。
 */
export function priceOrder(order, counts, promotions = true) {
  const used = new Map()
  const lines = new Map()
  let total = 0
  for (const item of order) {
    let need = counts[item.name] || 0
    let cost = 0
    for (const tier of item.tiers || []) {
      if (!need) break
      if (!promotions && tier.promotion) continue
      const left = tier.limit === -1 ? need : Math.max(0, tier.limit - (used.get(tier.menuId) || 0))
      const take = Math.min(left, need)
      if (!take) continue
      cost += take * tier.price
      need -= take
      if (tier.limit !== -1) used.set(tier.menuId, (used.get(tier.menuId) || 0) + take)
    }
    const fallback = item.fallbackPrice ?? (item.tiers ? null : item.price)
    if (need && fallback == null) {
      lines.set(item.name, null)
      total = null
      continue
    }
    cost += need * (fallback ?? 0)
    lines.set(item.name, cost)
    if (total !== null) total += cost
  }
  return { total, lines }
}
