import { readFileSync } from 'node:fs'
import type { PriceEntry } from '@scalpelpoe/plugin-sdk'
import { describe, expect, it } from 'vitest'
import { parseReward } from '../src/parse'
import { convert, formatAmount, priceBook } from '../src/prices'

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
