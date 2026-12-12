import GLPK from 'glpk.js'
import { POTATO_VECTOR_NAME, POTATO_QUANTITIES, expandCatalog, normalizeTarget, validateTarget } from '../domain/catalog.js'

function createModel(catalog, request, glpk) {
  validateTarget(request.target, catalog)
  const target = normalizeTarget(request.target, catalog)
  const entries = expandCatalog(catalog)
  const itemNames = [...new Set([...catalog.items, ...Object.keys(target)])].sort()
  const variables = entries.map((_, index) => `menu_${index}`)
  const objective = { direction: glpk.GLP_MIN, name: 'total_price', vars: entries.map((entry, index) => ({ name: variables[index], coef: entry.price })) }
  const subjectTo = itemNames.map((itemName, itemIndex) => {
    // カタログはグラムのまま保存し、ポテトの制約だけSサイズ単位にそろえる。
    const unit = itemName === POTATO_VECTOR_NAME ? POTATO_QUANTITIES.ポテトS : 1
    const required = (target[itemName] || 0) / unit
    return {
      name: `item_${itemIndex}`,
      vars: entries.map((entry, index) => ({ name: variables[index], coef: (entry.items[itemName] || 0) / unit })).filter(variable => variable.coef !== 0),
      bnds: request.exact ? { type: glpk.GLP_FX, lb: required, ub: required } : { type: glpk.GLP_LO, lb: required, ub: 0 },
    }
  })
  // 同じ購入条件を使う限定メニューは、対象商品の購入有無を表す変数を共有する。
  const conditions = new Map()
  entries.forEach((entry, entryIndex) => {
    const tags = entry.requires_any_attributes
    if (!tags.length) return
    const key = JSON.stringify([...tags].sort())
    if (!conditions.has(key)) {
      const flag = `eligible_${conditions.size}`
      conditions.set(key, flag)
      const providers = entries.flatMap((candidate, index) =>
        candidate.attributes.some(tag => tags.includes(tag)) ? [{ name: variables[index], coef: -1 }] : [])
      subjectTo.push({
        name: `providers_${entryIndex}`,
        vars: [{ name: flag, coef: 1 }, ...providers],
        bnds: { type: glpk.GLP_UP, lb: 0, ub: 0 },
      })
    }
    // 希望数を満たせる個数まで許可する。他の購入条件を満たすための1点も考慮する。
    const maxCount = Math.max(1, ...Object.entries(entry.items).map(([name, count]) =>
      Math.ceil((target[name] || 0) / count)))
    subjectTo.push({
      name: `requirement_${entryIndex}`,
      vars: [{ name: variables[entryIndex], coef: 1 }, { name: conditions.get(key), coef: -maxCount }],
      bnds: { type: glpk.GLP_UP, lb: 0, ub: 0 },
    })
  })
  // 注文上限は展開前のメニュー単位。サイズ違いなどの組み合わせを合計して上限以下にする。
  const limited = new Map()
  entries.forEach((entry, index) => {
    if (entry.limit <= 0) return
    if (!limited.has(entry.menuId)) limited.set(entry.menuId, { limit: entry.limit, vars: [] })
    limited.get(entry.menuId).vars.push({ name: variables[index], coef: 1 })
  })
  ;[...limited.values()].forEach(({ limit, vars }, index) => {
    if (vars.length > 1) subjectTo.push({ name: `limit_${index}`, vars, bnds: { type: glpk.GLP_UP, lb: 0, ub: limit } })
  })
  const bounds = entries.map((entry, index) => ({
    name: variables[index],
    type: entry.limit === -1 ? glpk.GLP_LO : entry.limit === 0 ? glpk.GLP_FX : glpk.GLP_DB,
    lb: 0,
    ub: entry.limit === -1 ? 0 : entry.limit,
  }))
  return { name: 'KFC_Menu_Optimization', objective, subjectTo, bounds, generals: variables, binaries: [...conditions.values()], entries }
}

export const TIME_LIMIT_SECONDS = 10

function failure(status, message) {
  return { status, message }
}

export async function optimize(catalog, request, { timeLimit = TIME_LIMIT_SECONDS } = {}) {
  const glpk = await GLPK()
  const model = createModel(catalog, request, glpk)
  const started = Date.now()
  const solved = await glpk.solve(model, { msglev: glpk.GLP_MSG_OFF, presol: true, tmlim: timeLimit })
  const elapsed = (Date.now() - started) / 1000
  const status = solved.result.status
  switch (status) {
    case glpk.GLP_OPT:
    case glpk.GLP_FEAS: {
      const selection = model.entries.map((entry, index) => ({ ...entry, count: Math.round(solved.result.vars[`menu_${index}`] || 0) })).filter(entry => entry.count > 0)
      // GLP_FEAS は条件を満たす組み合わせだが、時間内に最安であることを証明できていない。
      return status === glpk.GLP_OPT
        ? { status: 'Optimal', total_price: Math.round(solved.result.z), selection }
        : { status: 'Feasible', total_price: Math.round(solved.result.z), selection, message: '計算時間内に最安であることを確認できませんでした' }
    }
    case glpk.GLP_NOFEAS:
    case glpk.GLP_INFEAS:
      return failure('NO_SOLUTION', '条件を満たす組み合わせがありません')
    case glpk.GLP_UNBND:
      return failure('UNBOUNDED', '価格が際限なく下がる組み合わせがあります。カタログの価格を確認してください')
    case glpk.GLP_UNDEF:
      // 時間切れで解が1つも見つからない場合と、非有界などで計算が完了しない場合がある。
      return elapsed >= timeLimit * 0.9
        ? failure('TIME_LIMIT', '計算時間の上限に達しました')
        : failure('UNDEFINED', '計算を完了できませんでした。カタログの価格や購入条件を確認してください')
    default:
      return failure('ERROR', '計算中にエラーが発生しました')
  }
}
