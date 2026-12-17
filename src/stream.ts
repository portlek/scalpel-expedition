/**
 * Grabs one frame of the game window through a desktop media stream, like
 * Scalpel's whiteboard mirrors. The capture runs on Chromium's capture
 * threads, not on Scalpel's main process: `ctx.captureGameWindow` takes a
 * full-screen thumbnail there (~400 ms at 1080p), which stalls the mouse hook
 * Scalpel runs on that process, so the cursor freezes.
 *
 * Uses the host's `window.api.screen` bridge, which the published SDK does not
 * type; when it is missing or the stream fails, the caller falls back to
 * `ctx.captureGameWindow`.
 */

import type { RgbaImage } from './image'
import { type SteadyFrame, steadyFrame } from './steady'

interface SourceInfo {
  sourceId: string
  /** Game client size in CSS px. */
  gameSize: { w: number; h: number }
}

interface ScreenApi {
  getGameWindowSource(): Promise<SourceInfo | null>
  onSourceInvalidated?(cb: () => void): () => void
}

/** Frames taller than this are scaled down (the analysis needs no more). */
const MAX_HEIGHT = 1080

/** How long to wait for another frame of a running stream. */
const NEXT_FRAME_MS = 200

let cached: SourceInfo | null = null
let watching = false

function screenApi(): ScreenApi | null {
  const api = (window as unknown as { api?: { screen?: Partial<ScreenApi> } }).api?.screen
  return api?.getGameWindowSource ? (api as ScreenApi) : null
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))])
}

export interface StreamFrame extends SteadyFrame {
  /** Frame px per game CSS px. */
  scale: number
}

/** One whole frame of the game's client area (steadyFrame), or null if the
 *  stream is unavailable. */
export async function grabGameFrame(): Promise<StreamFrame | null> {
  const api = screenApi()
  if (!api || !navigator.mediaDevices?.getUserMedia) return null
  if (!watching && api.onSourceInvalidated) {
    watching = true
    api.onSourceInvalidated(() => (cached = null))
  }
  // Resolving the source lists windows on Scalpel's main process: do it once.
  const info = cached ?? (await api.getGameWindowSource().catch(() => null))
  if (!info) return null

  let stream: MediaStream
  try {
    stream = await withTimeout(
      navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: info.sourceId } },
      } as unknown as MediaStreamConstraints),
      3000,
    )
  } catch {
    cached = null // the window may have been recreated: resolve it again next time
    return null
  }
  cached = info
  try {
    const video = document.createElement('video')
    video.muted = true
    video.srcObject = stream
    await withTimeout(video.play(), 3000)
    // Wait for a decoded frame, not just metadata.
    const v = video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }
    const decoded = () =>
      new Promise<void>((resolve) => {
        if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => resolve())
        else video.addEventListener('loadeddata', () => resolve(), { once: true })
      })
    await withTimeout(decoded(), 3000)
    const fw = video.videoWidth
    const fh = video.videoHeight
    if (!fw || !fh) return null
    // A windowed game's frame includes its borders and title bar: keep the
    // client area (borders equal left, right and bottom; the title bar on top).
    const dpr = window.devicePixelRatio || 1
    const cw = Math.min(Math.round(info.gameSize.w * dpr), fw)
    const ch = Math.min(Math.round(info.gameSize.h * dpr), fh)
    const border = Math.max(0, (fw - cw) / 2)
    const ox = border
    const oy = Math.max(0, fh - ch - border)
    const k = Math.min(1, MAX_HEIGHT / ch)
    const w = Math.round(cw * k)
    const h = Math.round(ch * k)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const g = canvas.getContext('2d', { willReadFrequently: true })
    if (!g) return null
    const grab = (): RgbaImage => {
      g.drawImage(video, ox, oy, cw, ch, 0, 0, w, h)
      return { width: w, height: h, data: g.getImageData(0, 0, w, h).data }
    }
    const steady = await steadyFrame(grab(), async () => {
      if (!v.requestVideoFrameCallback) return null
      try {
        await withTimeout(decoded(), NEXT_FRAME_MS)
        return grab()
      } catch {
        return null // nothing new on screen
      }
    })
    video.srcObject = null
    return { ...steady, scale: w / info.gameSize.w }
  } catch {
    return null
  } finally {
    for (const t of stream.getTracks()) t.stop()
  }
}
