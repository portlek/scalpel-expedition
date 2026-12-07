/** What to draw next to each reward row, and drawing it as SVG. */

import type { Reading } from './analyze'
import { convert, formatAmount, type PriceBook, UNIT_SHORT } from './prices'
import type { Row } from './rows'
import type { Config } from './settings'

export type Tone = 'best' | 'normal' | 'unknown' | 'pending'

export interface Label {
  row: Row
  /** "34.9 ex", or "???" when the reward is not priced. */
  text: string
  /** "5.8 ea" for stacks, when enabled. */
  sub?: string
  tone: Tone
}

export const TONE_COLOR: Record<Tone, string> = {
  best: '#3ddc5a',
  normal: '#e8e6e3',
  unknown: '#ff9a3c',
  pending: '#8a8f98',
}

/** One label per reading: the stack's total in the chosen currency. */
export function priceLabels(readings: Reading[], book: PriceBook, cfg: Config): { labels: Label[]; log: string[] } {
  const log: string[] = []
  const totals = readings.map((r) => {
    const m = r.reward && book.find(r.reward.name)
    log.push(`${JSON.stringify(r.text)} -> ${r.reward && m ? `${r.reward.stack}x ${m.name} @ ${m.value.toFixed(3)} ${book.base}` : 'no match'}`)
    return r.reward && m ? { unit: m.value, total: m.value * r.reward.stack, stack: r.reward.stack } : null
  })
  const best = Math.max(0, ...totals.map((t) => t?.total ?? 0))
  const priced = totals.filter(Boolean).length
  const labels = readings.map((r, i): Label => {
    const t = totals[i]
    if (!t) return { row: r.row, text: '???', tone: 'unknown' }
    const total = convert(book, t.total, cfg.currency)
    const label: Label = {
      row: r.row,
      text: `${formatAmount(total.amount)} ${UNIT_SHORT[total.unit]}`,
      tone: cfg.highlightBest && priced > 1 && t.total === best ? 'best' : 'normal',
    }
    if (cfg.showUnit && t.stack > 1) {
      // The unit price in the same currency as the total, so they compare.
      const each = t.unit / (book.rates[total.unit] ?? 1)
      label.sub = `${formatAmount(each)} ea`
    }
    return label
  })
  return { labels, log }
}

/** Text width in px for a font size and weight. */
export type Measure = (text: string, size: number, bold: boolean) => number

/** Canvas text measurement (browser). */
export function canvasMeasure(): Measure {
  const g = document.createElement('canvas').getContext('2d')!
  return (text, size, bold) => {
    g.font = `${bold ? 700 : 400} ${size}px ${FONT}`
    return g.measureText(text).width
  }
}

/** A rough measure without a canvas (tests). */
export const roughMeasure: Measure = (text, size, bold) => text.length * size * (bold ? 0.6 : 0.55)

const FONT = "'Segoe UI', Arial, sans-serif"

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** The labels as an SVG over a `width` x `height` frame (frame px). The label
 *  size follows the row height; the gap to the plate follows `height`. */
export function renderSvg(labels: Label[], width: number, height: number, measure: Measure): string {
  const parts: string[] = []
  const gapX = Math.round(height * 0.045)
  for (const l of labels) {
    const rowH = l.row.y1 - l.row.y0
    const size = Math.max(11, Math.round(rowH * 0.36))
    const subSize = Math.round(size * 0.78)
    const padX = Math.round(size * 0.55)
    const boxH = Math.round(size * 1.7)
    const mainW = measure(l.text, size, true)
    const subW = l.sub ? measure(l.sub, subSize, false) + size * 0.5 : 0
    const w = Math.round(mainW + subW + padX * 2)
    const x = l.row.x1 + gapX
    const y = Math.round((l.row.y0 + l.row.y1) / 2 - boxH / 2)
    const color = TONE_COLOR[l.tone]
    const base = y + boxH / 2 + size * 0.35
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${boxH}" rx="${Math.round(size * 0.3)}" fill="rgba(14,14,16,0.9)" stroke="${color}" stroke-width="${Math.max(1, Math.round(size / 9))}"/>`,
      `<text x="${x + padX}" y="${base}" font-family="${FONT}" font-size="${size}" font-weight="700" fill="${color}">${esc(l.text)}</text>`,
    )
    if (l.sub) {
      parts.push(
        `<text x="${x + padX + mainW + size * 0.5}" y="${base}" font-family="${FONT}" font-size="${subSize}" fill="#9aa0a8">${esc(l.sub)}</text>`,
      )
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${parts.join('')}</svg>`
}
