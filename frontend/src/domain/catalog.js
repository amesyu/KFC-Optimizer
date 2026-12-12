export const MAX_INPUT_COUNT = 100
export const MAX_TARGET_QUANTITY = 1000
export const MAX_TARGET_ITEMS = 100
export const MAX_GENERATED_VARIANTS = 100000
// カタログ全体で展開できる組み合わせ数。これを超えるとsolverの変数が多すぎる。
export const MAX_CATALOG_VARIANTS = 100000
export const WARN_CATALOG_VARIANTS = 20000
export const MAX_PRICE = 1000000
export const WARN_PRICE = 30000
export const WARN_OPTION_QUANTITY = 20
// v5: option.quantity は「1回選んだときに入る商品の個数」。ポテトのグラム換算は item_quantities だけで行う。
export const CATALOG_VERSION = 5
const MAX_LISTED_PROBLEMS = 8

const PATH_SEPARATOR = '\u001f'
const POTATO_VECTOR = 'ポテト(g)'
export const POTATO_QUANTITIES = { ポテトS: 80, ポテトL: 160, BOXポテト: 400 }
export const POTATO_VECTOR_NAME = POTATO_VECTOR
export const POTATO_OPTION_NAMES = Object.keys(POTATO_QUANTITIES)
const PREFERRED_ITEM_ORDER = [
  'オリジナルチキン', '骨なしケンタッキー', 'レモン香るパリパリ旨塩チキン', 'クリスピー', 'ナゲット',
  POTATO_VECTOR, 'ビスケット', 'コールスローS', 'コールスローM', 'チョコパイ',
  ...POTATO_OPTION_NAMES,
  'チキンフィレバーガー', 'チーズチキンフィレバーガー', 'ダブルチキンフィレバーガー', '和風チキンカツバーガー', '辛口チキンフィレバーガー', '竜田バーガー', 'てりやきツイスター', 'ペッパーマヨツイスター',
  'ドリンクS', 'ドリンクM', 'ドリンクL', 'ホットコーヒー', 'リプトンホットティー', 'ちゅる～りぃ(ブルーハワイ)', 'キッズグッズ',
]
const PREFERRED_FOLDER_ORDER = [
  'ランチメニュー', 'キャンペーン', 'セットメニュー', 'トクトクパック',
  'チキン単品', 'サイドメニュー', 'ドリンク', 'キッズメニュー', 'その他',
]
const PREFERRED_FOLDER_CHILD_ORDER = ['バーガー', 'ツイスター']
const PREFERRED_PRODUCT_FOLDER_ORDER = [
  'チキンフィレバーガー', 'チーズチキンフィレバーガー', 'ダブルチキンフィレバーガー',
  '和風チキンカツバーガー', '辛口チキンフィレバーガー', '竜田バーガー',
  'てりやきツイスター', 'ペッパーマヨツイスター',
]

export class CatalogError extends Error {
  constructor(errors) {
    const listed = errors.slice(0, MAX_LISTED_PROBLEMS)
    const rest = errors.length - listed.length
    super(listed.join('\n') + (rest > 0 ? `\nほか${rest}件の問題があります` : ''))
    this.name = 'CatalogError'
    this.errors = errors
  }
}

export function formatProblems(problems) {
  const listed = problems.slice(0, MAX_LISTED_PROBLEMS).map(problem => '・' + problem)
  const rest = problems.length - listed.length
  return listed.join('\n') + (rest > 0 ? `\n・ほか${rest}件` : '')
}

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isNonEmptyString = value => typeof value === 'string' && value.trim() !== ''

export function pathKey(path) {
  return path.join(PATH_SEPARATOR)
}

function cleanPath(path) {
  return path.map(segment => String(segment).trim()).filter(Boolean)
}

function normalizeItemName(name) {
  return POTATO_QUANTITIES[name] ? POTATO_VECTOR : name
}

function samePath(left, right) {
  return left.length === right.length && left.every((segment, index) => segment === right[index])
}

function orderItems(items) {
  const preferredRanks = new Map(PREFERRED_ITEM_ORDER.map((item, index) => [item, index]))
  return items
    .map((item, index) => ({ item, index }))
    .sort((left, right) => (preferredRanks.get(left.item) ?? PREFERRED_ITEM_ORDER.length + left.index) - (preferredRanks.get(right.item) ?? PREFERRED_ITEM_ORDER.length + right.index))
    .map(({ item }) => item)
}

