import { HotkeyField, type ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { useEffect, useState } from 'react'
import { CURRENCIES, CURRENCY_LABEL, type Currency } from './prices'
import {
  type Config,
  DEFAULT_CONFIG,
  type LastLog,
  loadConfig,
  STORAGE_CURRENCY,
  STORAGE_DISMISS_CLICK,
  STORAGE_HIGHLIGHT,
  STORAGE_LAST_LOG,
  STORAGE_SHOW_UNIT,
} from './settings'

const box: React.CSSProperties = {
  background: 'var(--bg-card, #15181e)',
  border: '1px solid var(--border, #2a2f38)',
  borderRadius: 6,
  padding: 12,
}

const dim = 'var(--text-dim, #9aa0a8)'
const accent = 'var(--accent, #c8a060)'
const linkButton: React.CSSProperties = { background: 'transparent', color: accent, border: 'none', cursor: 'pointer', padding: 0 }

// --- Overlay hotkey -------------------------------------------------------
// Scalpel keeps the overlay toggle with its app macros, as the action
// "plugin-overlay:<id>". The SDK has no call to bind it, so the tab reads and
// writes that list through the host's settings bridge, like Settings → Macros.

interface Macro {
  action: string
  hotkey: string
  [k: string]: unknown
}
interface HostSettings {
  appMacros?: Macro[]
  hotkey?: string
  priceCheckHotkey?: string
  developerMode?: boolean
}
interface HostApi {
  getSettings(): Promise<HostSettings>
  setSetting(key: string, value: unknown): Promise<void>
  onSettingUpdated?(cb: (key: string, value: unknown) => void): () => void
}
function hostApi(): HostApi | null {
  const api = (window as unknown as { api?: Partial<HostApi> }).api
  return api?.getSettings && api.setSetting ? (api as HostApi) : null
}

function HotkeyBox({ ctx, clickDismiss }: { ctx: ScalpelPluginContext; clickDismiss: boolean }) {
  const action = `plugin-overlay:${ctx.pluginId}`
  const api = hostApi()
  const [hotkey, setHotkey] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    void api
      ?.getSettings()
      .then((s) => setHotkey(s.appMacros?.find((m) => m.action === action)?.hotkey ?? ''))
      .catch(() => setHotkey(''))
  }, [])

  const bind = async (next: string) => {
    if (!api) return
    const s = await api.getSettings()
    const macros = [...(s.appMacros ?? [])]
    if (next) {
      const clash = macros.some((m) => m.action !== action && m.hotkey === next) || s.hotkey === next || s.priceCheckHotkey === next
      if (clash) {
        setError(`${next} is already used by another Scalpel hotkey.`)
        return
      }
    }
    const i = macros.findIndex((m) => m.action === action)
    if (i >= 0) macros[i] = { ...macros[i], hotkey: next }
    else macros.push({ action, hotkey: next })
    await api.setSetting('appMacros', macros)
    setError('')
    setHotkey(next)
  }

  return (
    <div style={box}>
      <div style={{ fontWeight: 600, marginBottom: 6 }}>Hotkey</div>
      <div style={{ color: dim, marginBottom: 8, lineHeight: 1.5 }}>
        Press it while the <b>Runeshape Combinations</b> list is open to show a price next to each reward; press it again
        {clickDismiss ? ', Esc, or click in the game' : ' or Esc'} to hide them. It is the same key as <b>Toggle Rune Price Checker</b> in
        Settings → Macros.
      </div>
      {!api ? (
        <div style={{ color: dim }}>Bind it in Settings → Macros.</div>
      ) : hotkey === null ? null : (
        <div style={{ maxWidth: 420 }}>
          <HotkeyField value={hotkey} onChange={(v) => void bind(v)} placeholder="Click to set a hotkey" />
        </div>
      )}
      {error && <div style={{ color: '#ff6b6b', marginTop: 6 }}>{error}</div>}
    </div>
  )
}

// --- Display ----------------------------------------------------------------

const CURRENCY_TEXT: Record<Currency, string> = {
  auto: "Each reward in the currency it trades in most on poe.ninja (highest volume), valued at poe.ninja's price. Without volume data: divines from one divine up, else exalted orbs.",
  exalted: 'Every price in exalted orbs.',
  chaos: 'Every price in chaos orbs.',
  divine: 'Every price in divine orbs.',
}

/** `clickDismiss` is the click setting Scalpel was started with: Scalpel takes
 *  it once, when the plugin starts, so a change needs a restart. */
