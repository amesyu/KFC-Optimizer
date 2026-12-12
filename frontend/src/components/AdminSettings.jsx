import React, { useRef, useState } from 'react'
import { deletePreset, periodOf, resetCatalog, savePreset } from '../catalogStore'
import { expandCatalog, isPathDisabled, pathKey, POTATO_VECTOR_NAME, validateCatalog } from '../domain/catalog'
import { setEnabled } from '../domain/admin'
import Icon from './Icon'

export default function AdminSettings({ catalog, presets, active, onPresetsChanged, commit, groups, error, close }) {
  const [section, setSection] = useState(groups ? '販売グループ' : 'プリセット')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const file = useRef(null)

  function run(action) {
    try {
      setMessage(action())
    } catch (exception) {
      setMessage(exception.message)
    }
  }

  function store() {
    run(() => {
      const existing = presets.find(preset => preset.name === name.trim())
      if (existing?.builtIn || existing?.local) throw new Error('標準プリセットと別の名前を入力してください。')
      if (existing && !window.confirm(`「${existing.name}」を上書きしますか？`)) return ''
      const saved = savePreset(name, catalog, existing?.id)
      setName('')
      onPresetsChanged()
      return `「${saved.name}」を保存しました`
    })
  }

  function load(id) {
    onPresetsChanged(id)
    close()
  }

  function remove(preset) {
    if (!window.confirm(`「${preset.name}」を削除しますか？`)) return
    run(() => {
      deletePreset(preset.id)
      onPresetsChanged()
      return 'プリセットを削除しました'
    })
  }

  async function importFile(event) {
    const selected = event.target.files[0]
    event.target.value = ''
    if (!selected) return
    try {
      const imported = validateCatalog(JSON.parse(await selected.text()))
      const slot = { lunch: 'ランチ（編集版）', dinner: 'ディナー（編集版）' }[periodOf(imported)] || '端末のメニュー'
      if (window.confirm(`「${selected.name}」で「${slot}」を置き換えますか？`)) {
        commit(() => imported, 'JSONを読み込みました')
      }
    } catch (exception) {
      setMessage('読み込めませんでした。' + exception.message)
    }
  }

  function exportFile() {
    const link = document.createElement('a')
    const blob = new Blob([JSON.stringify(catalog, null, 2)], { type: 'application/json' })
    link.href = URL.createObjectURL(blob)
    const period = periodOf(catalog)
    link.download = period ? `menu_catalog_${period}.json` : 'menu_catalog.json'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return <div className="form-content settings-content">
    <div className="settings-tabs">
      {['プリセット', '販売グループ', 'データ管理'].map(label => <button key={label}
        aria-pressed={section === label} onClick={() => { setSection(label); setMessage('') }}>{label}</button>)}
    </div>
    {section === 'プリセット' && <>
      <p className="hint">現在のメニューをこの端末に保存して、後から切り替えられます。</p>
      <form className="setting-row" onSubmit={event => { event.preventDefault(); store() }}>
        <input aria-label="プリセット名" value={name} onChange={event => setName(event.target.value)} placeholder="プリセット名" />
        <button className="secondary" disabled={!name.trim()}>保存</button>
      </form>
      {presets.map(preset => <div key={preset.id} className="setting-row">
        <strong>{preset.name}</strong>
        <button className="secondary" onClick={() => load(preset.id)}>読み込む</button>
        {!preset.builtIn && !preset.local && <button className="icon-button" aria-label={preset.name + 'を削除'} onClick={() => remove(preset)}><Icon name="trash" size={17} /></button>}
      </div>)}
    </>}
    {section === '販売グループ' && <SalesGroups catalog={catalog} commit={commit} />}
    {section === 'データ管理' && <>
      <p className="hint">メニューと販売状態をファイルに保存し、別の端末に移せます。</p>
      <div className="recipe-actions">
        <button className="secondary" onClick={exportFile}>JSONを書き出す</button>
        <button className="secondary" onClick={() => file.current.click()}>JSONを読み込む</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={importFile} />
      </div>
      <button className="secondary" onClick={() => run(() => `計算できる組み合わせは${expandCatalog(catalog).length.toLocaleString()}件です`)}>
        組み合わせ数を確認
      </button>
      {active.local && <button className="danger" onClick={() => {
        if (window.confirm(`「${active.name}」を削除して公開版に戻しますか？保存したプリセットは残ります。`)) {
          run(() => load(resetCatalog(catalog)))
        }
      }}>公開版を読み込む</button>}
    </>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
  </div>
}

function SalesGroups({ catalog, commit }) {
  const [name, setName] = useState('')
  const [details, setDetails] = useState(false)
  const folders = catalog.folders.filter(folder => details || folder.path.length === 1)

  function add(event) {
    event.preventDefault()
    commit(() => {
      if (folders.some(folder => folder.path.length === 1 && folder.path[0] === name.trim())) {
        throw new Error('同じ名前のグループがあります。')
      }
      return { ...catalog, folders: [...catalog.folders, { path: [name.trim()], disabled: false }] }
    }, '販売グループを追加しました')
  }

  return <>
    <p className="hint">グループごとに最安計算の対象を切り替えます。停止すると、その中の単品販売やセットも対象から外れます。</p>
    <form className="setting-row" onSubmit={add}>
      <input placeholder="新しいグループ名" aria-label="新しいグループ名" value={name} onChange={event => setName(event.target.value)} />
      <button className="secondary" disabled={!name.trim()}>追加</button>
    </form>
    <label className="check-field"><input type="checkbox" checked={details} onChange={event => setDetails(event.target.checked)} />下位グループも表示</label>
    {folders.map(folder => {
      const title = folder.path.join(' / ')
      const blocked = isPathDisabled(catalog, folder.path.slice(0, -1))
      const contains = entry => folder.path.every((part, i) => entry.path[i] === part)
      const empty = !catalog.menus.some(contains) && !catalog.folders.some(entry => entry !== folder && contains(entry))
      return <div className="setting-row" key={pathKey(folder.path)}>
        <strong>{title}</strong>
        {empty && <button className="icon-button" aria-label={title + 'を削除'} onClick={() => {
          if (window.confirm(`空のグループ「${title}」を削除しますか？`)) {
            commit(() => ({ ...catalog, folders: catalog.folders.filter(entry => entry !== folder) }), '販売グループを削除しました')
          }
        }}><Icon name="trash" size={16} /></button>}
        {blocked ? <small>上位で停止中</small> :
          <button className="sale-toggle" role="switch" aria-label={title + 'の販売'} aria-checked={!folder.disabled}
            onClick={() => commit(() => ({
              ...catalog, folders: catalog.folders.map(entry => entry === folder ? { ...entry, disabled: !entry.disabled } : entry),
            }), 'グループの販売状態を変更しました')}>
            <i />{folder.disabled ? '停止中' : '販売中'}
          </button>}
      </div>
    })}
    {catalog.disabled_items.includes(POTATO_VECTOR_NAME) &&
      <button className="secondary" onClick={() => commit(() => setEnabled(catalog, POTATO_VECTOR_NAME, true))}>ポテト全体の停止を解除</button>}
  </>
}
