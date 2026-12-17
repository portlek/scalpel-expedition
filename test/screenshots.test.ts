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
import { currencyIcons, priceBook } from '../src/prices'
import { findList, findRows } from '../src/rows'
import { DEFAULT_CONFIG } from '../src/settings'
import { steadyFrame } from '../src/steady'

/** Expected rewards, top to bottom, as "stack x poe.ninja name". */
const CASES: Record<string, string[]> = {
  // In-game 2026-12-17, cropped: the row under the mouse glows into the dark
  // page around it, which ran it together with the row above.
  'runeshape6-crop': [
    "4x Blacksmith's Whetstone",
    "4x Arcanist's Etcher",
    "4x Armourer's Scrap",
    '2x Regal Orb',
    "1x Gemcutter's Prism",
    "1x Glassblower's Bauble",
    '2x Orb of Transmutation',
    '2x Orb of Augmentation',
    "2x Artificer's Orb",
    '1x Regal Orb',
    "2x Arcanist's Etcher",
  ],
  // Issue #3, cropped: plates barely light enough to pass for plates.
  'runeshape5-crop': ['1x Greater Inspiration Rune', '1x Greater Mind Rune', '1x Greater Rebirth Rune'],
  // In-game 2026-12-15, cropped: a short row's text and icons cut its plate
  // lines for longer than a plain break, splitting it into two short bands.
  'runeshape4-crop': [
    '1x Perfect Chaos Orb',
    '1x Perfect Exalted Orb',
    '1x Perfect Orb of Transmutation',
    '1x Perfect Orb of Augmentation',
    '3x Chaos Orb',
  ],
  // In-game 2026-12-14, cropped: ornaments on the second plate split its icons
  // from its text, which drew a "???" label between the two rows.
  'runeshape3-crop': ["1x Vorana's Saga", '3x Greater Exalted Orb'],
  // In-game 2026-12-07, cropped: taller rows carry their icons above the text.
  'runeshape2-crop': [
    '3x Greater Regal Orb',
    '3x Greater Chaos Orb',
    '3x Greater Exalted Orb',
    '1x Greater Chaos Orb',
    '1x Greater Exalted Orb',
    '1x Greater Regal Orb',
  ],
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
// On runeshape5 but not in the snapshot: a stand-in entry (not a real price),
// so the test checks the reading and not the nearest other name.
entries.push({ ...entries.find((e) => e.name === 'Greater Mind Rune')!, name: 'Greater Rebirth Rune' })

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

/** Crops are pasted where the list sits on a full frame: [frame w, h, x, y]. */
const PLACE: Record<string, [number, number, number, number]> = {
  'runeshape5-crop': [2560, 1440, 0, 160],
  'runeshape2-crop': [2560, 1440, 484, 177],
  'runeshape3-crop': [1920, 1080, 0, 0],
  'runeshape4-crop': [1920, 1080, 0, 410],
  'runeshape6-crop': [1920, 1080, 0, 120],
  'runeshape7-crop': [1920, 1080, 0, 120],
  'runeshape8-crop': [1920, 1080, 0, 95],
  'runeshape9-crop': [1920, 1080, 0, 95],
}

async function load(name: string): Promise<RgbaImage> {
  const img = await loadFile(name)
  const place = PLACE[name]
  if (!place) return img
  const [W, H, ox, oy] = place
  const data = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < img.height; y++) {
    data.set(img.data.subarray(y * img.width * 4, (y + 1) * img.width * 4), ((y + oy) * W + ox) * 4)
  }
  return { width: W, height: H, data }
}

async function loadFile(name: string): Promise<RgbaImage> {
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
      writeFileSync(
        `test-output/${name}.log`,
        readings.map((r, i) => `${JSON.stringify(r.text)} -> ${got[i]}  row y ${r.row.y0}-${r.row.y1}, text y ${r.row.textY0}-${r.row.textY1}`).join('\n'),
      )
      // The text line sits inside its plate.
      for (const r of readings) {
        expect(r.row.textY0).toBeGreaterThanOrEqual(r.row.y0)
        expect(r.row.textY1).toBeLessThanOrEqual(r.row.y1)
      }
      // The overlay's labels drawn on the screenshot, to look at.
      const { labels } = priceLabels(readings, book, DEFAULT_CONFIG)
      const svg = renderSvg(labels, img.width, img.height, roughMeasure, 'Runes of Aldur', currencyIcons(2))
      const raw = { raw: { width: img.width, height: img.height, channels: 4 as const } }
      await sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), raw)
        .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
        .png()
        .toFile(`test-output/${name}.png`)
      expect(got).toEqual(expected)
    }, 60_000)
  }
})

/** `img` as an 8-bit capture with HDR on shows it: `gain` times brighter in
 *  linear light, clipped at white. */
function hdr(img: RgbaImage, gain: number): RgbaImage {
  const lin = (v: number) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
  const srgb = (l: number) => 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * Math.min(1, l) ** (1 / 2.4) - 0.055)
  const lut = Uint8Array.from({ length: 256 }, (_, v) => Math.round(srgb(gain * lin(v))))
  const data = new Uint8ClampedArray(img.data.length)
  for (let i = 0; i < data.length; i++) data[i] = i % 4 === 3 ? 255 : lut[img.data[i]]
  return { width: img.width, height: img.height, data }
}

