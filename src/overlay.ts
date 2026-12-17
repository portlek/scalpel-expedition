/** The annotation overlay: capture the game, read the reward rows, draw their prices. */

import type { GameCapture, ScalpelPluginContext } from '@scalpelpoe/plugin-sdk'
import { createWorker } from 'tesseract.js'
import { readRewards } from './analyze'
import type { RgbaImage } from './image'
import { canvasMeasure, type Label, matchedNames, priceLabels, renderSvg } from './labels'
import { type Ocr, ocrPool, tesseractOcr } from './ocr'
import { currencyIcons, priceBook } from './prices'
import { findList, type Row } from './rows'
import { loadConfig, STORAGE_LAST_LOG } from './settings'
import { grabGameFrame } from './stream'
import { busiestPairs } from './volume'

/** Host APIs newer than the published SDK types (present in Scalpel 1.0.7). */
type HostExtras = { onOverlayVisibility?: (handler: (visible: boolean) => void) => () => void }

let ocrPromise: Promise<Ocr> | null = null

/** Tesseract workers run in parallel; each one reads one row at a time. */
const WORKERS = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1))

/** A small pool of tesseract workers per overlay window, created on first use
 *  (the first run downloads the OCR engine and English data from jsDelivr;
 *  the browser caches them after that). */
function getOcr(): Promise<Ocr> {
  const encode = (img: RgbaImage) => {
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const g = canvas.getContext('2d')!
    const image = g.createImageData(img.width, img.height)
    image.data.set(img.data)
    g.putImageData(image, 0, 0)
    return canvas
  }
  ocrPromise ??= Promise.all(Array.from({ length: WORKERS }, () => createWorker('eng', 1))).then((workers) =>
    ocrPool(workers.map((w) => tesseractOcr(w, encode))),
  )
  ocrPromise.catch(() => (ocrPromise = null))
  return ocrPromise
}

/** Where the frame sits over the game: frame size, frame px per CSS px, and
 *  the frame's top-left in game CSS px. */
type Frame = Pick<GameCapture, 'width' | 'height' | 'scale' | 'origin'>

/** The list sits at the left edge: only this much of the width (times the
 *  height) is read. */
const READ_WIDTH = 1.0

/** One frame of the game. A media-stream frame is preferred (captured off
 *  Scalpel's main process, so the mouse does not stall); the fallback
 *  `captureGameWindow` takes only the left part of the window. */
async function captureGame(ctx: ScalpelPluginContext): Promise<{ img: RgbaImage; rows: Row[]; gain: number; frame: Frame; captured: string } | null> {
  const t = await grabGameFrame()
  if (t) {
    const { img, rows, gain, frames } = t
    return { img, rows, gain, frame: { width: img.width, height: img.height, scale: t.scale, origin: { x: 0, y: 0 } }, captured: `stream ${img.width}x${img.height}, ${frames} frames` }
  }
  const full = await ctx.captureGameWindow({ x: 0, y: 0, width: 1, height: 1 })
  if (!full) return null
  const { width: gw, height: gh } = full.gameSize
  const cap = await ctx.captureGameWindow({ x: 0, y: 0, width: Math.min(gw, Math.round(gh * READ_WIDTH)), height: gh })
  if (!cap) return null
  const img = { width: cap.width, height: cap.height, data: cap.pixels }
  return { img, ...findList(img), frame: cap, captured: `area ${cap.width}x${cap.height}` }
}

/** The host's poe.ninja snapshot; fetched now if the host has none yet. */
async function getSnapshot(ctx: ScalpelPluginContext) {
  const snap = await ctx.prices.getPrices()
  if (snap.prices.length) return snap
  await ctx.prices.refresh().catch(() => undefined)
  return ctx.prices.getPrices()
}