function orderFolders(folders) {
  const rootRanks = new Map(PREFERRED_FOLDER_ORDER.map((name, index) => [name, index]))
  const childRanks = new Map(PREFERRED_FOLDER_CHILD_ORDER.map((name, index) => [name, index]))
  const productRanks = new Map(PREFERRED_PRODUCT_FOLDER_ORDER.map((name, index) => [name, index]))

  return folders
    .map((folder, index) => ({ folder, index }))
    .sort((left, right) => {
      const leftPath = left.folder.path
      const rightPath = right.folder.path
      for (let index = 0; index < Math.min(leftPath.length, rightPath.length); index += 1) {
        if (leftPath[index] === rightPath[index]) continue
        const ranks = index === 0 ? rootRanks : index === 1 ? childRanks : productRanks
        const leftRank = ranks.get(leftPath[index])
        const rightRank = ranks.get(rightPath[index])
        if (leftRank !== undefined || rightRank !== undefined) {
          if (leftRank === undefined) return 1
          if (rightRank === undefined) return -1
          return leftRank - rightRank
        }
        return left.index - right.index
      }
      return leftPath.length - rightPath.length || left.index - right.index
    })
    .map(({ folder }) => folder)
}

function folderPaths(menus) {
  const paths = new Map()
  menus.forEach(menu => {
    const path = cleanPath(menu.path)
    path.forEach((_, index) => {
      const folderPath = path.slice(0, index + 1)
      const key = pathKey(folderPath)
      if (!paths.has(key)) paths.set(key, folderPath)
    })
  })
  return [...paths.values()]
}

function legacyMenuPath(menu) {
  const category = String(menu.category || 'その他').trim() || 'その他'
  const productTypes = [
    'ダブルチキンフィレバーガー',
    'チーズチキンフィレバーガー',
    'チキンフィレバーガー',
    '和風チキンカツバーガー',
    '辛口チキンフィレバーガー',
    '竜田バーガー',
    'てりやきツイスター',
    'ペッパーマヨツイスター',
  ]
  const productType = productTypes.find(type => String(menu.name).includes(type))
  if (!productType) return [category]
  return [category, /バーガー/.test(productType) ? 'バーガー' : 'ツイスター', productType]
}

function inferItemPrices(menus, items) {
  const prices = {}
  menus.forEach(menu => {
    let itemName = null
    let quantity = 0
    let price = menu.base_price
    for (const group of menu.groups || []) {
      if (group.options?.length !== 1) {
        itemName = null
        break
      }
      const option = group.options[0]
      quantity += group.choose_count * option.quantity
      price += option.price_delta * group.choose_count
      itemName = option.name
    }
    if (menu.kind !== 'set' && itemName && quantity === 1 && items.includes(itemName) && Number.isInteger(price) && (prices[itemName] === undefined || price < prices[itemName])) {
      prices[itemName] = price
    }
  })
  return prices
}

// v4以前はポテトの選択肢にグラム数(80/160/400)が入っていたが、計算には使われていなかった。
function optionQuantity(option, legacy) {
  if (POTATO_QUANTITIES[option.name] && (legacy || option.quantity === undefined)) return 1
  return Number.isInteger(option.quantity) && option.quantity > 0 ? option.quantity : 1
}

