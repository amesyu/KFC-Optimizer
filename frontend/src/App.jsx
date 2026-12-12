import React, { useState } from 'react'
import { initialPresetId, loadPresets, rememberPreset } from './catalogStore'
import AdminCatalog from './components/AdminCatalog'
import Optimizer from './components/Optimizer'
import Icon from './components/Icon'

export default function App() {
  const [presets, setPresets] = useState(loadPresets)
  const [activePresetId, setActivePresetId] = useState(() => initialPresetId(presets))
  const [tab, setTab] = useState('optimizer')
  // 読み込めなかったプリセットは管理画面にだけ表示し、選択肢には出さない。
  const usable = presets.filter(preset => !preset.broken)
  const active = usable.find(preset => preset.id === activePresetId) || usable[0]
  const catalog = active.catalog

  function applyPreset(id) {
    rememberPreset(id)
    setActivePresetId(id)
  }

  function refreshPresets(id = active.id) {
    const next = loadPresets()
    setPresets(next)
    applyPreset(next.some(preset => preset.id === id && !preset.broken) ? id : next[0].id)
  }

  function switchTab(next) {
    setTab(next)
    window.scrollTo(0, 0)
  }

  return <>
    <header className="app-header">
      <div className="container header-inner">
        <h1 className="brand"><img src={import.meta.env.BASE_URL + 'bucket.svg'} alt="" /><span><b>KFC</b> Optimizer</span></h1>
        <nav aria-label="画面切り替え">
          <button aria-current={tab === 'optimizer' ? 'page' : undefined} onClick={() => switchTab('optimizer')}><Icon name="order" />メニュー</button>
          <button aria-current={tab === 'admin' ? 'page' : undefined} onClick={() => switchTab('admin')}><Icon name="settings" />管理画面</button>
        </nav>
        <label className="preset-picker">
          <Icon name="layers" size={18} />
          <select aria-label="プリセット" value={active.id} onChange={event => applyPreset(event.target.value)}>
            {usable.map(preset => <option key={preset.id} value={preset.id}>{preset.name}{preset.id === 'default-lunch' ? ' 10〜15時' : ''}</option>)}
          </select>
          <Icon name="down" size={16} />
        </label>
      </div>
    </header>
    <main className="container">
      <div hidden={tab !== 'optimizer'}><Optimizer catalog={catalog} active={tab === 'optimizer'} /></div>
      <div hidden={tab !== 'admin'}><AdminCatalog catalog={catalog} presets={presets} active={active} onPresetsChanged={refreshPresets} /></div>
    </main>
  </>
}
