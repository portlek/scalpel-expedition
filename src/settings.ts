import type { ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { CURRENCIES, type Currency } from './prices'

export const STORAGE_CURRENCY = 'currency'
export const STORAGE_SHOW_UNIT = 'showUnit'
export const STORAGE_HIGHLIGHT = 'highlightBest'
export const STORAGE_LAST_LOG = 'lastLog'

export interface Config {
  /** The currency prices are shown in. */
  currency: Currency
  /** Also show the price of one item for stacks ("6x ..."). */
  showUnit: boolean
  /** Mark the most valuable reward in green. */
  highlightBest: boolean
}

export const DEFAULT_CONFIG: Config = { currency: 'auto', showUnit: true, highlightBest: true }

export interface LastLog {
  at: number
  log: string[]
}

/** The stored settings; missing or invalid values fall back to the defaults. */
export async function loadConfig(ctx: ScalpelPluginContext): Promise<Config> {
  const get = (key: string) => ctx.storage.get<unknown>(key).catch(() => null)
  const [currency, showUnit, highlightBest] = await Promise.all([get(STORAGE_CURRENCY), get(STORAGE_SHOW_UNIT), get(STORAGE_HIGHLIGHT)])
  return cleanConfig(currency, showUnit, highlightBest)
}

export function cleanConfig(currency: unknown, showUnit: unknown, highlightBest: unknown): Config {
  return {
    currency: CURRENCIES.includes(currency as Currency) ? (currency as Currency) : DEFAULT_CONFIG.currency,
    showUnit: typeof showUnit === 'boolean' ? showUnit : DEFAULT_CONFIG.showUnit,
    highlightBest: typeof highlightBest === 'boolean' ? highlightBest : DEFAULT_CONFIG.highlightBest,
  }
}
