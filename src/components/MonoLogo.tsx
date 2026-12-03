import { useEffect, useState } from "react"
import { Building2 } from "lucide-react"

/**
 * Shows a client logo in one colour: its background (found from the image edges) is removed and
 * the rest is drawn in grey tones, dark on the light theme and flipped to light on the dark theme.
 * Falls back to a greyscale <img>, or the company name, if the image cannot be read.
 */
type Mark = { url: string; aspect: number; density: number }
const cache = new Map<string, Promise<Mark | null>>()

type RGB = { r: number; g: number; b: number }
type Box = { x0: number; y0: number; x1: number; y1: number }

/** Separates a logo from its background: returns a soft coverage value (0–1) per pixel and the logo's box. */
function extractMask(px: Uint8ClampedArray, w: number, h: number): { alpha: Float32Array; box: Box; flat: boolean } | null {
  const alpha = (p: number) => px[p * 4 + 3]
  const dist = (p: number, c: RGB) => Math.hypot(px[p * 4] - c.r, px[p * 4 + 1] - c.g, px[p * 4 + 2] - c.b)
  const distPx = (p: number, q: number) => Math.hypot(px[p * 4] - px[q * 4], px[p * 4 + 1] - px[q * 4 + 1], px[p * 4 + 2] - px[q * 4 + 2])

  const ring = (bx: Box) => {
    const out: number[] = []
    for (let x = bx.x0; x <= bx.x1; x++) { out.push(bx.y0 * w + x, bx.y1 * w + x) }
    for (let y = bx.y0 + 1; y < bx.y1; y++) { out.push(y * w + bx.x0, y * w + bx.x1) }
    return out
  }
  const dominant = (ps: number[]) => {
    const buckets = new Map<number, { n: number; r: number; g: number; b: number }>()
    let clear = 0
    for (const p of ps) {
      if (alpha(p) < 40) { clear++; continue }
      const i = p * 4
      const key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4)
      const k = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 }
      k.n++; k.r += px[i]; k.g += px[i + 1]; k.b += px[i + 2]
      buckets.set(key, k)
    }
    let best = { n: 0, r: 255, g: 255, b: 255 }
    buckets.forEach(k => { if (k.n > best.n) best = k })
    const c = best.n ? { r: best.r / best.n, g: best.g / best.n, b: best.b / best.n } : { r: 255, g: 255, b: 255 }
    return { c, share: best.n / Math.max(1, ps.length), clear: clear / Math.max(1, ps.length) }
  }
  // Flood the background in from the box edges, following gradients and texture.
  const segment = (bx: Box, bg: RGB | null) => {
    const fg = new Uint8Array(w * h)
    if (!bg) {
      for (let y = bx.y0; y <= bx.y1; y++) for (let x = bx.x0; x <= bx.x1; x++) { const p = y * w + x; if (alpha(p) >= 110) fg[p] = 1 }
      return fg
    }
    const seen = new Uint8Array(w * h)
    const queue = new Int32Array(w * h)
    let head = 0, tail = 0
    for (const p of ring(bx)) if (!seen[p] && (alpha(p) < 40 || dist(p, bg) < 60)) { seen[p] = 1; queue[tail++] = p }
    while (head < tail) {
      const p = queue[head++]
      const x = p % w, y = (p - x) / w
      const next = [x > bx.x0 ? p - 1 : -1, x < bx.x1 ? p + 1 : -1, y > bx.y0 ? p - w : -1, y < bx.y1 ? p + w : -1]
      for (const q of next) {
        if (q < 0 || seen[q]) continue
        if (alpha(q) < 40 || (distPx(q, p) < 24 && dist(q, bg) < 90)) { seen[q] = 1; queue[tail++] = q }
      }
    }
    for (let y = bx.y0; y <= bx.y1; y++) for (let x = bx.x0; x <= bx.x1; x++) {
      const p = y * w + x
      // Holes inside letters match the background colour even when the flood can't reach them.
      if (!seen[p] && alpha(p) >= 40 && dist(p, bg) >= 36) fg[p] = 1
    }
    return fg
  }
  const despeckle = (fg: Uint8Array, bx: Box) => {
    for (let pass = 0; pass < 2; pass++) {
      const drop: number[] = []
      for (let y = bx.y0; y <= bx.y1; y++) for (let x = bx.x0; x <= bx.x1; x++) {
        const p = y * w + x
        if (!fg[p]) continue
        let n = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue
          const xx = x + dx, yy = y + dy
          if (xx >= 0 && yy >= 0 && xx < w && yy < h && fg[yy * w + xx]) n++
        }
        if (n < 3) drop.push(p)
      }
      for (const p of drop) fg[p] = 0
    }
  }
  const bounds = (fg: Uint8Array, bx: Box) => {
    let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0
    for (let y = bx.y0; y <= bx.y1; y++) for (let x = bx.x0; x <= bx.x1; x++) {
      if (!fg[y * w + x]) continue
      count++
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
    }
    return x1 < 0 ? null : { box: { x0, y0, x1, y1 }, count }
  }

  const lumPx = (p: number) => (0.2126 * px[p * 4] + 0.7152 * px[p * 4 + 1] + 0.0722 * px[p * 4 + 2]) / 255
  const smooth = (e0: number, e1: number, v: number) => { const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0))); return t * t * (3 - 2 * t) }

  const full: Box = { x0: 0, y0: 0, x1: w - 1, y1: h - 1 }
  const outer = dominant(ring(full))
  const bg = outer.clear > 0.5 ? null : outer.c
  const cover = new Float32Array(w * h)
  let fg: Uint8Array

  const bgLum = bg ? (0.2126 * bg.r + 0.7152 * bg.g + 0.0722 * bg.b) / 255 : 1
  if (bg && bgLum < 0.3) {
    // Dark (often textured) background, e.g. gold lettering on green: the logo is what is clearly
    // brighter than the background. Shadows inside the lettering fade out smoothly instead of being cut.
    fg = new Uint8Array(w * h)
    for (let p = 0; p < w * h; p++) {
      const a = smooth(0.1, 0.3, lumPx(p) - bgLum) * (px[p * 4 + 3] / 255)
      cover[p] = a
      if (a > 0.5) fg[p] = 1
    }
    // Drop glows and light flares: lettering has crisp edges, a glow fades out softly. When much of the
    // outline is soft, keep only pixels close to a crisp edge (within about one stroke width).
    const sharpSeeds: number[] = []
    let edgeCount = 0
    for (let q = 0; q < w * h; q++) {
      if (!fg[q]) continue
      const x = q % w, y = (q - x) / w
      let isEdge = false, isSharp = false
      const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      for (const [dx, dy] of dirs) {
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h || fg[yy * w + xx]) continue
        isEdge = true
        const x2 = Math.min(w - 1, Math.max(0, x + dx * 3)), y2 = Math.min(h - 1, Math.max(0, y + dy * 3))
        if (lumPx(q) - lumPx(y2 * w + x2) > 0.22) isSharp = true
      }
      if (isEdge) { edgeCount++; if (isSharp) sharpSeeds.push(q) }
    }
    if (edgeCount > 0 && sharpSeeds.length / edgeCount < 0.6) {
      const reach = Math.max(4, Math.round(w * 0.025))
      const depth = new Int16Array(w * h).fill(-1)
      let frontier = sharpSeeds
      for (const q of frontier) depth[q] = 0
      for (let d = 1; d <= reach && frontier.length; d++) {
        const nextFrontier: number[] = []
        for (const q of frontier) {
          const x = q % w, y = (q - x) / w
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx, yy = y + dy
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
            const n = yy * w + xx
            if (fg[n] && depth[n] < 0) { depth[n] = d; nextFrontier.push(n) }
          }
        }
        frontier = nextFrontier
      }
      for (let q = 0; q < w * h; q++) if (fg[q] && depth[q] < 0) fg[q] = 0
    }
    // Keep soft edge pixels only next to what survived.
    const near = new Uint8Array(w * h)
    for (let q = 0; q < w * h; q++) if (fg[q]) {
      const x = q % w, y = (q - x) / w
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = x + dx, yy = y + dy
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) near[yy * w + xx] = 1
      }
    }
    for (let q = 0; q < w * h; q++) if (!near[q]) cover[q] = 0
  } else {
    fg = segment(full, bg)
    for (let p = 0; p < w * h; p++) if (fg[p]) cover[p] = bg ? Math.max(0.35, smooth(36, 90, dist(p, bg))) : px[p * 4 + 3] / 255
  }
  despeckle(fg, full)
  // Drop small fragments cut off at the image edge (bits of a neighbouring graphic or a border).
  {
    const label = new Int32Array(w * h).fill(-1)
    let total = 0
    for (let p = 0; p < w * h; p++) if (fg[p]) total++
    for (let start = 0; start < w * h; start++) {
      if (!fg[start] || label[start] >= 0) continue
      const members: number[] = [start]
      let touches = false
      label[start] = start
      for (let k = 0; k < members.length; k++) {
        const q = members[k], x = q % w, y = (q - x) / w
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) touches = true
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          const n = yy * w + xx
          if (fg[n] && label[n] < 0) { label[n] = start; members.push(n) }
        }
      }
      if (touches && members.length < total * 0.12) for (const q of members) fg[q] = 0
    }
  }
  for (let p = 0; p < w * h; p++) if (!fg[p] && cover[p] > 0.5) cover[p] = 0
  const near = new Uint8Array(w * h)
  for (let q = 0; q < w * h; q++) if (fg[q]) {
    const x = q % w, y = (q - x) / w
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx, yy = y + dy
      if (xx >= 0 && yy >= 0 && xx < w && yy < h) near[yy * w + xx] = 1
    }
  }
  for (let q = 0; q < w * h; q++) if (!near[q]) cover[q] = 0
  const found = bounds(fg, full)
  if (!found) return null

  // Flat fill suits lettering (thin strokes); a solid emblem keeps its tone steps so its detail shows.
  const boxArea = (found.box.x1 - found.box.x0 + 1) * (found.box.y1 - found.box.y0 + 1)
  const flat = !!bg && bgLum < 0.3 && found.count / boxArea < 0.45
  if (flat) {
    // Lettering pulled off a shaded background comes out ragged: close small holes (dilate, then
    // erode) and smooth the outline so the strokes read cleanly.
    const solid = new Float32Array(w * h)
    for (let q = 0; q < w * h; q++) solid[q] = cover[q] > 0.4 ? 1 : 0
    const morph = (src: Float32Array, grow: boolean, r: number) => {
      const out = new Float32Array(w * h)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = grow ? 0 : 1
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue
          const xx = x + dx, yy = y + dy
          const s2 = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : src[yy * w + xx]
          v = grow ? Math.max(v, s2) : Math.min(v, s2)
        }
        out[y * w + x] = v
      }
      return out
    }
    const closed = morph(morph(solid, true, 2), false, 2)
    for (let pass = 0; pass < 2; pass++) {
      const from = closed.slice()
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let sum = 0, n = 0
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          sum += from[yy * w + xx]; n++
        }
        closed[y * w + x] = sum / n
      }
    }
    for (let q = 0; q < w * h; q++) cover[q] = smooth(0.3, 0.7, closed[q])
  }
  return { alpha: cover, box: found.box, flat }
}

