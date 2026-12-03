/**
 * Print dialog: pick a layout, toggle what goes into the PDF, set prices, and see the page live.
 */

import { useState, useMemo, useEffect, useRef, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { createPortal } from "react-dom"
import { Calculator, Camera, ChevronLeft, ChevronRight, FileDown, LayoutGrid, Loader2, Stamp, Table2, Tag, X } from "lucide-react"
import { RENTAL_PERIODS, getPrice, formatPrice, calculateDiscountedPrice, calculateDiscountPercentage } from "@/services/pricingService"
import { Billboard } from "@/types"
import { printBillboardCards, buildBillboardCardsHTML } from "@/services/billboardCardPrint"
import { buildTablePreview } from "@/services/billboardTablePreview"

export interface PricingOptions {
  includePricing: boolean
  period: string
  discounts: {
    [level: string]: {
      type: 'percentage' | 'fixed'
      value: number
    }
  }
}

interface PrintDialogProps {
  isOpen: boolean
  onClose: () => void
  onPrint: (includeLogo: boolean, includeImages: boolean, pricingOptions?: PricingOptions) => void
  billboards?: Billboard[]
  allowCardLayout?: boolean
}

type Discounts = PricingOptions['discounts']

function Toggle({ icon, title, hint, checked, onChange, disabled }: { icon: ReactNode; title: string; hint: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={'pdx-toggle' + (checked ? ' is-on' : '')}>
      <span className="pdx-toggle-icon" aria-hidden="true">{icon}</span>
      <span className="pdx-toggle-text"><strong>{title}</strong><small>{hint}</small></span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
      <span className="pdx-switch" aria-hidden="true" />
    </label>
  )
}

export default function PrintDialog({ isOpen, onClose, onPrint, billboards = [], allowCardLayout = false }: PrintDialogProps) {
  const { t, i18n } = useTranslation()
  const ar = i18n.language.startsWith('ar')
  const [layout, setLayout] = useState<'table' | 'cards'>('table')
  const [preparing, setPreparing] = useState(false)
  const [previewHTML, setPreviewHTML] = useState('')
  const [previewIndex, setPreviewIndex] = useState(0)
  const [previewError, setPreviewError] = useState(false)
  const [printError, setPrintError] = useState('')
  const [includeLogo, setIncludeLogo] = useState(true)
  const [includeImages, setIncludeImages] = useState(true)
  const [includePricing, setIncludePricing] = useState(false)
  const [selectedPeriod, setSelectedPeriod] = useState('monthly')
  const [discounts, setDiscounts] = useState<Discounts>({})
  const closeRef = useRef<HTMLButtonElement>(null)

  const cards = allowCardLayout && layout === 'cards'
  const previewSize = cards ? 1 : 10
  const previewCount = Math.max(1, Math.ceil(billboards.length / previewSize))
  const currentPreview = Math.min(previewIndex, previewCount - 1)

  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    setPreviewHTML('')
    setPreviewError(false)
    const pricing = { includePricing, period: selectedPeriod, discounts }
    const request = cards && billboards.length
      ? buildBillboardCardsHTML([billboards[currentPreview]], { includeLogo, includeImages, ar, thumbnail: true, pricing })
      : buildTablePreview(billboards.slice(currentPreview * previewSize, (currentPreview + 1) * previewSize), includeLogo, includeImages, pricing, currentPreview * previewSize)
    request.then(html => { if (!cancelled) setPreviewHTML(html) })
      .catch(() => { if (!cancelled) setPreviewError(true) })
    return () => { cancelled = true }
  }, [isOpen, cards, billboards, currentPreview, previewSize, includeLogo, includeImages, includePricing, selectedPeriod, discounts, ar])

  useEffect(() => {
    if (!isOpen) return
    const prevFocus = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !preparing) onClose() }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      if (prevFocus?.isConnected) prevFocus.focus()
    }
  }, [isOpen, onClose, preparing])

  const uniqueLevels = useMemo(() => {
    const levels = new Set<string>()
    billboards.forEach(b => levels.add(b.level?.toUpperCase() || 'A'))
    return Array.from(levels).sort()
  }, [billboards])

  const pricingSummary = useMemo(() => {
    if (!includePricing || billboards.length === 0) return null
    const levelSummary: { [level: string]: { count: number, total: number, discounted: number } } = {}
    let grandTotal = 0
    let grandDiscounted = 0
    billboards.forEach(b => {
      const level = b.level?.toUpperCase() || 'A'
      const price = getPrice(level, b.size, selectedPeriod, 'company')
      levelSummary[level] ??= { count: 0, total: 0, discounted: 0 }
      levelSummary[level].count++
      levelSummary[level].total += price
      const d = discounts[level] || { type: 'percentage', value: 0 }
      const discounted = calculateDiscountedPrice(price, d.type, d.value)
      levelSummary[level].discounted += discounted
      grandTotal += price
      grandDiscounted += discounted
    })
    return { levelSummary, grandTotal, grandDiscounted, totalDiscountPercentage: calculateDiscountPercentage(grandTotal, grandDiscounted) }
  }, [billboards, includePricing, selectedPeriod, discounts])

  const setDiscount = (level: string, patch: Partial<Discounts[string]>) => {
    setDiscounts(prev => ({ ...prev, [level]: { type: prev[level]?.type || 'percentage', value: prev[level]?.value || 0, ...patch } }))
  }

  const handlePrint = async () => {
    const pricingOptions: PricingOptions = { includePricing, period: selectedPeriod, discounts }
    setPrintError('')
    setPreparing(true)
    try {
      if (cards) await printBillboardCards(billboards, { includeLogo, includeImages, pricing: pricingOptions, ar })
      else await onPrint(includeLogo, includeImages, pricingOptions)
      onClose()
    } catch (error) {
      setPrintError(error instanceof Error ? error.message : (ar ? 'تعذر تجهيز الطباعة، حاول مجددًا.' : 'Unable to prepare printing. Please retry.'))
    } finally {
      setPreparing(false)
    }
  }

  if (!isOpen) return null

  const n = billboards.length
  const boardsLabel = ar ? (n === 1 ? 'لوحة واحدة' : n === 2 ? 'لوحتان' : n <= 10 ? `${n} لوحات` : `${n} لوحة`) : `${n} billboard${n === 1 ? '' : 's'}`
  const pagesNote = cards ? (ar ? `${n} صفحة · صفحة لكل لوحة` : `${n} pages · one per board`) : (ar ? 'جدول · يُقسّم على الصفحات تلقائيًا' : 'Table · paginated automatically')
  const Prev = ar ? ChevronRight : ChevronLeft
  const Next = ar ? ChevronLeft : ChevronRight

  const dialogContent = (
    <div className="pdx-backdrop" onClick={() => !preparing && onClose()}>
      <div className="pdx" role="dialog" aria-modal="true" aria-labelledby="pdx-title" dir={ar ? 'rtl' : 'ltr'} onClick={e => e.stopPropagation()}>
        <header className="pdx-head">
          <div>
            <h3 id="pdx-title">{ar ? 'تصدير التقرير' : 'Export report'}</h3>
            <p>{boardsLabel} {ar ? 'مختارة' : 'selected'} · PDF</p>
          </div>
          <button ref={closeRef} type="button" className="pdx-close" onClick={onClose} disabled={preparing} aria-label={t('dialog.cancel')}><X size={20} /></button>
        </header>

        <div className="pdx-body">
          <section className="pdx-preview" aria-label={ar ? 'معاينة الصفحة' : 'Page preview'}>
            <div className="pdx-paper">
              {previewHTML
                ? <iframe title={ar ? 'معاينة الصفحة' : 'Page preview'} srcDoc={previewHTML} sandbox="" />
                : <div role="status" className="pdx-paper-status">{previewError ? (ar ? 'تعذرت المعاينة، ويمكنك متابعة التصدير.' : 'Preview unavailable. You can still export.') : <Loader2 className="pdx-spin" size={26} aria-label={ar ? 'جارٍ التجهيز' : 'Loading'} />}</div>}
            </div>
            <div className="pdx-pager">
              <button type="button" onClick={() => setPreviewIndex(currentPreview - 1)} disabled={currentPreview === 0} aria-label={ar ? 'الصفحة السابقة' : 'Previous page'}><Prev size={18} /></button>
              <span aria-live="polite"><b>{n ? currentPreview + 1 : 0}</b> / {previewCount}</span>
              <button type="button" onClick={() => setPreviewIndex(currentPreview + 1)} disabled={currentPreview >= previewCount - 1} aria-label={ar ? 'الصفحة التالية' : 'Next page'}><Next size={18} /></button>
            </div>
          </section>

          <div className="pdx-settings">
            {allowCardLayout && (
              <fieldset className="pdx-group" disabled={preparing}>
                <legend>{ar ? 'التنسيق' : 'Layout'}</legend>
                <div className="pdx-layouts">
                  {([
                    { v: 'table' as const, icon: <Table2 size={22} />, title: ar ? 'جدول مقارنة' : 'Comparison table', hint: ar ? 'كل اللوحات في قائمة مختصرة' : 'All boards in one compact list' },
                    { v: 'cards' as const, icon: <LayoutGrid size={22} />, title: ar ? 'بطاقات عرض' : 'Presentation cards', hint: ar ? 'صفحة لكل لوحة بصورة كبيرة ورمز الموقع' : 'A page per board with a large photo and QR' },
                  ]).map(o => (
                    <label key={o.v} className={'pdx-layout' + (layout === o.v ? ' is-on' : '')}>
                      <input type="radio" name="pdx-layout" value={o.v} checked={layout === o.v} onChange={() => { setLayout(o.v); setPreviewIndex(0) }} />
                      <span className="pdx-layout-icon" aria-hidden="true">{o.icon}</span>
                      <strong>{o.title}</strong>
                      <small>{o.hint}</small>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <fieldset className="pdx-group" disabled={preparing}>
              <legend>{ar ? 'المحتوى' : 'Content'}</legend>
              <div className="pdx-toggles">
                <Toggle icon={<Stamp size={18} />} title={ar ? 'شعار الشركة' : 'Company logo'} hint={ar ? 'رأس الصفحة بالشعار والهوية' : 'Branded page header'} checked={includeLogo} onChange={setIncludeLogo} />
                <Toggle icon={<Camera size={18} />} title={ar ? 'صور اللوحات' : 'Billboard photos'} hint={ar ? 'إيقافها يجعل الملف أخف وأسرع' : 'Turn off for a lighter file'} checked={includeImages} onChange={setIncludeImages} />
                <Toggle icon={<Tag size={18} />} title={ar ? 'الأسعار' : 'Prices'} hint={ar ? 'سعر كل لوحة مع الخصومات' : 'Price per board with discounts'} checked={includePricing} onChange={setIncludePricing} />
              </div>
            </fieldset>

            {includePricing && (
              <fieldset className="pdx-group pdx-pricing" disabled={preparing}>
                <legend>{t('dialog.rental_period')}</legend>
                <div className="pdx-periods" role="radiogroup">
                  {RENTAL_PERIODS.map(p => (
                    <button key={p.value} type="button" role="radio" aria-checked={selectedPeriod === p.value} className={selectedPeriod === p.value ? 'is-on' : ''} onClick={() => setSelectedPeriod(p.value)}>{p.label}</button>
                  ))}
                </div>

                <p className="pdx-sub">{t('dialog.discounts_by_level')}</p>
                <div className="pdx-discounts">
                  {uniqueLevels.map(level => {
                    const d = discounts[level] || { type: 'percentage', value: 0 }
                    return (
                      <div key={level} className="pdx-discount">
                        <span className="pdx-level">{t('dialog.level', { level })}</span>
                        <input type="number" min="0" inputMode="decimal" value={d.value || ''} placeholder="0" aria-label={(ar ? 'قيمة خصم الفئة ' : 'Discount for level ') + level} onChange={e => setDiscount(level, { value: Number(e.target.value) || 0 })} />
                        <div className="pdx-unit" role="radiogroup" aria-label={ar ? 'نوع الخصم' : 'Discount type'}>
                          <button type="button" role="radio" aria-checked={d.type === 'percentage'} className={d.type === 'percentage' ? 'is-on' : ''} onClick={() => setDiscount(level, { type: 'percentage' })}>%</button>
                          <button type="button" role="radio" aria-checked={d.type === 'fixed'} className={d.type === 'fixed' ? 'is-on' : ''} onClick={() => setDiscount(level, { type: 'fixed' })}>{t('dialog.currency_lyd')}</button>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {pricingSummary && (
                  <div className="pdx-summary">
                    <p className="pdx-summary-title"><Calculator size={16} aria-hidden="true" />{t('dialog.summary_title', { count: n })}</p>
                    {Object.entries(pricingSummary.levelSummary).map(([level, data]) => (
                      <div key={level} className="pdx-row">
                        <span>{t('dialog.summary_level', { level, count: data.count })}</span>
                        <span>{data.total !== data.discounted && <s>{formatPrice(data.total)}</s>}<b>{formatPrice(data.discounted)}</b></span>
                      </div>
                    ))}
                    <div className="pdx-row pdx-total">
                      <span>{t('dialog.summary_total')}{pricingSummary.totalDiscountPercentage > 0 && <em>−{pricingSummary.totalDiscountPercentage.toFixed(1)}%</em>}</span>
                      <span>{pricingSummary.grandTotal !== pricingSummary.grandDiscounted && <s>{formatPrice(pricingSummary.grandTotal)}</s>}<b>{formatPrice(pricingSummary.grandDiscounted)}</b></span>
                    </div>
                  </div>
                )}
              </fieldset>
            )}
          </div>
        </div>

        <footer className="pdx-foot">
          {printError ? <p role="alert" className="pdx-error">{printError}</p> : <p className="pdx-foot-note">{pagesNote}</p>}
          <button type="button" className="pdx-cancel" onClick={onClose} disabled={preparing}>{t('dialog.cancel')}</button>
          <button type="button" className="pdx-go" onClick={handlePrint} disabled={preparing || n === 0}>
            {preparing ? <Loader2 className="pdx-spin" size={18} /> : <FileDown size={18} />}
            {preparing ? (ar ? 'جارٍ التجهيز…' : 'Preparing…') : (ar ? 'تصدير PDF' : 'Export PDF')}
          </button>
        </footer>
      </div>
    </div>
  )

  // Render inside the fullscreen element when the map is in browser fullscreen.
  const portalTarget = typeof document !== 'undefined' ? ((document.fullscreenElement ?? document.body) as HTMLElement) : null
  if (!portalTarget) return null
  return createPortal(dialogContent, portalTarget)
}
