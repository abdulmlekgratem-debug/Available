/**
 * Print dialog: pick a layout, toggle what goes into the PDF, set prices, and see the page live.
 */

import { useState, useMemo, useEffect, useRef, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { createPortal } from "react-dom"
import { Calculator, Camera, ChevronLeft, ChevronRight, FileDown, LayoutGrid, Loader2, Percent, Plus, Stamp, Table2, Tag, X } from "lucide-react"
import { RENTAL_PERIODS, getPrice, formatPrice, applyTotalDiscount, hasTotalDiscount, describeTotalDiscount, hasLevelDiscounts, levelDiscountedPrice, type TotalDiscount, type LevelDiscounts } from "@/services/pricingService"
import { Billboard } from "@/types"
import { printBillboardCards, buildBillboardCardsHTML } from "@/services/billboardCardPrint"
import { buildTablePreview, paginateTable } from "@/services/billboardTablePreview"

export interface PricingOptions {
  includePricing: boolean
  period: string
  discounts: {
    [level: string]: {
      type: 'percentage' | 'fixed'
      value: number
    }
  }
  /** Discount on the whole quote (not per level). */
  totalDiscount?: TotalDiscount
}

interface PrintDialogProps {
  isOpen: boolean
  onClose: () => void
  onPrint: (includeLogo: boolean, includeImages: boolean, pricingOptions?: PricingOptions) => void
  billboards?: Billboard[]
  allowCardLayout?: boolean
}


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
  const [showDiscount, setShowDiscount] = useState(false)
  const [discount, setDiscount] = useState<TotalDiscount>({ type: 'percentage', value: 0 })
  const [discountMode, setDiscountMode] = useState<'total' | 'level'>('total')
  const [levelInputs, setLevelInputs] = useState<LevelDiscounts>({})
  const totalDiscount = showDiscount && discountMode === 'total' && hasTotalDiscount(discount) ? discount : undefined
  const levelDiscounts = useMemo<LevelDiscounts>(() => showDiscount && discountMode === 'level' && hasLevelDiscounts(levelInputs) ? levelInputs : {}, [showDiscount, discountMode, levelInputs])
  const pricingOptions = useMemo<PricingOptions>(() => ({ includePricing, period: selectedPeriod, discounts: levelDiscounts, totalDiscount }), [includePricing, selectedPeriod, levelDiscounts, totalDiscount?.type, totalDiscount?.value])
  const setLevel = (level: string, patch: Partial<LevelDiscounts[string]>) => setLevelInputs(prev => ({ ...prev, [level]: { type: prev[level]?.type || 'percentage', value: prev[level]?.value || 0, ...patch } }))
  const levels = useMemo(() => Array.from(new Set(billboards.map(b => b.level?.toUpperCase() || 'A'))).sort(), [billboards])
  const closeRef = useRef<HTMLButtonElement>(null)

  const cards = allowCardLayout && layout === 'cards'
  // Table pages are split by measured row height, so each page holds as many rows as fit.
  const [pageStarts, setPageStarts] = useState<number[] | null>(null)
  useEffect(() => {
    if (!isOpen || cards) return
    let cancelled = false
    setPageStarts(null)
    paginateTable(billboards, includeLogo, includeImages, pricingOptions)
      .then(starts => { if (!cancelled) setPageStarts(starts) })
      .catch(() => { if (!cancelled) setPageStarts(billboards.map((_, i) => i).filter(i => i % 10 === 0)) })
    return () => { cancelled = true }
  }, [isOpen, cards, billboards, includeLogo, includeImages, pricingOptions])
  const previewCount = cards ? Math.max(1, billboards.length) : Math.max(1, pageStarts?.length ?? 1)
  const currentPreview = Math.min(previewIndex, previewCount - 1)

  useEffect(() => {
    if (!isOpen) return
    let cancelled = false
    setPreviewHTML('')
    setPreviewError(false)
    const pricing = pricingOptions
    if (!cards && !pageStarts) return
    const from = pageStarts?.[currentPreview] ?? 0
    const to = pageStarts?.[currentPreview + 1] ?? billboards.length
    const request = cards && billboards.length
      ? buildBillboardCardsHTML([billboards[currentPreview]], { includeLogo, includeImages, ar, thumbnail: true, pricing })
      : buildTablePreview(billboards.slice(from, to), includeLogo, includeImages, pricing, from, { header: currentPreview === 0 })
    request.then(html => { if (!cancelled) setPreviewHTML(html) })
      .catch(() => { if (!cancelled) setPreviewError(true) })
    return () => { cancelled = true }
  }, [isOpen, cards, billboards, currentPreview, pageStarts, includeLogo, includeImages, pricingOptions, ar])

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

  const pricingSummary = useMemo(() => {
    if (!includePricing || billboards.length === 0) return null
    const levelSummary: { [level: string]: { count: number, total: number, net: number } } = {}
    let grandTotal = 0
    let afterLevels = 0
    billboards.forEach(b => {
      const level = b.level?.toUpperCase() || 'A'
      const price = getPrice(level, b.size, selectedPeriod, 'company')
      const net = levelDiscountedPrice(price, level, levelDiscounts)
      levelSummary[level] ??= { count: 0, total: 0, net: 0 }
      levelSummary[level].count++
      levelSummary[level].total += price
      levelSummary[level].net += net
      grandTotal += price
      afterLevels += net
    })
    return { levelSummary, grandTotal, net: applyTotalDiscount(afterLevels, totalDiscount) }
  }, [billboards, includePricing, selectedPeriod, totalDiscount, levelDiscounts])
  const discounted = !!pricingSummary && pricingSummary.net < pricingSummary.grandTotal

  const handlePrint = async () => {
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
  const pagesNote = cards ? (ar ? `${n} صفحة · صفحة لكل لوحة` : `${n} pages · one per board`) : (pageStarts ? (ar ? `جدول · ${pageStarts.length} ${pageStarts.length > 2 && pageStarts.length <= 10 ? 'صفحات' : 'صفحة'} تقريبًا` : `Table · about ${pageStarts.length} page${pageStarts.length === 1 ? '' : 's'}`) : (ar ? 'جارٍ حساب الصفحات…' : 'Counting pages…'))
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
                <Toggle icon={<Tag size={18} />} title={ar ? 'الأسعار' : 'Prices'} hint={ar ? 'سعر كل لوحة حسب مدة الإيجار' : 'Price per board for the rental period'} checked={includePricing} onChange={setIncludePricing} />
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

                {!showDiscount ? (
                  <button type="button" className="pdx-add-discount" onClick={() => setShowDiscount(true)}>
                    <Plus size={16} />{ar ? 'إضافة خصم' : 'Add a discount'}
                  </button>
                ) : (
                  <div className="pdx-discount-box">
                    <div className="pdx-discount-head">
                      <div className="pdx-unit pdx-mode" role="radiogroup" aria-label={ar ? 'طريقة الخصم' : 'Discount method'}>
                        <button type="button" role="radio" aria-checked={discountMode === 'total'} className={discountMode === 'total' ? 'is-on' : ''} onClick={() => setDiscountMode('total')}>{ar ? 'على الإجمالي' : 'On the total'}</button>
                        <button type="button" role="radio" aria-checked={discountMode === 'level'} className={discountMode === 'level' ? 'is-on' : ''} onClick={() => setDiscountMode('level')}>{ar ? 'حسب الفئة' : 'By level'}</button>
                      </div>
                      <button type="button" className="pdx-remove-discount" onClick={() => { setShowDiscount(false); setDiscount({ type: 'percentage', value: 0 }); setLevelInputs({}) }} aria-label={ar ? 'إزالة الخصم' : 'Remove discount'} title={ar ? 'إزالة الخصم' : 'Remove discount'}><X size={16} /></button>
                    </div>
                    {discountMode === 'total' ? (
                      <div className="pdx-discount">
                        <span className="pdx-level"><Percent size={15} aria-hidden="true" />{ar ? 'خصم على الإجمالي' : 'Discount on total'}</span>
                        <input type="number" min="0" max={discount.type === 'percentage' ? 100 : undefined} inputMode="decimal" value={discount.value || ''} placeholder="0" aria-label={ar ? 'قيمة الخصم' : 'Discount value'} onChange={e => setDiscount(d => ({ ...d, value: Math.max(0, Number(e.target.value) || 0) }))} />
                        <div className="pdx-unit" role="radiogroup" aria-label={ar ? 'نوع الخصم' : 'Discount type'}>
                          <button type="button" role="radio" aria-checked={discount.type === 'percentage'} className={discount.type === 'percentage' ? 'is-on' : ''} onClick={() => setDiscount(d => ({ ...d, type: 'percentage' }))}>%</button>
                          <button type="button" role="radio" aria-checked={discount.type === 'fixed'} className={discount.type === 'fixed' ? 'is-on' : ''} onClick={() => setDiscount(d => ({ ...d, type: 'fixed' }))}>{t('dialog.currency_lyd')}</button>
                        </div>
                      </div>
                    ) : (
                      <div className="pdx-discounts">
                        {levels.map(level => {
                          const d = levelInputs[level] || { type: 'percentage', value: 0 }
                          return (
                            <div key={level} className="pdx-discount">
                              <span className="pdx-level">{t('dialog.level', { level })}</span>
                              <input type="number" min="0" inputMode="decimal" value={d.value || ''} placeholder="0" aria-label={(ar ? 'خصم الفئة ' : 'Discount for level ') + level} onChange={e => setLevel(level, { value: Math.max(0, Number(e.target.value) || 0) })} />
                              <div className="pdx-unit" role="radiogroup" aria-label={ar ? 'نوع الخصم' : 'Discount type'}>
                                <button type="button" role="radio" aria-checked={d.type === 'percentage'} className={d.type === 'percentage' ? 'is-on' : ''} onClick={() => setLevel(level, { type: 'percentage' })}>%</button>
                                <button type="button" role="radio" aria-checked={d.type === 'fixed'} className={d.type === 'fixed' ? 'is-on' : ''} onClick={() => setLevel(level, { type: 'fixed' })} title={ar ? 'مبلغ يُخصم من سعر كل لوحة' : 'Amount off each board'}>{t('dialog.currency_lyd')}</button>
                              </div>
                            </div>
                          )
                        })}
                        <p className="pdx-hint">{ar ? 'المبلغ الثابت يُخصم من سعر كل لوحة في الفئة.' : 'A fixed amount is taken off each board in the level.'}</p>
                      </div>
                    )}
                  </div>
                )}

                {pricingSummary && (
                  <div className="pdx-summary">
                    <p className="pdx-summary-title"><Calculator size={16} aria-hidden="true" />{t('dialog.summary_title', { count: n })}</p>
                    {Object.entries(pricingSummary.levelSummary).map(([level, data]) => (
                      <div key={level} className="pdx-row">
                        <span>{t('dialog.summary_level', { level, count: data.count })}</span>
                        <span>{data.net < data.total && <s>{formatPrice(data.total)}</s>}<b>{formatPrice(data.net)}</b></span>
                      </div>
                    ))}
                    {discounted && (
                      <>
                        <div className="pdx-row pdx-subtotal"><span>{ar ? 'المجموع' : 'Subtotal'}</span><span><b>{formatPrice(pricingSummary.grandTotal)}</b></span></div>
                        <div className="pdx-row pdx-minus"><span>{ar ? 'الخصم' : 'Discount'}{totalDiscount && <em>{describeTotalDiscount(totalDiscount)}</em>}</span><span><b>− {formatPrice(pricingSummary.grandTotal - pricingSummary.net)}</b></span></div>
                      </>
                    )}
                    <div className="pdx-row pdx-total">
                      <span>{discounted ? (ar ? 'الإجمالي بعد الخصم' : 'Total after discount') : t('dialog.summary_total')}</span>
                      <span><b>{formatPrice(pricingSummary.net)}</b></span>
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
