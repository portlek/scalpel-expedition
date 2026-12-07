import type { RegisterOverlayOptions, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createRoot } from 'react-dom/client'
import { mountOverlay } from './overlay'
import { Panel } from './Panel'

/** An Expedition banner: a swirl cut out of a solid square (the mask lets the background show through). */
export const ICON =
  '<svg viewBox="0 0 48 48"><defs><mask id="rpc-swirl"><rect width="48" height="48" fill="#fff"/>' +
  '<g fill="none" stroke="#000" stroke-width="3.6" stroke-linecap="round"><circle cx="24" cy="24" r="3.8"/><path d="M24 18.5Q26.5 10 35.5 10.5" transform="rotate(0 24 24)"/><path d="M24 18.5Q26.5 10 35.5 10.5" transform="rotate(72 24 24)"/><path d="M24 18.5Q26.5 10 35.5 10.5" transform="rotate(144 24 24)"/><path d="M24 18.5Q26.5 10 35.5 10.5" transform="rotate(216 24 24)"/><path d="M24 18.5Q26.5 10 35.5 10.5" transform="rotate(288 24 24)"/></g>' +
  '</mask></defs><rect x="3" y="3" width="42" height="42" rx="8" fill="currentColor" mask="url(#rpc-swirl)"/></svg>'

export default function activate(ctx: ScalpelPluginContext): void {
  ctx.registerTab({
    label: 'Runes',
    icon: ICON,
    render: (container) => {
      container.style.cssText = 'height:100%;min-height:0;overflow:hidden;color:var(--text, #e8e6e3);font-size:12px'
      const root = createRoot(container)
      root.render(<Panel ctx={ctx} />)
      return () => root.unmount()
    },
  })

  // dismissOnEscape is newer than the published SDK types (Scalpel 1.0.7 has it):
  // Esc closes the runeshape list in game, so it closes the prices too.
  const opts: RegisterOverlayOptions & { dismissOnEscape?: boolean } = {
    title: 'Rune Price Checker',
    icon: ICON,
    hotkeyLabel: 'Toggle Rune Price Checker',
    mode: 'annotation',
    dismissOnEscape: true,
  }
  ctx.registerOverlay(opts, (container) => mountOverlay(ctx, container))
}
