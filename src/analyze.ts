/** Reads the reward rows of the Runeshape Combinations list. */

import { crop, ocrPrep, resize, type RgbaImage } from './image'
import type { Ocr } from './ocr'
import { parseReward, type Reward } from './parse'
import { findRows, type Row } from './rows'

export interface Reading {
  row: Row
  /** The raw OCR text, for the log. */
  text: string
  /** Null when no name could be read. */
  reward: Reward | null
}

/** OCR reads this font best with letters about this tall (px). */
const TARGET_ROW_H = 64

/** The text part of a row, ready for OCR. */
export function rowCrop(img: RgbaImage, row: Row): RgbaImage {
  const h = row.y1 - row.y0
  const pad = Math.round(img.height * 0.008)
  const x0 = Math.max(row.x0, row.textX0 - pad)
  const x1 = row.x1 - Math.round(img.height * 0.004)
  const y0 = row.y0 + Math.round(h * 0.12)
  const y1 = row.y1 - Math.round(h * 0.12)
  const part = ocrPrep(crop(img, x0, y0, x1 - x0, y1 - y0))
  const k = Math.min(3, Math.max(1, TARGET_ROW_H / part.height))
  return k > 1.05 ? resize(part, Math.round(part.width * k), Math.round(part.height * k)) : part
}

/** Every reward row on screen and what it says, top to bottom. */
export async function readRewards(img: RgbaImage, ocr: Ocr): Promise<Reading[]> {
  const rows = findRows(img)
  return Promise.all(
    rows.map(async (row) => {
      const lines = await ocr(rowCrop(img, row), 'line')
      const text = lines.map((l) => l.text).join(' ')
      return { row, text, reward: parseReward(text) }
    }),
  )
}