export function normalizeCatalog(input) {
  const legacy = !(Number(input?.version) >= CATALOG_VERSION)
  const menus = (input?.menus || []).map((menu, index) => {
    const existingPath = Array.isArray(menu.path) ? cleanPath(menu.path) : []
    const legacyPath = legacyMenuPath(menu)
    const hasLegacyRootPath = existingPath.length === 1 && menu.category === existingPath[0]
    const hasLegacyFamilyPath = existingPath.length === 2 && legacyPath.length === 3 && samePath(existingPath, legacyPath.slice(0, 2))
    const path = !existingPath.length || hasLegacyRootPath || hasLegacyFamilyPath ? legacyPath : existingPath
    return {
      ...menu,
      id: menu.id || `menu-${index + 1}`,
      path: path.length ? path : ['その他'],
      disabled: menu.disabled === true,
      attributes: Array.isArray(menu.attributes) ? [...new Set(menu.attributes.map(String))] : [],
      requires_any_attributes: Array.isArray(menu.requires_any_attributes) ? [...new Set(menu.requires_any_attributes.map(String))] : [],
      groups: Array.isArray(menu.groups) ? menu.groups.map(group => ({
        ...group,
        options: Array.isArray(group.options) ? group.options.map(option => ({
          ...option,
          quantity: optionQuantity(option, legacy),
        })) : [],
      })) : [],
    }
  })
  const configuredFolders = Array.isArray(input?.folders) ? input.folders : []
  const folderMap = new Map()
  const configuredPaths = configuredFolders.flatMap(folder => {
    const path = cleanPath(folder.path || [])
    return path.map((_, index) => path.slice(0, index + 1))
  })
  ;[...configuredPaths, ...folderPaths(menus)].forEach(path => {
    if (path.length && !folderMap.has(pathKey(path))) folderMap.set(pathKey(path), path)
  })
  const states = new Map(configuredFolders.map(folder => [pathKey(cleanPath(folder.path || [])), folder.disabled === true]))
  const sourceItems = Array.isArray(input?.items) ? [...new Set(input.items)] : []
  POTATO_OPTION_NAMES.forEach(name => {
    if (sourceItems.includes(name) && !sourceItems.includes(POTATO_VECTOR)) sourceItems.unshift(POTATO_VECTOR)
  })
  const disabledItems = Array.isArray(input?.disabled_items) ? [...new Set(input.disabled_items)] : []
  const inferredPrices = inferItemPrices(menus, sourceItems)
  const configuredPrices = input?.item_prices && typeof input.item_prices === 'object' ? input.item_prices : {}
  const itemPrices = Object.fromEntries(sourceItems.map(item => [
    item,
    Number.isInteger(configuredPrices[item]) && configuredPrices[item] >= 0
      ? configuredPrices[item]
      : inferredPrices[item] ?? null,
  ]))
  const configuredQuantities = input?.item_quantities && typeof input.item_quantities === 'object' ? input.item_quantities : {}
  const itemQuantities = Object.fromEntries(sourceItems.map(item => [
    item,
    Number.isInteger(configuredQuantities[item]) && configuredQuantities[item] > 0
      ? configuredQuantities[item]
      : POTATO_QUANTITIES[item] || 1,
  ]))
  const configuredParents = input?.item_parents && typeof input.item_parents === 'object' ? input.item_parents : {}
  const defaultParents = Object.fromEntries(POTATO_OPTION_NAMES
    .filter(item => sourceItems.includes(item))
    .map(item => [item, POTATO_VECTOR]))
  const itemParents = Object.fromEntries(Object.entries({ ...defaultParents, ...configuredParents })
    .filter(([item, parent]) => sourceItems.includes(item) && sourceItems.includes(parent) && item !== parent))
  return {
    ...input,
    version: CATALOG_VERSION,
    hierarchy_seeded: true,
    item_order_seeded: true,
    items: input?.item_order_seeded === true ? sourceItems : orderItems(sourceItems),
    item_prices: itemPrices,
    item_quantities: itemQuantities,
    item_parents: itemParents,
    disabled_items: disabledItems,
    menus,
    folders: input?.folder_order_seeded === true
      ? [...folderMap.entries()].map(([key, path]) => ({ path, disabled: states.get(key) === true }))
      : orderFolders([...folderMap.entries()].map(([key, path]) => ({ path, disabled: states.get(key) === true }))),
    folder_order_seeded: true,
  }
}

const MENU_TAG_FIELDS = { attributes: 'このセットのタグ', requires_any_attributes: '同時購入が必要なタグ' }

function menuLabel(menu, index) {
  return isNonEmptyString(menu?.name) ? `「${menu.name}」` : `${index + 1}番目のメニュー`
}

// 正規化で黙って補正される前に、元データの型の誤りを検出する。
function inspectRawMenus(input, errors) {
  input.menus.forEach((menu, index) => {
    const label = menuLabel(menu, index)
    if (!isPlainObject(menu)) {
      errors.push(`${label}の形式が不正です`)
      return
    }
    for (const [field, name] of Object.entries(MENU_TAG_FIELDS)) {
      const value = menu[field]
      if (value !== undefined && !(Array.isArray(value) && value.every(isNonEmptyString))) {
        errors.push(`${label}の${name}（${field}）は、タグ名の配列で指定してください`)
      }
    }
    if (menu.disabled !== undefined && typeof menu.disabled !== 'boolean') {
      errors.push(`${label}の販売状態（disabled）は true か false で指定してください`)
    }
    if (menu.path !== undefined && !Array.isArray(menu.path)) errors.push(`${label}の階層（path）は配列で指定してください`)
    if (!Array.isArray(menu.groups)) {
      errors.push(`${label}のセット内容（groups）は配列で指定してください`)
      return
    }
    menu.groups.forEach(group => {
      if (!isPlainObject(group) || !Array.isArray(group.options)) {
        errors.push(`${label}の選択肢（options）は配列で指定してください`)
        return
      }
      group.options.forEach(option => {
        if (!isPlainObject(option)) {
          errors.push(`${label}の選択肢の形式が不正です`)
          return
        }
        if (option.quantity !== undefined && !(Number.isInteger(option.quantity) && option.quantity > 0 && option.quantity <= MAX_TARGET_QUANTITY)) {
          errors.push(`${label}の「${option.name}」の数量は1〜${MAX_TARGET_QUANTITY}の整数で指定してください`)
        }
      })
    })
  })
}

