/**
 * خدمة الأسعار - Pricing Service
 */

import { getSheet } from './sheetLoader'

export interface PriceEntry {
  regular: number
  marketer: number
  company: number
}

export const RENTAL_PERIODS = [
  { value: 'monthly', label: 'شهرياً' },
  { value: 'bimonthly', label: 'كل شهرين' },
  { value: 'quarterly', label: 'كل 3 أشهر' },
  { value: 'semiannual', label: 'كل 6 أشهر' },
  { value: 'annual', label: 'سنوي' },
]

const PERIOD_MAP: Record<string, string> = {
  'شهرياً': 'monthly',
  'كل شهرين': 'bimonthly',
  'كل 3 أشهر': 'quarterly',
  'كل 6 أشهر': 'semiannual',
  'سنوي': 'annual',
  'يومي': 'daily',
}

export const SIZE_MAP: Record<string, number> = {
  '10x4': 5,
  '12x4': 3,
  '13x5': 1,
  '13X8-T': 13,
  '14x3': 11,
  '5x3': 8,
  '6x3': 9,
  '8x3': 7,
  'سوسيت': 34,
}

let PRICING_DATA: Record<string, Record<string, Record<number, PriceEntry>>> = {}
// Size label -> size id, read from the price sheet itself so new sizes need no code change.
let SHEET_SIZES: Record<string, number> = {}
let pricingLoaded = false
export function clearPricingCache() {
  pricingLoaded = false
  PRICING_DATA = {}
  SHEET_SIZES = {}
}

const normSize = (size: string) => String(size || '').replace(/\s+/g, '').toLowerCase()
const num = (v: unknown) => parseFloat(String(v ?? '').replace(/[^\d.]/g, '')) || 0

// The sheet may hold one price column per customer type (عادي / مسوق / شركات)
// or a single yearly column such as "اسعار 2027"; take the newest year in that case.
function priceColumn(keys: string[]): string | null {
  const cols = keys.filter(k => /سعر|اسعار|أسعار|price/i.test(k))
  if (!cols.length) return null
  return cols.sort((a, b) => (parseInt(b.replace(/\D/g, '')) || 0) - (parseInt(a.replace(/\D/g, '')) || 0))[0]
}

export async function loadPricingFromExcel(): Promise<void> {
  if (pricingLoaded) return

  try {
    const pricesData = await getSheet('الأسعار')
    if (!pricesData.length) {
      loadDefaultPricing()
      return
    }

    PRICING_DATA = {}
    SHEET_SIZES = {}
    const column = priceColumn(Object.keys(pricesData[0] || {}))

    pricesData.forEach((row: any) => {
      const level = (row['billboard_level'] || row['الفئة'] || 'A').toString().trim().toUpperCase()
      const periodArabic = String(row['الفترة'] || row['period'] || '').trim()
      const period = PERIOD_MAP[periodArabic] || periodArabic
      const sizeLabel = row['المقاس'] || row['size'] || ''
      const sizeId = parseInt(row['size_id'] || row['ID الحجم'] || '0') || getSizeIdFromSize(sizeLabel)
      if (!level || !period || !sizeId) return
      if (sizeLabel) SHEET_SIZES[normSize(sizeLabel)] = sizeId

      const single = column ? num(row[column]) : 0
      const company = num(row['شركات']) || single
      const regular = num(row['عادي']) || single
      const marketer = num(row['مسوق']) || single

      if (!PRICING_DATA[level]) PRICING_DATA[level] = {}
      if (!PRICING_DATA[level][period]) PRICING_DATA[level][period] = {}
      PRICING_DATA[level][period][sizeId] = { regular, marketer, company }
    })

    if (!Object.keys(PRICING_DATA).length) { loadDefaultPricing(); return }
    pricingLoaded = true
  } catch (error) {
    console.warn('[Pricing] استخدام الأسعار الافتراضية:', error)
    loadDefaultPricing()
  }
}

function getSizeIdFromSize(size: string): number | null {
  const fromSheet = SHEET_SIZES[normSize(size)]
  if (fromSheet) return fromSheet
  const clean = size.trim().toUpperCase().replace('X', 'x')
  for (const [key, id] of Object.entries(SIZE_MAP)) {
    if (key.toUpperCase().replace('X', 'x') === clean) return id
  }
  return null
}

export function getSizeId(size: string): number | null {
  return getSizeIdFromSize(size)
}

export function getPrice(level: string, size: string, period: string, customerType: 'regular' | 'marketer' | 'company'): number {
  const sizeId = getSizeId(size)
  if (!sizeId) return 0
  return PRICING_DATA[level.toUpperCase()]?.[period]?.[sizeId]?.[customerType] || 0
}

export function formatPrice(price: number): string {
  if (price === 0) return '-'
  return price.toLocaleString('ar-LY') + ' د.ل'
}

export function calculateDiscountedPrice(price: number, discountType: 'percentage' | 'fixed', discountValue: number): number {
  if (discountType === 'percentage') return price * (1 - discountValue / 100)
  return Math.max(0, price - discountValue)
}

export function calculateDiscountPercentage(originalPrice: number, discountedPrice: number): number {
  if (originalPrice === 0) return 0
  return ((originalPrice - discountedPrice) / originalPrice) * 100
}