function DisplayBox({ ctx, clickDismiss }: { ctx: ScalpelPluginContext; clickDismiss: boolean }) {
  const [cfg, setCfg] = useState<Config | null>(null)
  useEffect(() => {
    void loadConfig(ctx).then(setCfg)
  }, [])
  const set = <K extends keyof Config>(key: K, storageKey: string, value: Config[K]) => {
    setCfg((c) => (c ? { ...c, [key]: value } : c))
    void ctx.storage.set(storageKey, value)
  }
  if (!cfg) return null
  return (
    <>
      <div style={box}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Currency</div>
        <div style={{ color: dim, marginBottom: 8, lineHeight: 1.5 }}>
          The currency prices are shown in. Rates come from the same poe.ninja snapshot as Scalpel's Price Check, for the league selected in
          Scalpel.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 520 }}>
          {CURRENCIES.map((c) => (
            <label key={c} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
              <input type="radio" name="currency" checked={cfg.currency === c} onChange={() => set('currency', STORAGE_CURRENCY, c)} style={{ marginTop: 3 }} />
              <span>
                <span style={{ display: 'block' }}>{c === 'auto' ? 'Auto' : CURRENCY_LABEL[c]}</span>
                <span style={{ display: 'block', color: dim, fontSize: 11 }}>{CURRENCY_TEXT[c]}</span>
              </span>
            </label>
          ))}
        </div>
      </div>
      <div style={box}>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Labels</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
            <input type="checkbox" checked={cfg.showUnit} onChange={(e) => set('showUnit', STORAGE_SHOW_UNIT, e.target.checked)} style={{ marginTop: 3 }} />
            <span>
              <span style={{ display: 'block' }}>Show the price of one item</span>
              <span style={{ display: 'block', color: dim, fontSize: 11 }}>For stacks such as "6x", add the single-item price after the total.</span>
            </span>
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={cfg.highlightBest}
              onChange={(e) => set('highlightBest', STORAGE_HIGHLIGHT, e.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span>
              <span style={{ display: 'block' }}>Highlight the most valuable reward</span>
              <span style={{ display: 'block', color: dim, fontSize: 11 }}>Draws its price in green. Unpriced rewards show ??? in orange.</span>
            </span>
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={cfg.dismissOnClick}
              onChange={(e) => set('dismissOnClick', STORAGE_DISMISS_CLICK, e.target.checked)}
              style={{ marginTop: 3 }}
            />
            <span>
              <span style={{ display: 'block' }}>Close overlay when clicking in game</span>
              <span style={{ display: 'block', color: dim, fontSize: 11 }}>Clicking anywhere in the game hides the prices.</span>
              {cfg.dismissOnClick !== clickDismiss && (
                <span style={{ display: 'block', color: '#ff9a3c', fontSize: 11 }}>Restart Scalpel to apply this change.</span>
              )}
            </span>
          </label>
        </div>
        <div style={{ marginTop: 10 }}>
          <button
            type="button"
            onClick={() => {
              setCfg(DEFAULT_CONFIG)
              void ctx.storage.set(STORAGE_CURRENCY, DEFAULT_CONFIG.currency)
              void ctx.storage.set(STORAGE_SHOW_UNIT, DEFAULT_CONFIG.showUnit)
              void ctx.storage.set(STORAGE_HIGHLIGHT, DEFAULT_CONFIG.highlightBest)
              void ctx.storage.set(STORAGE_DISMISS_CLICK, DEFAULT_CONFIG.dismissOnClick)
            }}
            style={linkButton}
          >
            Reset to defaults
          </button>
        </div>
      </div>
    </>
  )
}

// --- Tab ----------------------------------------------------------------------

/** Scalpel's Settings → Developer → Developer mode, kept up to date. */
function useDeveloperMode(): boolean {
  const [dev, setDev] = useState(false)
  useEffect(() => {
    const api = hostApi()
    if (!api) return
    void api
      .getSettings()
      .then((s) => setDev(s.developerMode === true))
      .catch(() => undefined)
    return api.onSettingUpdated?.((key, value) => {
      if (key === 'developerMode') setDev(value === true)
    })
  }, [])
  return dev
}

export function Panel({ ctx, clickDismiss }: { ctx: ScalpelPluginContext; clickDismiss: boolean }) {
  const [last, setLast] = useState<LastLog | null>(null)
  const dev = useDeveloperMode()
  const reloadLog = () =>
    void ctx.storage
      .get<LastLog>(STORAGE_LAST_LOG)
      .then(setLast)
      .catch(() => undefined)
  useEffect(reloadLog, [])

  return (
    <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto', height: '100%' }}>
      <HotkeyBox ctx={ctx} clickDismiss={clickDismiss} />
      <DisplayBox ctx={ctx} clickDismiss={clickDismiss} />
      {/* What the last overlay run saw: for troubleshooting, developer mode only. */}
      {dev && (
        <div style={box}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <span style={{ fontWeight: 600 }}>Last reading</span>
            <button type="button" onClick={reloadLog} style={linkButton}>
              Refresh
            </button>
          </div>
          {last ? (
            <>
              <div style={{ color: dim, marginBottom: 6 }}>{new Date(last.at).toLocaleString()}</div>
              <pre style={{ margin: 0, fontSize: 11, whiteSpace: 'pre-wrap', userSelect: 'text' }}>{last.log.join('\n')}</pre>
            </>
          ) : (
            <div style={{ color: dim }}>No reading yet.</div>
          )}
        </div>
      )}
    </div>
  )
}