function inspectRawFolders(input, errors) {
  if (input.folders === undefined) return
  if (!Array.isArray(input.folders)) {
    errors.push('階層（folders）は配列で指定してください')
    return
  }
  input.folders.forEach((folder, index) => {
    if (!isPlainObject(folder) || !Array.isArray(folder.path ?? [])) errors.push(`${index + 1}番目の階層（folders）の形式が不正です。path は配列で指定してください`)
  })
}

function inspectItemMaps(input, catalog, errors) {
  const knownItems = new Set(catalog.items)
  const fields = [
    ['item_prices', '単品価格', value => value === null || (Number.isInteger(value) && value >= 0 && value <= MAX_PRICE), `null または0〜${MAX_PRICE.toLocaleString()}円の整数`],
    ['item_quantities', '1点あたりの数量', value => Number.isInteger(value) && value > 0 && value <= MAX_TARGET_QUANTITY, `1〜${MAX_TARGET_QUANTITY}の整数`],
    ['item_parents', '換算先', value => typeof value === 'string', '単品名'],
  ]
  for (const [field, name, valid, expected] of fields) {
    const values = input[field]
    if (values === undefined || values === null) continue
    if (!isPlainObject(values)) {
      errors.push(`${name}（${field}）の形式が不正です`)
      continue
    }
    Object.entries(values).forEach(([item, value]) => {
      // 削除済みの単品に残った設定は正規化で取り除く。
      if (!knownItems.has(item)) return
      if (!valid(value)) errors.push(`「${item}」の${name}は${expected}で指定してください`)
      else if (field === 'item_parents' && (value === item || !knownItems.has(value))) {
        errors.push(`「${item}」の換算先「${value}」が単品として登録されていません`)
      }
    })
  }
}

function groupCombinations(optionCount, chooseCount, limit) {
  let combinations = 1
  for (let i = 1; i <= chooseCount; i += 1) {
    combinations = combinations * (optionCount + i - 1) / i
    if (combinations > limit) return Infinity
  }
  return Math.round(combinations)
}

function menuVariantCount(menu, options = group => group.options) {
  let variants = 1
  for (const group of menu.groups) {
    variants *= groupCombinations(options(group).length, group.choose_count, MAX_GENERATED_VARIANTS)
    if (variants > MAX_GENERATED_VARIANTS) return Infinity
  }
  return variants
}

function menuPriceRange(menu) {
  return menu.groups.reduce(([low, high], group) => {
    const deltas = group.options.map(option => option.price_delta)
    return [low + group.choose_count * Math.min(...deltas), high + group.choose_count * Math.max(...deltas)]
  }, [menu.base_price, menu.base_price])
}

