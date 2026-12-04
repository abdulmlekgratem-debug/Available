import { preparePrintImages } from './printImages'
import type { Billboard } from '@/types'
import QRCode from 'qrcode'
import type { PricingOptions } from '@/components/PrintDialog'
import { escapeHtml } from '@/utils/escapeHtml'
import { inlineSvg } from '@/utils/inlineSvg'
import { inlineReportFontFaces, REPORT_FONT_STACK } from '@/utils/reportFonts'
import { getPrice, formatPrice, periodBadgeHTML, PERIOD_BAR_CSS, hasLevelDiscounts, levelDiscountedPrice } from './pricingService'

const COL: Record<string, string> = { 'م': '3%', 'الكود': '8%', 'صورة': '10%', 'المنطقة': '8%', 'البلدية': '7.5%', 'المقاس': '5%', 'الأوجه': '5%', 'النوع': '5%', 'الفئة': '3.5%', 'السعر': '8%', 'بعد الخصم': '8%', 'الحالة': '8%', 'QR': '6.5%' }

export interface TablePreviewOptions {
  /** Page 1 carries the report header; later pages start straight with the table, as in print. */
  header?: boolean
  /** Layout-only build used to measure row heights: no photos or QR codes are generated. */
  measure?: boolean
}

export async function buildTablePreview(boards: Billboard[], logo: boolean, images: boolean, pricing: PricingOptions, offset: number, opts: TablePreviewOptions = {}) {
  const { header: withHeader = true, measure = false } = opts
  const safe = (value: unknown) => escapeHtml(String(value ?? '—'))
  const header = await inlineSvg(new URL(`${import.meta.env.BASE_URL}${logo ? 'mt.svg' : 'mtb.svg'}`, document.baseURI).href)
  const fonts = await inlineReportFontFaces()
  const perBoard = pricing.includePricing && hasLevelDiscounts(pricing.discounts)
  const printImages = await preparePrintImages(images && !measure ? boards.map(board => board.imageUrl || '') : [], 480)
  const rows = await Promise.all(boards.map(async (board, index) => {
    const level = board.level?.toUpperCase() || 'A'
    const price = getPrice(level, board.size, pricing.period, 'company')
    const qr = board.coordinates && !measure ? await QRCode.toDataURL(`https://www.google.com/maps?q=${encodeURIComponent(board.coordinates)}`, { width: 80, margin: 1 }) : ''
    const cell = (value: unknown, className = '') => `<td${className ? ` class="${className}"` : ''}>${safe(value)}</td>`
    return `<tr>${cell(offset + index + 1)}<td dir="ltr" class="code-cell">${safe(board.name || board.id)}</td>${images ? `<td class="image-cell">${measure ? '' : board.imageUrl ? `<img src="${safe(printImages.get(board.imageUrl) || board.imageUrl)}" alt="صورة اللوحة"/>` : '—'}</td>` : ''}${cell(board.location, 'landmark-cell')}${cell(board.area)}${cell(board.municipality)}${cell(board.size)}${cell(board.facesCount)}${cell(board.billboardType)}${cell(board.level?.toUpperCase() || '—', 'level-cell')}${pricing.includePricing ? cell(formatPrice(price), 'price-cell') + (perBoard ? cell(formatPrice(levelDiscountedPrice(price, level, pricing.discounts)), 'price-cell net-cell') : '') : cell(board.status)}<td class="qr-cell">${qr ? `<img src="${qr}" alt="QR"/>` : measure ? '' : '—'}</td></tr>`
  }))
  const headings = ['م', 'الكود', ...(images ? ['صورة'] : []), 'أقرب نقطة دالة', 'المنطقة', 'البلدية', 'المقاس', 'الأوجه', 'النوع', 'الفئة', ...(pricing.includePricing ? ['السعر', ...(perBoard ? ['بعد الخصم'] : [])] : ['الحالة']), 'QR']
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
  ${fonts}*{box-sizing:border-box}body{margin:0;padding:4%;background:white;color:black;font-family:${REPORT_FONT_STACK};container-type:inline-size}header img{width:100%;display:block;margin-bottom:3cqw}table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:1.3cqw}th{background:black;color:#e8cc64;padding:.9cqw .2cqw;font-size:1.25cqw;font-weight:700}td{height:8cqw;padding:.4cqw;text-align:center;overflow-wrap:normal;word-break:normal;line-height:1.35}td.code-cell{font-size:1.1cqw;font-weight:700;white-space:nowrap;letter-spacing:-.02em;padding:0 .2cqw}td.price-cell{white-space:nowrap;font-size:1.2cqw;font-weight:700}th,td{border:.2cqw solid black}td.image-cell,td.qr-cell{position:relative;padding:0}td.image-cell img,td.qr-cell img{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain;border-radius:0!important;margin:0}p{font-size:2cqw}tbody td:first-child{background:#e8cc64}td.level-cell{font-size:1.4cqw;font-weight:700;color:#000;background:#fff;direction:ltr}td.image-cell{border-radius:0!important;overflow:hidden}td.net-cell{font-weight:800}tbody td:first-child{white-space:nowrap;overflow-wrap:normal;font-weight:800;font-variant-numeric:tabular-nums}th.landmark-head{padding-inline:1cqw}td.landmark-cell{text-align:center;padding:.5cqw .8cqw;font-weight:600;font-size:1.35cqw;line-height:1.45;overflow-wrap:normal;word-break:normal}${PERIOD_BAR_CSS}.period-label{font-size:1.9cqw}.period-value{font-size:3cqw}.period-note{font-size:1.6cqw}
  </style></head><body>${withHeader ? `<header><img src="${safe(header)}" alt="ترويسة التقرير"></header>${pricing.includePricing ? periodBadgeHTML(pricing.period) : ''}` : ''}<table><colgroup>${headings.map(h => `<col style="width:${COL[h] ?? ''}">`).join('')}</colgroup><thead><tr>${headings.map(h => `<th${h === 'أقرب نقطة دالة' ? ' class="landmark-head"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></body></html>`
}

/**
 * Splits the boards into A4 pages by measuring real row heights, so each page holds as many rows as fit.
 * Returns the index of the first board on each page.
 */
export async function paginateTable(boards: Billboard[], logo: boolean, images: boolean, pricing: PricingOptions): Promise<number[]> {
  if (!boards.length) return [0]
  const html = await buildTablePreview(boards, logo, images, pricing, 0, { measure: true })
  const width = 794
  const pageHeight = width * 297 / 210
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;height:${Math.round(pageHeight)}px;border:0;visibility:hidden`
  frame.srcdoc = html
  document.body.appendChild(frame)
  try {
    await new Promise<void>(resolve => { frame.onload = () => resolve() })
    const doc = frame.contentDocument
    if (!doc) return [0]
    await (doc as Document & { fonts?: FontFaceSet }).fonts?.ready
    // Wait for the header artwork so its height is known.
    await Promise.all(Array.from(doc.images).map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r })))
    const pad = parseFloat(getComputedStyle(doc.body).paddingTop) || 0
    const usable = pageHeight - pad * 2
    const table = doc.querySelector('table')!
    const head = doc.querySelector('thead')!.getBoundingClientRect().height
    const firstTop = table.getBoundingClientRect().top - pad
    const heights = Array.from(doc.querySelectorAll('tbody tr')).map(tr => tr.getBoundingClientRect().height)
    const starts = [0]
    let room = usable - firstTop - head
    heights.forEach((h, i) => {
      if (h > room && i > starts[starts.length - 1]) {
        starts.push(i)
        room = usable - head
      }
      room -= h
    })
    return starts
  } finally {
    frame.remove()
  }
}
