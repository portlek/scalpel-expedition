/**
 * End-to-end check on saved Runeshape Combinations screenshots: row finding,
 * tesseract OCR and price matching against a saved poe.ninja snapshot (Runes
 * of Aldur, so the drawn labels carry that league).
 * DUMP=1 saves every crop sent to tesseract in test-output/ocr/.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import type { PriceEntry } from '@scalpelpoe/plugin-sdk'
import sharp from 'sharp'
import { createWorker, type Worker } from 'tesseract.js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readRewards } from '../src/analyze'
import type { RgbaImage } from '../src/image'
import { type Ocr, ocrPool, tesseractOcr } from '../src/ocr'
import { priceLabels, renderSvg, roughMeasure } from '../src/labels'
import { priceBook } from '../src/prices'
import { DEFAULT_CONFIG } from '../src/settings'

/** Expected rewards, top to bottom, as "stack x poe.ninja name". */
const CASES: Record<string, string[]> = {
  runeshape1: [
    "6x Blacksmith's Whetstone",
    "6x Arcanist's Etcher",
    "6x Armourer's Scrap",
    "4x Blacksmith's Whetstone",
    "4x Arcanist's Etcher",
    "4x Armourer's Scrap",
  ],
}

const entries = (JSON.parse(readFileSync('testdata/prices.json', 'utf-8')) as { entries: PriceEntry[] }).entries

let workers: Worker[] = []
let ocr: Ocr

beforeAll(async () => {
  workers = await Promise.all([0, 1].map(() => createWorker('eng', 1, { cachePath: 'node_modules/.cache/tesseract' })))
  let n = 0
  const encode = (img: RgbaImage) => {
    const png = sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), {
      raw: { width: img.width, height: img.height, channels: 4 },
    }).png()
    if (process.env.DUMP) {
      mkdirSync('test-output/ocr', { recursive: true })
      void png.clone().toFile(`test-output/ocr/${String(n++).padStart(3, '0')}.png`)
    }
    return png.toBuffer()
  }
  ocr = ocrPool(workers.map((w) => tesseractOcr(w, encode)))
}, 120_000)

afterAll(async () => {
  await Promise.all(workers.map((w) => w.terminate()))
})

async function load(name: string): Promise<RgbaImage> {
  const file = ['png', 'webp'].map((ext) => `testdata/${name}.${ext}`).find((f) => {
    try {
      readFileSync(f)
      return true
    } catch {
      return false
    }
  })!
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.byteLength) }
}

describe('screenshots', () => {
  const book = priceBook(entries, 2)
  for (const [name, expected] of Object.entries(CASES)) {
    it(name, async () => {
      const img = await load(name)
      const readings = await readRewards(img, ocr)
      const got = readings.map((r) => {
        const m = r.reward && book.find(r.reward.name)
        return r.reward && m ? `${r.reward.stack}x ${m.name}` : `?? ${r.text}`
      })
      mkdirSync('test-output', { recursive: true })
      writeFileSync(`test-output/${name}.log`, readings.map((r, i) => `${JSON.stringify(r.text)} -> ${got[i]}`).join('\n'))
      // The overlay's labels drawn on the screenshot, to look at.
      const { labels } = priceLabels(readings, book, DEFAULT_CONFIG)
      const svg = renderSvg(labels, img.width, img.height, roughMeasure, 'Runes of Aldur')
      await sharp(`testdata/${name}.png`).composite([{ input: Buffer.from(svg), top: 0, left: 0 }]).png().toFile(`test-output/${name}.png`)
      expect(got).toEqual(expected)
    }, 60_000)
  }
})