function inspectMenu(catalog, menu, knownItems, knownFolders, errors, warnings) {
  const label = `「${menu.name}」`
  if (!isNonEmptyString(menu.name)) errors.push('メニュー名が空のメニューがあります')
  if (!(menu.path.length > 0 && menu.path.every(isNonEmptyString))) errors.push(`${label}の階層名が不正です`)
  else menu.path.forEach((_, index) => {
    if (!knownFolders.has(pathKey(menu.path.slice(0, index + 1)))) errors.push(`${label}の階層が登録されていません: ${menu.path.join('/')}`)
  })
  let valid = true
  if (!(Number.isInteger(menu.base_price) && menu.base_price >= 0 && menu.base_price <= MAX_PRICE)) {
    errors.push(`${label}の基本価格は0〜${MAX_PRICE.toLocaleString()}円の整数にしてください`)
    valid = false
  }
  if (!(menu.limit === -1 || (Number.isInteger(menu.limit) && menu.limit >= 0 && menu.limit <= MAX_INPUT_COUNT))) {
    errors.push(`${label}の注文できる上限は0〜${MAX_INPUT_COUNT}の整数か、制限なし(-1)にしてください`)
  }
  menu.groups.forEach(group => {
    if (!group.options.length) {
      errors.push(`${label}に選択肢が空の商品グループがあります`)
      valid = false
    }
    if (!(Number.isInteger(group.choose_count) && group.choose_count >= 0 && group.choose_count <= MAX_INPUT_COUNT)) {
      errors.push(`${label}の選ぶ点数は0〜${MAX_INPUT_COUNT}の整数にしてください`)
      valid = false
    }
    group.options.forEach(option => {
      if (!isNonEmptyString(option.name)) {
        errors.push(`${label}の選択肢に単品名を入力してください`)
        valid = false
      } else if (!knownItems.has(normalizeItemName(option.name)) && !POTATO_OPTION_NAMES.includes(option.name)) {
        errors.push(`${label}に未登録の単品があります: ${option.name}`)
      }
      if (!(Number.isInteger(option.price_delta) && Math.abs(option.price_delta) <= MAX_PRICE)) {
        errors.push(`${label}の「${option.name}」の追加料金は±${MAX_PRICE.toLocaleString()}円以内の整数にしてください`)
        valid = false
      }
      if (option.quantity > WARN_OPTION_QUANTITY) {
        warnings.push({ key: `quantity:${menu.id}:${option.name}`, message: `${label}の「${option.name}」は1回選ぶと${option.quantity}個入ります。数量を確認してください` })
      }
    })
  })
  if (!valid) return

  if (menuVariantCount(menu) > MAX_GENERATED_VARIANTS) {
    errors.push(`${label}の組み合わせが多すぎます。選ぶ点数や候補を減らしてください。`)
    return
  }
  // 割引用のマイナス追加料金は認めるが、どの組み合わせでも合計が0円未満にならないようにする。
  const [low, high] = menuPriceRange(menu)
  if (low < 0) {
    errors.push(`${label}は追加料金の組み合わせによって合計が${low.toLocaleString()}円になります。どの組み合わせでも0円以上になるようにしてください`)
  } else if (low === 0 && menu.groups.some(group => group.choose_count > 0)) {
    warnings.push({ key: `free:${menu.id}`, message: `${label}は0円で購入できる組み合わせがあります` })
  }
  if (high > MAX_PRICE) errors.push(`${label}の合計価格が${MAX_PRICE.toLocaleString()}円を超えます`)
  else if (high > WARN_PRICE) warnings.push({ key: `price:${menu.id}`, message: `${label}の価格が${high.toLocaleString()}円になる組み合わせがあります。桁を確認してください` })
  if (!menu.groups.some(group => group.choose_count > 0)) warnings.push({ key: `empty:${menu.id}`, message: `${label}には商品が含まれていません` })
}

// タグXを持つメニューがタグYを購入条件にしているとき、X→Yの依存とみなす。
// 依存が循環すると、条件付きメニュー同士で購入条件を満たしてしまう。
function inspectTagDependencies(menus, errors, warnings) {
  const providers = new Set(menus.flatMap(menu => menu.attributes))
  const edges = new Map()
  for (const menu of menus) {
    const own = menu.requires_any_attributes.filter(tag => menu.attributes.includes(tag))
    if (own.length) {
      errors.push(`「${menu.name}」は自分のタグ「${own.join('、')}」を同時購入の条件にしているため、単独で条件を満たしてしまいます`)
    }
    for (const tag of menu.requires_any_attributes) {
      if (!providers.has(tag)) warnings.push({ key: `tag:${menu.id}:${tag}`, message: `「${menu.name}」の購入条件のタグ「${tag}」を持つメニューがありません。このメニューは計算に使われません` })
    }
    for (const attribute of menu.attributes) {
      for (const tag of menu.requires_any_attributes) {
        if (attribute === tag) continue
        if (!edges.has(attribute)) edges.set(attribute, new Map())
        edges.get(attribute).set(tag, menu.name)
      }
    }
  }
  const state = new Map()
  const reported = new Set()
  function visit(tag, trail) {
    state.set(tag, 'visiting')
    for (const [next, menuName] of edges.get(tag) || []) {
      const step = [...trail, { tag, menuName }]
      if (state.get(next) === 'visiting') {
        const cycle = step.slice(step.findIndex(entry => entry.tag === next))
        const key = cycle.map(entry => entry.tag).sort().join('\u0000')
        if (!reported.has(key)) {
          reported.add(key)
          errors.push(`購入条件のタグが循環しています（${cycle.map(entry => `「${entry.menuName}」`).join('→')}）。条件付きメニュー同士で条件を満たせてしまいます`)
        }
      } else if (!state.has(next)) visit(next, step)
    }
    state.set(tag, 'done')
  }
  for (const tag of edges.keys()) if (!state.has(tag)) visit(tag, [])
}

