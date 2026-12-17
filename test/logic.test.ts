import { readFileSync } from 'node:fs'
import type { PriceEntry } from '@scalpelpoe/plugin-sdk'
import { describe, expect, it } from 'vitest'
import { parseReward } from '../src/parse'
import type { Reading } from '../src/analyze'
import { priceLabels, renderSvg, roughMeasure } from '../src/labels'
import { convert, currencyIcons, formatAmount, priceBook } from '../src/prices'
import { cleanConfig, DEFAULT_CONFIG } from '../src/settings'
import { busiestPair, type Pair } from '../src/volume'

const entries = (JSON.parse(readFileSync('testdata/prices.json', 'utf-8')) as { entries: PriceEntry[] }).entries

describe('parseReward', () => {
  it('reads the stack and the name', () => {
    expect(parseReward("6x Blacksmith's Whetstone")).toEqual({ stack: 6, name: "Blacksmith's Whetstone" })
    expect(parseReward('4x Arcanist’s Etcher')).toEqual({ stack: 4, name: "Arcanist's Etcher" })
  })
  it('drops junk around the line', () => {
    expect(parseReward("Li 6x Armourer's Scrap:")).toEqual({ stack: 6, name: "Armourer's Scrap" })
    expect(parseReward('| 2x Thaumaturgic Flux (Level 19).')).toEqual({ stack: 2, name: 'Thaumaturgic Flux (Level 19)' })
  })
  it('fixes OCR slips in the stack', () => {
    expect(parseReward('lx Perfect Flux')).toEqual({ stack: 1, name: 'Perfect Flux' })
    expect(parseReward('lox Greater Iron Rune')).toEqual({ stack: 10, name: 'Greater Iron Rune' })
  })
  it('takes a line without a stack as one item', () => {
    expect(parseReward('Perfect Flux')).toEqual({ stack: 1, name: 'Perfect Flux' })
  })
  it('rejects lines without a name', () => {
    expect(parseReward('6x')).toBeNull()
    expect(parseReward('—')).toBeNull()
  })
})

describe('priceBook', () => {
  const book = priceBook(entries, 2)
  it('finds exact and misread names', () => {
    expect(book.find("Blacksmith's Whetstone")?.name).toBe("Blacksmith's Whetstone")
    expect(book.find('Blacksmiths Whetstane')?.name).toBe("Blacksmith's Whetstone")
    expect(book.find("Arcanist's Etcner")?.name).toBe("Arcanist's Etcher")
  })
  it('never swaps a level', () => {
    expect(book.find('Thaumaturgic Flux (Level 19)')?.name).toBe('Thaumaturgic Flux (Level 19)')
    expect(book.find('Thaumaturgic Flux (Level 99)')).toBeNull()
  })
  it('rejects unknown names', () => {
    expect(book.find('Hello World')).toBeNull()
  })
  it('never shows the price of a similar item', () => {
    // In game 2026-12-17: the first has no price on poe.ninja, the second has.
    expect(book.find('Greater Charging Rune')?.name).toBe('Greater Charging Rune')
    expect(book.find('Lesser Charging Rune')).toBeNull()
    expect(book.find('Greater Rebirth Rune')).toBeNull()
  })
  it('reads through the OCR slips seen in game', () => {
    expect(book.find('Sagawal’s Rune of the Sky')?.name).toBe("Saqawal's Rune of the Sky")
    expect(book.find('Ln Courtesan Mannan’s Rune of Cruelty')?.name).toBe("Courtesan Mannan's Rune of Cruelty")
    expect(book.find('Wardine Rune of Hollowing')?.name).toBe('Warding Rune of Hollowing')
    expect(book.find('x Thrud’s Might')?.name).toBe("Thrud's Might")
  })
  it('converts to the chosen currency', () => {
    const v = book.find("Blacksmith's Whetstone")!.value * 6
    expect(convert(book, v, 'exalted').unit).toBe('exalted')
    expect(convert(book, v, 'exalted').amount).toBeCloseTo(v)
    expect(convert(book, v, 'divine').amount).toBeCloseTo(v / book.rates.divine!)
    expect(convert(book, v, 'chaos').amount).toBeCloseTo(v / book.rates.chaos!)
    expect(convert(book, v, 'auto').unit).toBe('exalted')
    expect(convert(book, book.rates.divine! * 2, 'auto')).toEqual({ amount: 2, unit: 'divine' })
  })
  it('falls back to the base currency without a rate', () => {
    const bare = priceBook([{ name: 'Foo Bar', category: 'runes', chaosValue: 3 }], 2)
    expect(convert(bare, 3, 'divine')).toEqual({ amount: 3, unit: 'exalted' })
  })
})