export function mountOverlay(ctx: ScalpelPluginContext, container: HTMLElement): () => void {
  const measure = canvasMeasure()
  const layer = document.createElement('div')
  layer.style.cssText = 'position:absolute;inset:0;pointer-events:none'
  container.appendChild(layer)
  let run = 0

  /** Puts frame-px SVG markup over the game window. */
  const show = (svgMarkup: string, cap: Frame) => {
    layer.innerHTML = svgMarkup
    const svg = layer.querySelector('svg')
    if (!svg) return
    svg.setAttribute('width', String(cap.width / cap.scale))
    svg.setAttribute('height', String(cap.height / cap.scale))
    svg.style.cssText = `position:absolute;left:${cap.origin.x}px;top:${cap.origin.y}px`
  }

  /** A short message near the top-left, where the list would be. */
  const message = (text: string) => {
    layer.innerHTML = ''
    const div = document.createElement('div')
    div.textContent = text
    div.style.cssText =
      'position:absolute;left:12%;top:9%;padding:8px 12px;border-radius:var(--radius, 10px);' +
      'background:var(--bg-solid-translucent, rgba(23,24,33,0.95));' +
      "border:1px solid var(--warn, #e67e22);color:var(--warn, #e67e22);font:600 14px 'Segoe UI',Arial,sans-serif"
    layer.appendChild(div)
  }

  const refresh = async () => {
    const id = ++run
    layer.innerHTML = '' // nothing of ours in the capture
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    const t0 = performance.now()
    const got = await captureGame(ctx)
    const tCap = performance.now()
    if (id !== run) return
    if (!got) return // PoE not focused
    const { img, rows, gain, frame, captured } = got

    // Rows come from pixel colours alone: mark them at once while OCR runs.
    if (!rows.length) {
      message('Rune Price Checker: no Runeshape Combinations list on screen')
      void ctx.storage.set(STORAGE_LAST_LOG, { at: Date.now(), log: [`no rows found (${captured})`] })
      return
    }
    const pending: Label[] = rows.map((row) => ({ row, text: ocrPromise ? '…' : 'loading OCR', tone: 'pending' }))
    show(renderSvg(pending, frame.width, frame.height, measure), frame)

    try {
      const [ocr, cfg, snap] = await Promise.all([getOcr(), loadConfig(ctx), getSnapshot(ctx)])
      const tOcr = performance.now()
      const readings = await readRewards(img, ocr, rows)
      const book = priceBook(snap.prices, ctx.getPoeVersion())
      // 'auto' shows each item in the currency it trades in most.
      const busiest = cfg.currency === 'auto' ? await busiestPairs(matchedNames(readings, book)) : undefined
      const { labels, log } = priceLabels(readings, book, cfg, busiest)
      const tEnd = performance.now()
      if (id !== run) return
      show(renderSvg(labels, frame.width, frame.height, measure, ctx.getLeague(), currencyIcons(ctx.getPoeVersion())), frame)
      const ms = (from: number, to: number) => `${Math.round(to - from)} ms`
      log.unshift(
        `league ${ctx.getLeague()}, ${snap.prices.length} prices` +
          (snap.updatedAt ? ` from ${new Date(snap.updatedAt).toLocaleTimeString()}` : ' (not fetched yet)') +
          `, 1 div = ${book.rates.divine?.toFixed(1) ?? '?'} ${book.base}, 1 chaos = ${book.rates.chaos?.toFixed(2) ?? '?'} ${book.base}`,
      )
      if (gain > 1) log.push(`HDR: colours read as ${gain}x brighter than the game drew them`)
      if (gain < 1) log.push(`dark picture: colours read as ${gain}x as bright as usual`)
      log.push(`time: capture ${ms(t0, tCap)}, OCR start ${ms(tCap, tOcr)}, reading ${ms(tOcr, tEnd)} (${WORKERS} workers, ${captured})`)
      void ctx.storage.set(STORAGE_LAST_LOG, { at: Date.now(), log })
    } catch (e) {
      ctx.log('rune price checker: reading failed', e)
      if (id === run) message('Rune Price Checker: reading failed (see the log)')
    }
  }

  void refresh()
  const off = (ctx as ScalpelPluginContext & HostExtras).onOverlayVisibility?.((visible) => {
    if (visible) void refresh()
    else {
      run++
      layer.innerHTML = ''
    }
  })
  return () => {
    run++
    off?.()
    layer.remove()
  }
}