describe('HDR', () => {
  // Issue #1 of Stash Ninja: with HDR on, the white of a capture is about
  // twice as bright as the game drew it, and clipped. The plates go white
  // and the page turns the beige the plates were.
  const book = priceBook(entries, 2)
  for (const gain of [2, 3]) {
    for (const [name, expected] of Object.entries(CASES)) {
      // At 1920x1080, 3x clips the thin letters of runeshape6 past reading.
      if (name === 'runeshape6-crop' && gain === 3) continue
      it(`${name} at ${gain}x`, async () => {
        const img = hdr(await load(name), gain)
        const { rows, gain: found } = findList(img)
        // runeshape5 is darker than usual: 2x brings it close to the usual colours.
        if (!(name === 'runeshape5-crop' && gain === 2)) expect(found).toBeGreaterThan(1)
        const readings = await readRewards(img, ocr, rows)
        const got = readings.map((r) => {
          const m = r.reward && book.find(r.reward.name)
          return r.reward && m ? `${r.reward.stack}x ${m.name}` : `?? ${r.text}`
        })
        expect(got).toEqual(expected)
      }, 60_000)
    }
  }
})

describe('dark picture', () => {
  // Issue #3: a picture a little darker than the plates' usual colours had no
  // rows at all.
  const book = priceBook(entries, 2)
  for (const k of [0.9, 0.8]) {
    for (const [name, expected] of Object.entries(CASES)) {
      it(`${name} at ${k}x`, async () => {
        const img = await load(name)
        for (let i = 0; i < img.data.length; i++) if (i % 4 !== 3) img.data[i] *= k
        const readings = await readRewards(img, ocr)
        const got = readings.map((r) => {
          const m = r.reward && book.find(r.reward.name)
          return r.reward && m ? `${r.reward.stack}x ${m.name}` : `?? ${r.text}`
        })
        expect(got).toEqual(expected)
      }, 60_000)
    }
  }
})

describe('rows', () => {
  // The game world right of the list can be sand or rock the colour of a
  // plate: it must not join two plates across the dark page between them.
  it('ignores plate-coloured ground right of the list', async () => {
    const img = await load('runeshape4-crop')
    const plain = findRows(img).map((r) => [r.y0, r.y1])
    for (let y = 0; y < img.height; y++) {
      for (let x = 720; x < 900; x++) img.data.set([190, 170, 140, 255], (y * img.width + x) * 4)
    }
    expect(plain).toHaveLength(5)
    expect(findRows(img).map((r) => [r.y0, r.y1])).toEqual(plain)
    expect(findList(img).rows.map((r) => [r.y0, r.y1])).toEqual(plain)
  })

  // In-game 2026-12-17, cropped: the right edge of one plate (Level 16) ran on
  // into the page at the gain that found the most rows, which dropped it.
  it('fills in a row that the best gain missed', async () => {
    const img = await load('runeshape7-crop')
    const tops = [154, 201, 249, 296, 343, 389, 438, 485, 532, 580, 627]
    for (const k of [1, 0.97, 0.94, 0.9]) {
      const dark = { ...img, data: img.data.map((v, i) => (i % 4 === 3 ? v : v * k)) }
      const { rows } = findList(dark)
      expect(rows).toHaveLength(tops.length)
      rows.forEach((r, i) => expect(Math.abs(r.y0 - tops[i])).toBeLessThanOrEqual(2))
    }
  })

  // In-game 2026-12-17, cropped: the row scrolled halfway out at the top was
  // filled in and drew a "???" label.
  it('leaves out a row cut by the top of the list', async () => {
    const { rows } = findList(await load('runeshape8-crop'))
    expect(rows.map((r) => r.y0).filter((y) => y < 175)).toEqual([])
    expect(rows.length).toBeGreaterThanOrEqual(3)
  })

  // In-game 2026-12-17, cropped: two rewards above a page of darker
  // undiscovered ones, run together at the gain that suits those.
  it('keeps rewards apart above undiscovered ones', async () => {
    const tops = findList(await load('runeshape9-crop')).rows.map((r) => r.y0)
    expect(tops.slice(0, 2)).toEqual([154, 201])
  })
})

describe('half-drawn frames', () => {
  // In-game 2026-12-17: one capture in about fifty had the game world where
  // part of the list should be, and the rows there got no label.
  const torn = (img: RgbaImage, y0: number, y1: number): RgbaImage => {
    const data = img.data.slice()
    for (let i = y0 * img.width * 4; i < y1 * img.width * 4; i++) if (i % 4 !== 3) data[i] = 40
    return { ...img, data }
  }
  const feed = (frames: RgbaImage[]) => async () => frames.shift() ?? null

  it('keeps the first frame when the next one agrees', async () => {
    const img = await load('runeshape7-crop')
    const r = await steadyFrame(img, feed([img, img, img]))
    expect(r.rows).toHaveLength(11)
    expect(r.frames).toBe(2)
  })
  it('moves on from a half-drawn frame', async () => {
    const img = await load('runeshape7-crop')
    const r = await steadyFrame(torn(img, 460, 610), feed([img, img, img]))
    expect(r.img).toBe(img)
    expect(r.rows).toHaveLength(11)
    expect(r.frames).toBe(3)
  })
  it('ignores a half-drawn frame after a whole one', async () => {
    const img = await load('runeshape7-crop')
    const r = await steadyFrame(img, feed([torn(img, 460, 610), img, img]))
    expect(r.img).toBe(img)
    expect(r.rows).toHaveLength(11)
  })
  it('makes do when no more frames come', async () => {
    const img = await load('runeshape7-crop')
    expect((await steadyFrame(img, feed([]))).rows).toHaveLength(11)
  })
})