function inspectSemantics(catalog, errors, warnings) {
  const knownItems = new Set(catalog.items)
  const knownFolders = new Set(catalog.folders.map(folder => pathKey(folder.path)))
  for (const menu of catalog.menus) inspectMenu(catalog, menu, knownItems, knownFolders, errors, warnings)
  // solverに渡るのは販売中のメニューだけなので、全体の上限も販売中のメニューで数える。
  const total = errors.length ? 0 : enabledVariantCount(catalog)
  if (total > MAX_CATALOG_VARIANTS) {
    errors.push(`カタログ全体の組み合わせが${total.toLocaleString()}件あり、上限の${MAX_CATALOG_VARIANTS.toLocaleString()}件を超えています。選択肢の多いセットを減らしてください`)
  } else if (total > WARN_CATALOG_VARIANTS) {
    warnings.push({ key: 'variants', message: `カタログ全体の組み合わせが${total.toLocaleString()}件あります。計算に時間がかかる場合があります` })
  }
  inspectTagDependencies(catalog.menus, errors, warnings)

  const names = new Map()
  catalog.menus.forEach(menu => names.set(menu.name, (names.get(menu.name) || 0) + 1))
  names.forEach((count, name) => { if (count > 1) warnings.push({ key: `duplicate:${name}`, message: `「${name}」という名前のメニューが${count}件あります` }) })

  // 換算後の単位がどのメニューにも含まれない単品は、注文しても計算できない。
  const supplied = new Set(catalog.menus.flatMap(menu => menu.groups.flatMap(group =>
    group.options.filter(option => isNonEmptyString(option.name)).map(option => itemVector(catalog, option.name)))))
  catalog.items.forEach(item => {
    if (item === POTATO_VECTOR) return
    if (!supplied.has(itemVector(catalog, item))) warnings.push({ key: `unused:${item}`, message: `「${item}」はどのメニューにも含まれていないため、注文画面に表示されません` })
  })
}

function inspectStructure(input, catalog, errors) {
  if (catalog.items.length > MAX_TARGET_ITEMS) errors.push(`単品の種類は${MAX_TARGET_ITEMS}種類までです`)
  if (!(new Set(catalog.items).size === catalog.items.length && catalog.items.every(isNonEmptyString))) {
    errors.push('単品名は重複しない空でない文字列にしてください')
  }
  inspectItemMaps(input, catalog, errors)
  Object.keys(catalog.item_parents).forEach(item => {
    const visited = new Set()
    let current = item
    while (current) {
      if (visited.has(current)) {
        errors.push(`「${item}」の換算先が循環しています`)
        return
      }
      visited.add(current)
      current = catalog.item_parents[current]
    }
  })
  if (catalog.menus.length > MAX_TARGET_ITEMS * 20) errors.push('メニュー数が上限を超えています')
  if (new Set(catalog.menus.map(menu => menu.id)).size !== catalog.menus.length) errors.push('メニューIDが重複しています')
  const knownItems = new Set(catalog.items)
  const unknownDisabled = catalog.disabled_items.filter(item => !knownItems.has(item))
  if (unknownDisabled.length) errors.push(`販売停止中の単品が登録されていません: ${unknownDisabled.join('、')}`)
  catalog.folders.forEach(folder => {
    if (!(folder.path.length > 0 && folder.path.every(isNonEmptyString))) errors.push('階層名が不正です')
  })
  ;(Array.isArray(input.folders) ? input.folders : []).forEach(folder => {
    if (isPlainObject(folder) && folder.disabled !== undefined && typeof folder.disabled !== 'boolean') {
      errors.push(`階層「${(folder.path || []).join('/')}」の販売状態は true か false で指定してください`)
    }
  })
}

/**
 * カタログの問題をまとめて調べる。
 * errors: 計算結果が誤る・計算できないため保存や読み込みを止める問題
 * warnings: 保存はできるが、入力ミスの可能性が高いため確認したい内容
 */