function buildMask(src: string): Promise<Mark | null> {
  return new Promise(resolve => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.referrerPolicy = "no-referrer"
    img.onerror = () => resolve(null)
    img.onload = () => {
      try {
        const scale = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight))
        const w = Math.max(1, Math.round(img.naturalWidth * scale))
        const h = Math.max(1, Math.round(img.naturalHeight * scale))
        const canvas = document.createElement("canvas")
        canvas.width = w; canvas.height = h
        const ctx = canvas.getContext("2d", { willReadFrequently: true })
        if (!ctx) return resolve(null)
        ctx.drawImage(img, 0, 0, w, h)
        const data = ctx.getImageData(0, 0, w, h)
        const result = extractMask(data.data, w, h)
        if (!result) return resolve(null)
        const { alpha, box, flat } = result
        const pad = 2
        const x0 = Math.max(0, box.x0 - pad), y0 = Math.max(0, box.y0 - pad)
        const x1 = Math.min(w - 1, box.x1 + pad), y1 = Math.min(h - 1, box.y1 + pad)
        const out = document.createElement("canvas")
        out.width = x1 - x0 + 1; out.height = y1 - y0 + 1
        const octx = out.getContext("2d")!
        const outData = octx.createImageData(out.width, out.height)
        // Greyscale tones keep the logo's inner detail. Tones are stretched so every logo has the same
        // contrast, and flipped when the logo was drawn light-on-dark, so the "ink" is always dark here.
        const src = data.data
        // Luminance is smoothed first so JPEG noise and textured fills don't turn into speckles.
        const raw = new Float32Array(w * h)
        for (let p = 0; p < w * h; p++) raw[p] = (0.2126 * src[p * 4] + 0.7152 * src[p * 4 + 1] + 0.0722 * src[p * 4 + 2]) / 255
        const blurred = new Float32Array(w * h)
        for (let pass = 0; pass < 2; pass++) {
          const from = pass === 0 ? raw : blurred.slice()
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            let sum = 0, n = 0
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx, yy = y + dy
              if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
              sum += from[yy * w + xx]; n++
            }
            blurred[y * w + x] = sum / n
          }
        }
        const lum = (p: number) => blurred[p]
        const values: number[] = []
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const p = y * w + x; if (alpha[p] > 0.5) values.push(lum(p)) }
        values.sort((m, n) => m - n)
        const lo = values[Math.floor(values.length * 0.05)] ?? 0
        const hi = values[Math.floor(values.length * 0.95)] ?? 1
        const mean = values.reduce((t, v) => t + v, 0) / Math.max(1, values.length)
        const flip = mean > 0.55
        const span = Math.max(0.15, hi - lo)
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const p = y * w + x
          const o = ((y - y0) * out.width + (x - x0)) * 4
          if (alpha[p] <= 0.02) { outData.data[o + 3] = 0; continue }
          let t = Math.min(1, Math.max(0, (lum(p) - lo) / span))
          if (flip) t = 1 - t
          // Lettering lifted off a dark background is drawn as one flat tone; other logos keep
          // a few clean tone steps so inner detail survives without looking grainy.
          t = flat ? 0 : Math.round(t * 3) / 3
          const g = Math.round(24 + 150 * t)
          outData.data[o] = outData.data[o + 1] = outData.data[o + 2] = g
          outData.data[o + 3] = Math.round(255 * alpha[p])
        }
        octx.putImageData(outData, 0, 0)
        let ink = 0
        for (let o = 3; o < outData.data.length; o += 4) ink += outData.data[o] / 255
        resolve({ url: out.toDataURL("image/png"), aspect: out.width / out.height, density: ink / (out.width * out.height) })
      } catch {
        resolve(null)
      }
    }
    img.src = src
  })
}

