import type { RegisterOverlayOptions, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createRoot } from 'react-dom/client'
import { mountOverlay } from './overlay'
import { Panel } from './Panel'

/** A runestone with a rune cut into it (the mask lets the background show through). */
export const ICON =
  '<svg viewBox="0 0 48 48"><defs><mask id="rpc-rune"><rect width="48" height="48" fill="#fff"/>' +
  '<path d="M24 11v26M24 22l-8-8M24 22l8-8" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></mask></defs>' +
  '<path d="M9 12c0-6 6-9 15-9s15 3 15 9v31H9z" fill="currentColor" mask="url(#rpc-rune)"/></svg>'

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