export function inspectCatalog(input) {
  const errors = []
  const warnings = []
  if (!isPlainObject(input) || !Array.isArray(input.items) || !Array.isArray(input.menus)) {
    return { catalog: null, errors: ['カタログ形式が不正です（items と menus の配列が必要です）'], warnings }
  }
  let catalog = null
  try {
    inspectRawMenus(input, errors)
    inspectRawFolders(input, errors)
    if (errors.length) return { catalog: null, errors, warnings, warningKeys: [] }
    catalog = normalizeCatalog(input)
    inspectStructure(input, catalog, errors)
    if (!errors.length) inspectSemantics(catalog, errors, warnings)
  } catch (exception) {
    // 想定外の形式でも例外で止めず、読み込めない理由として返す。
    errors.push(`カタログ形式が不正です（${exception instanceof Error ? exception.message : String(exception)}）`)
  }
  if (errors.length) return { catalog: null, errors, warnings: [], warningKeys: [] }
  const unique = new Map(warnings.map(warning => [warning.key, warning.message]))
  return { catalog, errors, warnings: [...unique.values()], warningKeys: [...unique.keys()] }
}

export function validateCatalog(input) {
  const { catalog, errors } = inspectCatalog(input)
  if (errors.length) throw new CatalogError(errors)
  return catalog
}

function enabledVariantCount(catalog) {
  return catalog.menus.filter(menu => isMenuEnabled(catalog, menu)).reduce((sum, menu) =>
    sum + menuVariantCount(menu, group => group.options.filter(option => isItemEnabled(catalog, option.name))), 0)
}

/** 販売中のメニューから展開される組み合わせ数を、配列を作らずに数える。 */
export function countCatalogVariants(input) {
  return enabledVariantCount(validateCatalog(input))
}

function combinationsWithReplacement(optionCount, count) {
  const result = []
  function visit(start, remaining, current) {
    if (remaining === 0) { result.push([...current]); return }
    for (let index = start; index < optionCount; index += 1) {
      current.push(index)
      visit(index, remaining - 1, current)
      current.pop()
    }
  }
  visit(0, count, [])
  return result
}

function expandGroup(group, catalog) {
  const options = group.options.filter(option => isItemEnabled(catalog, option.name))
  return combinationsWithReplacement(options.length, group.choose_count).map(indexes => {
    const items = {}
    let price = 0
    indexes.forEach(index => {
      const option = options[index]
      // choose_count は選ぶ回数、option.quantity は1回で入る個数。
      items[option.name] = (items[option.name] || 0) + option.quantity
      price += option.price_delta
    })
    return { items, price }
  })
}

function expandMenu(menu, catalog) {
  let variants = [{ items: {}, price: menu.base_price }]
  for (const group of menu.groups) {
    const groupVariants = expandGroup(group, catalog)
    variants = variants.flatMap(current => groupVariants.map(next => {
      const items = { ...current.items }
      Object.entries(next.items).forEach(([name, count]) => { items[name] = (items[name] || 0) + count })
      return { items, price: current.price + next.price }
    }))
    if (variants.length > MAX_GENERATED_VARIANTS) throw new Error(`メニュー「${menu.name}」の生成件数が上限を超えています`)
  }
  return variants.map(variant => ({
    // 注文上限は展開前のメニュー単位で数えるため、元のメニューIDを保持する。
    menuId: menu.id,
    name: menu.name,
    path: menu.path,
    price: variant.price,
    // Keep the actual order separate from the quantities used by the solver.
    orderItems: variant.items,
    items: normalizeTarget(variant.items, catalog),
    limit: menu.limit,
    attributes: menu.attributes,
    requires_any_attributes: menu.requires_any_attributes,
  }))
}

export function isFolderDisabled(catalog, path) {
  return catalog.folders.find(folder => pathKey(folder.path) === pathKey(path))?.disabled === true
}

export function isPathDisabled(catalog, path) {
  return path.some((_, index) => isFolderDisabled(catalog, path.slice(0, index + 1)))
}

export function isItemEnabled(catalog, item) {
  const disabledItems = new Set(catalog.disabled_items || [])
  const visited = new Set()
  let current = item
  while (current && !visited.has(current)) {
    if (disabledItems.has(current)) return false
    visited.add(current)
    current = catalog.item_parents?.[current]
  }
  return true
}

function resolveItemReference(catalog, item) {
  const visited = new Set()
  let current = item
  let root = item
  let quantity = 1
  while (current && !visited.has(current)) {
    visited.add(current)
    root = current
    quantity *= catalog.item_quantities?.[current] || POTATO_QUANTITIES[current] || 1
    current = catalog.item_parents?.[current]
  }
  return { name: normalizeItemName(root), quantity }
}

