import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Loader2, MapPin, Maximize2, Minus, Plus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cardThumbnail, handleImageFallback } from '@/utils/imageFallback'

export interface ViewerInfo {
  id: string
  title?: string
  place?: string
  size?: string
  code?: string
}

interface ImageViewerModalProps {
  imageUrl: string | null
  onClose: () => void
  info?: ViewerInfo
  isSelected?: boolean
  onToggleSelection?: (id: string) => void
}

const MIN = 1
const MAX = 5

/** Full-screen photo viewer: fit to screen, zoom toward the pointer, drag to pan, pinch on touch. */
export default function ImageViewerModal({ imageUrl, onClose, info, isSelected, onToggleSelection }: ImageViewerModalProps) {
  const { i18n } = useTranslation()
  const ar = i18n.language?.startsWith('ar')
  const [view, setView] = useState({ s: 1, x: 0, y: 0 })
  const [loaded, setLoaded] = useState(false)
  const [animate, setAnimate] = useState(true)
  const stage = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ dist: number; moved: boolean; startX: number; startY: number; lastTap: number; onImage: boolean }>({ dist: 0, moved: false, startX: 0, startY: 0, lastTap: 0, onImage: false })

  // Keep the picture inside the stage: no empty gaps while zoomed.
  const clamp = useCallback((s: number, x: number, y: number) => {
    const st = stage.current, im = img.current
    if (!st || !im || s <= 1) return { s: Math.max(MIN, s), x: 0, y: 0 }
    const w = im.offsetWidth * s, h = im.offsetHeight * s
    const mx = Math.max(0, (w - st.clientWidth) / 2), my = Math.max(0, (h - st.clientHeight) / 2)
    return { s, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) }
  }, [])

  // Zoom so the point under (cx, cy) stays put.
  const zoomAt = useCallback((next: number, cx?: number, cy?: number) => {
    setView(v => {
      const s = Math.max(MIN, Math.min(MAX, next))
      const r = stage.current?.getBoundingClientRect()
      if (!r) return v
      const px = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2)
      const py = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2)
      const k = s / v.s
      return clamp(s, px - (px - v.x) * k, py - (py - v.y) * k)
    })
  }, [clamp])

  const reset = useCallback(() => setView({ s: 1, x: 0, y: 0 }), [])

  // Show the (already cached) card thumbnail at once, swap in the full photo when it arrives.
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    reset(); setLoaded(false)
    if (!imageUrl) return
    setSrc(cardThumbnail(imageUrl))
    let live = true
    const full = new Image()
    full.referrerPolicy = 'no-referrer'
    full.onload = () => { if (live) { setSrc(imageUrl); setLoaded(true) } }
    full.onerror = () => { if (live) setLoaded(true) }
    full.src = imageUrl
    return () => { live = false }
  }, [imageUrl, reset])

  useEffect(() => {
    if (!imageUrl) return
    const prevFocus = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeBtn.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === '+' || e.key === '=') zoomAt(view.s * 1.5)
      else if (e.key === '-' || e.key === '_') zoomAt(view.s / 1.5)
      else if (e.key === '0') reset()
      else if (e.key === 'Tab') {
        const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') || [])
        if (!items.length) return
        const first = items[0], last = items[items.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      if (prevFocus?.isConnected) prevFocus.focus()
    }
  }, [imageUrl, onClose, zoomAt, reset, view.s])

  // Wheel needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setAnimate(false)
      setView(v => {
        const s = Math.max(MIN, Math.min(MAX, v.s * Math.exp(-e.deltaY * 0.0022)))
        const r = el.getBoundingClientRect()
        const px = e.clientX - (r.left + r.width / 2), py = e.clientY - (r.top + r.height / 2)
        const k = s / v.s
        return clamp(s, px - (px - v.x) * k, py - (py - v.y) * k)
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [imageUrl, clamp])

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    const g = gesture.current
    g.onImage = (e.target as HTMLElement) === img.current
    stage.current?.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    g.moved = false; g.startX = e.clientX; g.startY = e.clientY
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      g.dist = Math.hypot(a.x - b.x, a.y - b.y)
    }
    setAnimate(false)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const cur = { x: e.clientX, y: e.clientY }
    pointers.current.set(e.pointerId, cur)
    const g = gesture.current
    if (Math.hypot(cur.x - g.startX, cur.y - g.startY) > 5) g.moved = true
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      if (g.dist) zoomAt(view.s * (dist / g.dist), (a.x + b.x) / 2, (a.y + b.y) / 2)
      g.dist = dist
    } else if (view.s > 1) {
      setView(v => clamp(v.s, v.x + cur.x - prev.x, v.y + cur.y - prev.y))
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const had = pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) gesture.current.dist = 0
    if (!had || pointers.current.size) return
    setAnimate(true)
    const g = gesture.current
    if (g.moved) return
    const onImage = g.onImage || (e.target as HTMLElement) === img.current
    const now = Date.now()
    const double = now - g.lastTap < 300
    g.lastTap = now
    if (onImage || double) {
      if (view.s > 1.05) reset()
      else zoomAt(2.5, e.clientX, e.clientY)
    } else if (view.s <= 1.05) {
      onClose()
    }
  }

  if (!imageUrl) return null
  const pct = Math.round(view.s * 100)
  const zoomed = view.s > 1.05

  return createPortal(
    <div ref={dialog} className="ivx" role="dialog" aria-modal="true" aria-label={ar ? 'معاينة صورة اللوحة' : 'Billboard photo'} dir={ar ? 'rtl' : 'ltr'}>
      <img className="ivx-ambient" src={src || imageUrl} alt="" aria-hidden="true" referrerPolicy="no-referrer" />

      <header className="ivx-top">
        <div className="ivx-info">
          {info?.title && <strong>{info.title}</strong>}
          {(info?.place || info?.size || info?.code) && (
            <span>
              {info.place && <><MapPin size={13} aria-hidden="true" />{info.place}</>}
              {info.size && <bdi className="ivx-size">{info.size}</bdi>}
              {info.code && <bdi className="ivx-code">{info.code}</bdi>}
            </span>
          )}
        </div>
        <button ref={closeBtn} type="button" className="ivx-icon" onClick={onClose} aria-label={ar ? 'إغلاق' : 'Close'} title={ar ? 'إغلاق (Esc)' : 'Close (Esc)'}>
          <X size={20} />
        </button>
      </header>

      <div
        ref={stage}
        className={'ivx-stage' + (zoomed ? ' is-zoomed' : '')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {!loaded && <Loader2 className="ivx-spin" size={30} aria-hidden="true" />}
        <img
          ref={img}
          src={src || imageUrl}
          alt={info?.title || (ar ? 'صورة اللوحة' : 'Billboard photo')}
          draggable={false}
          referrerPolicy="no-referrer"
          onError={e => { handleImageFallback(e); setLoaded(true) }}
          className={'ivx-img' + (loaded ? ' is-loaded' : '')}
          style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.s})`, transition: animate ? undefined : 'none' }}
        />
      </div>

      <footer className="ivx-bottom">
        <div className="ivx-zoom" role="group" aria-label={ar ? 'التكبير' : 'Zoom'}>
          <button type="button" className="ivx-icon" onClick={() => zoomAt(view.s / 1.5)} disabled={!zoomed} aria-label={ar ? 'تصغير' : 'Zoom out'}><Minus size={18} /></button>
          <button type="button" className="ivx-pct" onClick={reset} disabled={!zoomed} title={ar ? 'ملاءمة الشاشة (0)' : 'Fit to screen (0)'}>
            {zoomed ? <bdi>{pct}%</bdi> : <><Maximize2 size={14} aria-hidden="true" />{ar ? 'ملاءمة' : 'Fit'}</>}
          </button>
          <button type="button" className="ivx-icon" onClick={() => zoomAt(view.s * 1.5)} disabled={view.s >= MAX} aria-label={ar ? 'تكبير' : 'Zoom in'}><Plus size={18} /></button>
        </div>
        {info && onToggleSelection && (
          <button type="button" className={'ivx-add' + (isSelected ? ' is-on' : '')} aria-pressed={!!isSelected} onClick={() => onToggleSelection(info.id)}>
            {isSelected ? <Check size={17} /> : <Plus size={17} />}
            {isSelected ? (ar ? 'ضمن حملتك' : 'In your campaign') : (ar ? 'أضف للحملة' : 'Add to campaign')}
          </button>
        )}
      </footer>
      <p className="ivx-hint" aria-hidden="true">{zoomed ? (ar ? 'اسحب للتنقل · انقر للعودة' : 'Drag to pan · tap to fit') : (ar ? 'انقر على الصورة للتكبير' : 'Tap the photo to zoom')}</p>
    </div>,
    document.body,
  )
}
