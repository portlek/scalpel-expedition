/** Matching OCR'd reward names to poe.ninja prices, and showing them in the chosen currency. */

import type { PriceEntry } from '@scalpelpoe/plugin-sdk'

export const CURRENCIES = ['auto', 'exalted', 'chaos', 'divine'] as const
export type Currency = (typeof CURRENCIES)[number]
export type Unit = Exclude<Currency, 'auto'>

export const CURRENCY_LABEL: Record<Currency, string> = {
  auto: 'Auto (the currency each item trades in most)',
  exalted: 'Exalted Orb',
  chaos: 'Chaos Orb',
  divine: 'Divine Orb',
}

export const UNIT_SHORT: Record<Unit, string> = { exalted: 'ex', chaos: 'c', divine: 'div' }

const UNIT_NAME: Record<Unit, string> = { exalted: 'Exalted Orb', chaos: 'Chaos Orb', divine: 'Divine Orb' }

/** Letters and digits only, lower case: what OCR gets right most often. */
export function normName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Edit distance (insertions, deletions, substitutions). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    prev = cur
  }
  return prev[b.length]
}

export interface Match {
  /** The poe.ninja name. */
  name: string
  /** Price of one item, in the snapshot's base currency. */
  value: number
}

export interface PriceBook {
  /** The snapshot's base currency: exalted on PoE2, chaos on PoE1. */
  base: Unit
  /** Base-currency value of one of each unit, when the snapshot has it. */
  rates: Partial<Record<Unit, number>>
  /** The priced item an OCR'd name stands for, or null. */
  find(name: string): Match | null
}

/** A price book over the host's snapshot. `poeVersion` picks the base
 *  currency: Scalpel's `chaosValue` holds exalted on PoE2. */
export function priceBook(entries: readonly PriceEntry[], poeVersion: 1 | 2): PriceBook {
  const base: Unit = poeVersion === 2 ? 'exalted' : 'chaos'
  // One price per name: the currency entry wins (the host lists the core
  // currencies there), then the first one seen.
  const byNorm = new Map<string, Match & { currency: boolean }>()
  for (const e of entries) {
    if (!(e.chaosValue > 0)) continue
    const key = normName(e.name)
    if (!key) continue
    const currency = e.category === 'currency'
    const had = byNorm.get(key)
    if (!had || (currency && !had.currency)) byNorm.set(key, { name: e.name, value: e.chaosValue, currency })
  }
  const rates: Partial<Record<Unit, number>> = { [base]: 1 }
  for (const u of Object.keys(UNIT_NAME) as Unit[]) {
    if (u === base) continue
    const m = byNorm.get(normName(UNIT_NAME[u]))
    if (m) rates[u] = m.value
  }
  const keys = [...byNorm.keys()]
  const cache = new Map<string, Match | null>()

  const find = (name: string): Match | null => {
    const q = normName(name)
    if (q.length < 3) return null
    if (cache.has(q)) return cache.get(q)!
    let best: Match | null = null
    const exact = byNorm.get(q)
    if (exact) best = exact
    else {
      // The closest name within a quarter of its length. Digits must agree
      // exactly: "(Level 19)" and "(Level 18)" are different items.
      const digits = q.replace(/\D/g, '')
      let bestD = Infinity
      for (const k of keys) {
        if (Math.abs(k.length - q.length) > Math.max(2, q.length / 4)) continue
        if (k.replace(/\D/g, '') !== digits) continue
        const d = levenshtein(q, k)
        if (d < bestD) {
          bestD = d
          best = byNorm.get(k)!
        }
      }
      if (best && bestD > Math.max(1, Math.floor(normName(best.name).length / 4))) best = null
    }
    const out = best && { name: best.name, value: best.value }
    cache.set(q, out)
    return out
  }
  return { base, rates, find }
}

/** `value` (in the book's base currency) in the unit to show. 'auto' shows
 *  divines from one divine up, else the base currency. When the snapshot has
 *  no rate for the unit, the value stays in the base currency. */
export function convert(book: PriceBook, value: number, currency: Currency): { amount: number; unit: Unit } {
  let unit: Unit = currency === 'auto' ? book.base : currency
  if (currency === 'auto' && book.rates.divine && value >= book.rates.divine) unit = 'divine'
  const rate = book.rates[unit]
  if (!rate) return { amount: value, unit: book.base }
  return { amount: value / rate, unit }
}

/** "35", "5.8", "0.42", "1.2k". */
export function formatAmount(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(0)}k`
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`
  if (n >= 100) return n.toFixed(0)
  if (n >= 10) return n.toFixed(1).replace(/\.0$/, '')
  if (n >= 0.01) return n.toFixed(2).replace(/\.?0+$/, '')
  return n > 0 ? '<0.01' : '0'
}
