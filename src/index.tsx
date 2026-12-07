import type { RegisterOverlayOptions, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createRoot } from 'react-dom/client'
import { mountOverlay } from './overlay'
import { Panel } from './Panel'

/** A rune stone with a price tag. */
export const ICON =
  '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">' +
  '<path d="M14 6h16l8 10v22l-8 4H14l-8-4V16z"/><path d="M22 14v20M16 20l6 6 6-6"/></svg>'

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