export default function MonoLogo({ src, name }: { src: string; name: string }) {
  const [mask, setMask] = useState<Mark | null | undefined>(undefined)
  const [broken, setBroken] = useState(false)

  useEffect(() => {
    let alive = true
    if (!cache.has(src)) cache.set(src, buildMask(src))
    cache.get(src)!.then(m => { if (alive) setMask(m) })
    return () => { alive = false }
  }, [src])

  if (mask) {
    // Optical sizing: every logo gets about the same visual weight, whatever its shape.
    // Equal area, nudged up for thin/airy marks and down for dense ones, within the cell.
    const area = 3000 * Math.min(1.12, Math.max(0.8, Math.pow(0.4 / Math.max(0.05, mask.density), 0.3)))
    let width = Math.sqrt(area * mask.aspect), height = Math.sqrt(area / mask.aspect)
    const fit = Math.min(1, 150 / width, 58 / height)
    width *= fit; height *= fit
    return <img className="mono-logo-img" src={mask.url} alt={name} title={name} decoding="async"
      style={{ width: Math.round(width), height: Math.round(height) }} />
  }
  if (mask === null && !broken) {
    return <img className="mono-logo-fallback" src={src} alt={name} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
  }
  // No usable image: a neutral icon keeps the grid even; the name is already shown under it.
  if (broken) return <span className="mono-logo-monogram" aria-hidden="true"><Building2 size={24} strokeWidth={1.6} /></span>
  return <div className="mono-logo is-loading" aria-hidden="true" />
}