describe('formatAmount', () => {
  it('rounds to a readable length', () => {
    expect(formatAmount(1234)).toBe('1.2k')
    expect(formatAmount(123.4)).toBe('123')
    expect(formatAmount(34.94)).toBe('34.9')
    expect(formatAmount(5)).toBe('5')
    expect(formatAmount(0.4249)).toBe('0.42')
    expect(formatAmount(0.001)).toBe('<0.01')
  })
})

/** poe.ninja exchange details of Blacksmith's Whetstone, 2026-12-07. */
const WHETSTONE_PAIRS: Pair[] = [
  { currency: 'divine', rate: 0.01212, volumePerHour: 0.6667 },
  { currency: 'exalted', rate: 4.24, volumePerHour: 0.4257 },
  { currency: 'chaos', rate: 0.6667, volumePerHour: 1.96 },
]

describe('auto currency by volume', () => {
  const book = priceBook(entries, 2)
  const row = { x0: 0, y0: 0, x1: 10, y1: 10, textX0: 0, textY0: 2, textY1: 8 }
  const reading = (text: string, stack: number, name: string): Reading => ({ row, text, reward: { stack, name } })
  const readings = [reading('6x Whetstone', 6, "Blacksmith's Whetstone"), reading('4x Etcher', 4, "Arcanist's Etcher")]

  it('picks the pair with the highest volume', () => {
    expect(busiestPair(WHETSTONE_PAIRS)?.currency).toBe('chaos')
    expect(busiestPair([{ currency: 'mirror', rate: 1, volumePerHour: 99 }])).toBeNull()
    expect(busiestPair([])).toBeNull()
  })

  it("shows an item in its busiest pair's currency, at poe.ninja's value", () => {
    const busiest = new Map([["Blacksmith's Whetstone", busiestPair(WHETSTONE_PAIRS)]])
    const { labels } = priceLabels(readings, book, DEFAULT_CONFIG, busiest)
    // 5.82 ex each / 92.03 ex per chaos, not the chaos pair's own 0.6667.
    expect(labels[0].text).toBe('0.38 c')
    expect(labels[0].sub).toBe('0.06 ea')
    // No volume data: the plain auto rule (exalted below one divine).
    expect(labels[1].text).toMatch(/ ex$/)
  })

  it('ignores volume when a currency is chosen', () => {
    const busiest = new Map([["Blacksmith's Whetstone", busiestPair(WHETSTONE_PAIRS)]])
    const { labels } = priceLabels(readings, book, { ...DEFAULT_CONFIG, currency: 'exalted' }, busiest)
    expect(labels[0].text).toMatch(/ ex$/)
  })
})

describe('renderSvg', () => {
  const row = { x0: 0, y0: 100, x1: 400, y1: 150, textX0: 100, textY0: 115, textY1: 135 }
  const label = { row, text: '34.9 ex', amount: '34.9', unit: 'exalted' as const, sub: '5.82 ea', tone: 'best' as const }

  it('draws a currency icon and abbreviation when an icon URL is provided', () => {
    const svg = renderSvg([label], 1920, 1080, roughMeasure, 'Runes of Aldur', { exalted: 'https://example.com/ex.png' })
    expect(svg).toContain('<image href="https://example.com/ex.png"')
    expect(svg).toContain('>34.9</text>')
    expect(svg).toContain('>ex</text>')
  })

  it('falls back to text unit when no icon URL is provided', () => {
    const svg = renderSvg([label], 1920, 1080, roughMeasure)
    expect(svg).toContain('>34.9 ex</text>')
    expect(svg).not.toContain('<image')
  })

  it('provides bundled fallback currency icons outside Scalpel', () => {
    const icons = currencyIcons(2)
    expect(icons.exalted).toMatch(/^data:image\/png;base64,/)
    expect(icons.chaos).toMatch(/^data:image\/png;base64,/)
    expect(icons.divine).toMatch(/^data:image\/png;base64,/)
  })
})

describe('cleanConfig', () => {
  it('defaults dismissOnClick to true and respects false', () => {
    expect(cleanConfig(null, null, null).dismissOnClick).toBe(true)
    expect(cleanConfig(null, null, null, false).dismissOnClick).toBe(false)
  })
})

describe('renderSvg', () => {
  it('starts every label at one x, whatever each plate measured', () => {
    const row = (x1: number, y: number) => ({ x0: 0, y0: y, x1, y1: y + 50, textX0: 100, textY0: y + 15, textY1: y + 35 })
    const labels = [670, 667, 669].map((x1, i) => ({ row: row(x1, 100 + i * 60), text: '1 ex', tone: 'normal' as const }))
    const xs = [...renderSvg(labels, 1920, 1080, roughMeasure).matchAll(/<rect x="(\d+)"/g)].map((m) => Number(m[1]))
    expect(xs).toEqual([719, 719, 719])
  })
})