/** 単品が計算上どの単位（換算先をたどった先）として数えられるか。 */
export function itemVector(catalog, item) {
  return resolveItemReference(catalog, item).name
}

export function isMenuEnabled(catalog, menu) {
  if (menu.disabled) return false
  return !isPathDisabled(catalog, menu.path)
}

export function expandCatalog(input) {
  const catalog = validateCatalog(input)
  const menus = catalog.menus.filter(menu => isMenuEnabled(catalog, menu))
  return menus.flatMap(menu => expandMenu(menu, catalog)).filter(entry => Object.keys(entry.items).every(item => isItemEnabled(catalog, item)))
}

/**
 * 購入できるメニューから手に入る単位（換算後の単品名）の集合。
 * 組み合わせを展開せずに求める。上限0のメニューと、選べる商品がなくなったメニューは除き、
 * 購入条件のタグを持つメニューが買えない限定メニューも除く。
 */
export function purchasableVectors(input) {
  const catalog = validateCatalog(input)
  const menus = catalog.menus.filter(menu => menu.limit !== 0 && isMenuEnabled(catalog, menu)).flatMap(menu => {
    const groups = menu.groups.filter(group => group.choose_count > 0)
      .map(group => group.options.filter(option => isItemEnabled(catalog, option.name)))
    if (groups.some(options => !options.length)) return []
    return [{ menu, vectors: groups.flatMap(options => options.map(option => itemVector(catalog, option.name))) }]
  })
  const provided = new Set()
  const vectors = new Set()
  let pending = menus
  let changed = true
  while (changed) {
    changed = false
    pending = pending.filter(({ menu, vectors: supplied }) => {
      const tags = menu.requires_any_attributes
      if (tags.length && !tags.some(tag => provided.has(tag))) return true
      supplied.forEach(vector => vectors.add(vector))
      menu.attributes.forEach(tag => {
        if (!provided.has(tag)) changed = true
        provided.add(tag)
      })
      return false
    })
  }
  return vectors
}

export function buildCatalogTree(input) {
  const catalog = validateCatalog(input)
  const root = { path: [], folders: [], menus: [] }
  const nodes = new Map([['', root]])
  catalog.folders.forEach(folder => {
    folder.path.forEach((_, index) => {
      const path = folder.path.slice(0, index + 1)
      const key = pathKey(path)
      if (nodes.has(key)) return
      const parent = nodes.get(pathKey(path.slice(0, -1)))
      const disabled = isFolderDisabled(catalog, path)
      const inheritedDisabled = isPathDisabled(catalog, path.slice(0, -1))
      const node = { path, disabled, inheritedDisabled, effectiveDisabled: disabled || inheritedDisabled, folders: [], menus: [] }
      nodes.set(key, node)
      parent.folders.push(node)
    })
  })
  catalog.menus.forEach((menu, index) => nodes.get(pathKey(menu.path)).menus.push({ menu, index, effectiveDisabled: !isMenuEnabled(catalog, menu) }))
  return root
}

export function validateTarget(target, catalog = null) {
  const names = Object.keys(target)
  if (!names.length) throw new Error('単品を1つ以上指定してください')
  if (names.length > MAX_TARGET_ITEMS) throw new Error(`単品の種類は${MAX_TARGET_ITEMS}種類までです`)
  if (catalog && names.some(name => !isItemEnabled(catalog, name))) throw new Error('無効化された単品は指定できません')
  const total = names.reduce((sum, name) => {
    const count = target[name]
    if (!Number.isInteger(count) || count < 0 || count > MAX_TARGET_QUANTITY) throw new Error(`数量は0〜${MAX_TARGET_QUANTITY}の整数で入力してください`)
    return sum + count
  }, 0)
  if (total > MAX_TARGET_QUANTITY) throw new Error(`合計数量は${MAX_TARGET_QUANTITY}までです`)
}

export function normalizeTarget(target, catalog = null) {
  return Object.entries(target).reduce((normalized, [name, quantity]) => {
    const reference = catalog ? resolveItemReference(catalog, name) : {
      name: normalizeItemName(name),
      quantity: POTATO_QUANTITIES[name] || 1,
    }
    normalized[reference.name] = (normalized[reference.name] || 0) + quantity * reference.quantity
    return normalized
  }, {})
}
