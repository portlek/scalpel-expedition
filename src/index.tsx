import type { RegisterOverlayOptions, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createRoot } from 'react-dom/client'
import { mountOverlay } from './overlay'
import { Panel } from './Panel'

/** A price tag with a rune on it. */
export const ICON =
  '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">' +
  '<path d="M18 5h21a4 4 0 0 1 4 4v30a4 4 0 0 1-4 4H18L5 24z"/><circle cx="14" cy="24" r="2" fill="currentColor" stroke="none"/>' +
  '<path d="M31 13v22M31 22l-7-7M31 22l7-7"/></svg>'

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
