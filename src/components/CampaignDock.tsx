import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronUp, Download, FileSpreadsheet, MapPin, MessageCircle, Trash2, X } from 'lucide-react'
import { Billboard } from '@/types'
import { BILLBOARD_PLACEHOLDER, cardThumbnail, handleImageFallback } from '@/utils/imageFallback'

interface CampaignDockProps {
  items: Billboard[]
  ar: boolean
  onRemove: (id: string) => void
  onClear: () => void
  onWhatsApp: () => void
  onPdf: () => void
  onExcel: () => void
  onViewImage: (url: string) => void
}

const titleOf = (b: Billboard) => b.landmark || b.location || b.city || b.name || b.id
const placeOf = (b: Billboard) => [b.area, b.city].filter(Boolean).join(' · ')

/** Bottom bar that holds the shortlist: see what is in it, remove items, then send it. */
export default function CampaignDock({ items, ar, onRemove, onClear, onWhatsApp, onPdf, onExcel, onViewImage }: CampaignDockProps) {
  const [open, setOpen] = useState(false)
  const [bump, setBump] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const prevCount = useRef(items.length)
  const panel = useRef<HTMLDivElement>(null)

  // A short pulse each time a board is added, so the user sees where it went.
  useEffect(() => {
    if (items.length > prevCount.current) {
      setBump(true)
      const t = setTimeout(() => setBump(false), 450)
      prevCount.current = items.length
      return () => clearTimeout(t)
    }
    prevCount.current = items.length
  }, [items.length])

  useEffect(() => { if (!items.length) { setOpen(false); setConfirmClear(false) } }, [items.length])
  useEffect(() => { if (!confirmClear) return; const t = setTimeout(() => setConfirmClear(false), 3500); return () => clearTimeout(t) }, [confirmClear])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!items.length) return null
  const n = items.length
  const countLabel = ar ? (n === 1 ? 'لوحة واحدة' : n === 2 ? 'لوحتان' : n <= 10 ? `${n} لوحات` : `${n} لوحة`) : `${n} billboard${n === 1 ? '' : 's'}`
  const faces = items.slice(-3).reverse()

  return createPortal(
    <aside className={'cdock' + (open ? ' is-open' : '')} dir={ar ? 'rtl' : 'ltr'} aria-label={ar ? 'حملتك' : 'Your campaign'}>
      {open && (
        <div ref={panel} id="cdock-list" className="cdock-panel">
          <div className="cdock-panel-head">
            <strong>{ar ? 'لوحات حملتك' : 'Your campaign'}</strong>
            <button type="button" className={'cdock-clear' + (confirmClear ? ' is-armed' : '')} onClick={() => confirmClear ? onClear() : setConfirmClear(true)}>
              <Trash2 size={14} />{confirmClear ? (ar ? 'تأكيد مسح الكل' : 'Confirm clear all') : (ar ? 'مسح الكل' : 'Clear all')}
            </button>
          </div>
          <ul className="cdock-list">
            {items.map(b => (
              <li key={b.id}>
                <button type="button" className="cdock-thumb" onClick={() => onViewImage(b.imageUrl || BILLBOARD_PLACEHOLDER)} aria-label={(ar ? 'عرض صورة ' : 'View photo of ') + titleOf(b)}>
                  <img src={cardThumbnail(b.imageUrl || BILLBOARD_PLACEHOLDER, 160)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={handleImageFallback} />
                </button>
                <div className="cdock-item">
                  <strong>{titleOf(b)}</strong>
                  <span>
                    {placeOf(b) && <><MapPin size={12} aria-hidden="true" />{placeOf(b)}</>}
                    {b.size && <bdi className="cdock-size">{b.size}</bdi>}
                  </span>
                </div>
                <button type="button" className="cdock-remove" onClick={() => onRemove(b.id)} aria-label={(ar ? 'إزالة ' : 'Remove ') + titleOf(b)} title={ar ? 'إزالة من الحملة' : 'Remove'}>
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="cdock-bar">
        <button type="button" className="cdock-summary" onClick={() => setOpen(o => !o)} aria-expanded={open} aria-controls="cdock-list">
          <span className={'cdock-faces' + (bump ? ' is-bump' : '')} aria-hidden="true">
            {faces.map(b => <img key={b.id} src={cardThumbnail(b.imageUrl || BILLBOARD_PLACEHOLDER, 120)} alt="" referrerPolicy="no-referrer" onError={handleImageFallback} />)}
            <b>{n}</b>
          </span>
          <span className="cdock-text">
            <strong>{countLabel} {ar ? 'في حملتك' : 'in your campaign'}</strong>
            <small>{open ? (ar ? 'إخفاء القائمة' : 'Hide list') : (ar ? 'عرض القائمة وتعديلها' : 'Review and edit')}</small>
          </span>
          <ChevronUp className="cdock-chevron" size={18} aria-hidden="true" />
        </button>
        <div className="cdock-actions">
          <button type="button" className="cdock-icon" onClick={onPdf} title={ar ? 'تنزيل PDF' : 'Download PDF'} aria-label={ar ? 'تنزيل PDF' : 'Download PDF'}><Download size={18} /></button>
          <button type="button" className="cdock-icon" onClick={onExcel} title={ar ? 'تنزيل Excel' : 'Download Excel'} aria-label={ar ? 'تنزيل Excel' : 'Download Excel'}><FileSpreadsheet size={18} /></button>
          <button type="button" className="cdock-send" onClick={onWhatsApp}><MessageCircle size={18} />{ar ? 'اطلب الحجز' : 'Request booking'}</button>
        </div>
      </div>
    </aside>,
    document.body,
  )
}
