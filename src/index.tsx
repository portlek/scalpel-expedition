import type { RegisterOverlayOptions, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createRoot } from 'react-dom/client'
import { mountOverlay } from './overlay'
import { Panel } from './Panel'
import { loadConfig } from './settings'

/** An Expedition-style swirl, drawn in lines to fill the 16 px toolbar slot like
 *  Scalpel's own icons (icon.svg, the solid banner, is for the plugin lists). */
export const ICON =
  '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">' +
  '<circle cx="24" cy="24" r="4" fill="currentColor" stroke="none"/>' +
  '<path d="M24 16Q27 4.5 42 5" transform="rotate(0 24 24)"/><path d="M24 16Q27 4.5 42 5" transform="rotate(72 24 24)"/><path d="M24 16Q27 4.5 42 5" transform="rotate(144 24 24)"/><path d="M24 16Q27 4.5 42 5" transform="rotate(216 24 24)"/><path d="M24 16Q27 4.5 42 5" transform="rotate(288 24 24)"/></svg>'

export default async function activate(ctx: ScalpelPluginContext): Promise<void> {
  const cfg = await loadConfig(ctx)

  ctx.registerTab({
    label: 'Runes',
    icon: ICON,
    render: (container) => {
      container.style.cssText = 'height:100%;min-height:0;overflow:hidden;color:var(--text, #e8e6e3);font-size:12px'
      const root = createRoot(container)
      root.render(<Panel ctx={ctx} clickDismiss={cfg.dismissOnClick} />)
      return () => root.unmount()
    },
  })

  // dismissOnEscape / dismissOnGameClick are newer than the published SDK types:
  // Esc or clicking away in game closes the prices.
  const opts: RegisterOverlayOptions & { dismissOnEscape?: boolean; dismissOnGameClick?: boolean } = {
    title: 'Rune Price Checker',
    icon: ICON,
    hotkeyLabel: 'Toggle Rune Price Checker',
    mode: 'annotation',
    dismissOnEscape: true,
    dismissOnGameClick: cfg.dismissOnClick,
  }
  ctx.registerOverlay(opts, (container) => mountOverlay(ctx, container))
}