function loadDefaultPricing() {
  PRICING_DATA = {
    'A': {
      'monthly': {
        5: { regular: 9722, marketer: 8750, company: 10556 },
        3: { regular: 11722, marketer: 10550, company: 11667 },
        1: { regular: 13333, marketer: 12000, company: 13333 },
        11: { regular: 1700, marketer: 1530, company: 1700 },
        34: { regular: 0, marketer: 10550, company: 11667 },
      },
      'quarterly': {
        5: { regular: 22800, marketer: 21600, company: 24000 },
        3: { regular: 25650, marketer: 24300, company: 27000 },
        1: { regular: 27550, marketer: 26100, company: 29000 },
        34: { regular: 0, marketer: 24300, company: 27000 },
      },
      'semiannual': {
        5: { regular: 29000, marketer: 30600, company: 34000 },
        3: { regular: 35000, marketer: 33300, company: 37000 },
        1: { regular: 36800, marketer: 35100, company: 39000 },
        34: { regular: 0, marketer: 33300, company: 37000 },
      },
      'annual': {
        5: { regular: 51300, marketer: 48600, company: 54000 },
        3: { regular: 60800, marketer: 57600, company: 64000 },
        1: { regular: 65550, marketer: 62100, company: 69000 },
        34: { regular: 1000, marketer: 57600, company: 64000 },
      },
      'daily': {
        5: { regular: 211, marketer: 190, company: 320 },
        3: { regular: 278, marketer: 250, company: 350 },
        1: { regular: 320, marketer: 288, company: 400 },
        34: { regular: 0, marketer: 250, company: 300 },
      },
    },
    'B': {
      'monthly': {
        5: { regular: 8833, marketer: 7950, company: 10556 },
        3: { regular: 11722, marketer: 10550, company: 11667 },
      },
      'quarterly': {
        5: { regular: 19200, marketer: 16800, company: 21600 },
        3: { regular: 21600, marketer: 18900, company: 27000 },
      },
      'annual': {
        5: { regular: 43200, marketer: 37800, company: 48600 },
        3: { regular: 51200, marketer: 45000, company: 57600 },
      },
    },
  }
  pricingLoaded = true
}

/** One discount applied to the whole quote rather than per level. */
export interface TotalDiscount { type: 'percentage' | 'fixed'; value: number }

export function hasTotalDiscount(d?: TotalDiscount | null): d is TotalDiscount {
  return !!d && d.value > 0
}

/** Net total after the quote-wide discount; never below zero. */
export function applyTotalDiscount(total: number, d?: TotalDiscount | null): number {
  if (!hasTotalDiscount(d)) return total
  return d.type === 'percentage' ? Math.max(0, total * (1 - Math.min(d.value, 100) / 100)) : Math.max(0, total - d.value)
}

export function describeTotalDiscount(d: TotalDiscount): string {
  return d.type === 'percentage' ? `${d.value}%` : formatPrice(d.value)
}

/** The rental period written as a duration, for report headers ("شهر واحد" rather than "شهرياً"). */
export function periodDuration(period: string): string {
  return ({ monthly: 'شهر واحد', bimonthly: 'شهران', quarterly: '3 أشهر', semiannual: '6 أشهر', annual: 'سنة كاملة', daily: 'يوم واحد' } as Record<string, string>)[period]
    || RENTAL_PERIODS.find(p => p.value === period)?.label || period
}

/** Line above report tables, styled like the report title: Doran type with a gold highlight. */
export function periodBadgeHTML(period: string, count?: number): string {
  return `<div class="period-bar"><span class="period-label">مدة الإيجار</span><strong class="period-value">${periodDuration(period)}</strong><span class="period-note">الأسعار المعروضة لكامل المدة${count ? ` · ${count} لوحة` : ''}</span></div>`
}

export const PERIOD_BAR_CSS = ".period-bar{display:flex;align-items:baseline;gap:10px;margin:2px 0 10px;padding-inline-start:10px;border-inline-start:3px solid #d9b63e;font-family:Manrope,Doran,Tajawal,Arial,sans-serif;line-height:1.2}.period-label{font-size:11px;color:#5f5f5f}.period-value{font-size:17px;font-weight:700;color:#111;padding:0 3px;background:linear-gradient(transparent 58%,#f1d77c 58%,#f1d77c 92%,transparent 92%)}.period-note{margin-inline-start:auto;font-size:9px;color:#7a7a7a}"

export type LevelDiscounts = Record<string, { type: 'percentage' | 'fixed'; value: number }>

/** True when at least one level has a discount, i.e. the per-board "after discount" column is needed. */
export function hasLevelDiscounts(discounts?: LevelDiscounts | null): boolean {
  return !!discounts && Object.values(discounts).some(d => d && d.value > 0)
}

/** Price of one board after its level's discount (unchanged when that level has none). */
export function levelDiscountedPrice(price: number, level: string, discounts?: LevelDiscounts | null): number {
  const d = discounts?.[level.toUpperCase()]
  return d && d.value > 0 ? calculateDiscountedPrice(price, d.type, d.value) : price
}
