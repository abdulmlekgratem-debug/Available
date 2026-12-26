import { preparePrintImages } from '@/services/printImages'
import { matchesAvailability } from '@/utils/availability'
import { useState, useMemo, useEffect, lazy, Suspense } from "react"

import { openPrintPreview } from '@/services/printWindow'
import { useTranslation } from "react-i18next"
import { formatExpiryDate } from "@/utils/dateUtils"
import { escapeHtml } from "@/utils/escapeHtml"
import { WHATSAPP_NUMBER, WHATSAPP_BASE_URL } from "@/constants/contact"
import { Search, MessageCircle, CheckSquare, RefreshCw, WifiOff, ChevronUp, ChevronLeft, ChevronRight, Eye, EyeOff, Grid, List } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toast } from "@/hooks/use-toast"

import SearchFilters from "@/components/SearchFilters"
import BillboardCard from "@/components/BillboardCard"
import MapSkeleton from "@/components/MapSkeleton"
const InteractiveMap = lazy(() => import("@/components/InteractiveMap"))
import type { PricingOptions } from "@/components/PrintDialog"
const PrintDialog = lazy(() => import("@/components/PrintDialog"))
import { getPrice, formatPrice, applyTotalDiscount, hasTotalDiscount, describeTotalDiscount, periodBadgeHTML, PERIOD_BAR_CSS, hasLevelDiscounts, levelDiscountedPrice } from "@/services/pricingService"
import MapSidePanel from "@/components/MapSidePanel"
import ImageViewerModal from "@/components/ImageViewerModal"
import Footer from "@/components/Footer"
import DeferredSection from "@/components/DeferredSection"
const StatsSection = lazy(() => import("@/components/StatsSection"))
const ClientLogos = lazy(() => import("@/components/ClientLogos"))
import UpdateNotice from "@/components/UpdateNotice"
import DisplayModeToggle from "@/components/DisplayModeToggle"
import HeroSlider from "@/components/HeroSlider"
import ValuesMarquee from "@/components/ValuesMarquee"
import HowItWorks from "@/components/HowItWorks"
import FinalCTA from "@/components/FinalCTA"
import CampaignDock from "@/components/CampaignDock"
import { reportFontFaces, REPORT_FONT_STACK } from "@/utils/reportFonts"
import SiteHeader from "@/components/SiteHeader"
import LanguageHintToast from "@/components/LanguageHintToast"
import BillboardCardSkeleton from "@/components/BillboardCardSkeleton"
import { Billboard } from "@/types"
import { useTheme } from "@/hooks/useTheme"

import { useDisplayMode } from "@/hooks/useDisplayMode"
import { useBillboardData } from "@/hooks/useBillboardData"
import { useBillboardFilters } from "@/hooks/useBillboardFilters"

export default function App() {
  const { t, i18n } = useTranslation()
  const ar = i18n.language.startsWith("ar")
  const { theme, toggleTheme } = useTheme()
  const displayMode = useDisplayMode()


  // Data loading
  const { billboards, loading, loadError, reload } = useBillboardData()

  // Filters
  const filters = useBillboardFilters(billboards)

  // UI state
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid")
  const [cardsPerRow, setCardsPerRow] = useState(3)
  // أزرار تحديد السوسيت مخفية افتراضياً لأنها نادراً ما تُطلب؛ يُحفظ الاختيار في المتصفح
  const [showSositSelect, setShowSositSelect] = useState(() => localStorage.getItem('showSositSelect') === '1')
  useEffect(() => { localStorage.setItem('showSositSelect', showSositSelect ? '1' : '0') }, [showSositSelect])
  const showAllBillboards = true
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [showMap, setShowMap] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  useEffect(() => {
    const handlePlaceFilter = (event: Event) => {
      const detail = (event as CustomEvent<{ kind: string; value: string }>).detail
      if (!detail || typeof detail.value !== 'string' || !detail.value.trim()) return
      if (detail.kind === 'area') filters.setSelectedAreas([detail.value])
      else if (detail.kind === 'municipality') filters.setSelectedMunicipalities([detail.value])
      else if (detail.kind === 'city') filters.setSelectedCities([detail.value])
      else return
      setCurrentPage(1)
      toast({ title: t('list.filter_applied'), description: detail.value })
    }
    document.addEventListener('filterBillboardsByPlace', handlePlaceFilter)
    return () => document.removeEventListener('filterBillboardsByPlace', handlePlaceFilter)
  }, [filters.setSelectedAreas, filters.setSelectedMunicipalities, filters.setSelectedCities, t])

  const [selectedBillboards, setSelectedBillboards] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('gf_shortlist')
      return saved ? new Set(JSON.parse(saved)) : new Set()
    } catch {
      return new Set()
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('gf_shortlist', JSON.stringify(Array.from(selectedBillboards)))
    } catch {}
  }, [selectedBillboards])

  const [showPrintDialog, setShowPrintDialog] = useState(false)
  const [showSelectedPrintDialog, setShowSelectedPrintDialog] = useState(false)
  const [mapPanelBillboard, setMapPanelBillboard] = useState<Billboard | null>(null)
  const [showMapPanel, setShowMapPanel] = useState(false)
  const [isMapFullscreen, setIsMapFullscreen] = useState(false)
  const [showScrollTop, setShowScrollTop] = useState(false)
  const [showFloatingWa, setShowFloatingWa] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 800)
      setShowFloatingWa(window.scrollY > 360)
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    handleScroll()
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  const skeletonCount = 12
  // الحد الأدنى 12 كرتاً في الصفحة، والحد الأقصى cardsPerRow * 4
  const itemsPerPage = Math.max(12, cardsPerRow * 3)

  const { filteredBillboards, filteredBillboardsForMap } = filters

  const totalPages = Math.ceil(filteredBillboards.length / itemsPerPage)
  const paginatedBillboards = showAllBillboards
    ? filteredBillboards.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
    : filteredBillboards

  // Reset to page 1 whenever filters change so cards don't vanish on an out-of-range page
  useEffect(() => {
    setCurrentPage(1)
  }, [
    filters.searchTerm,
    filters.selectedMunicipalities,
    filters.selectedCities,
    filters.selectedAreas,
    filters.selectedSizes,
    filters.selectedLevels,
    filters.selectedAvailability,
    filters.nearbyLocation,
  ])

  // Clamp page if total pages shrinks below current page
  useEffect(() => {
    if (totalPages > 0 && currentPage > totalPages) setCurrentPage(totalPages)
  }, [totalPages, currentPage])

  // Selection helpers
  const viewerBillboard = selectedImage ? billboards.find(b => b.imageUrl === selectedImage) : undefined
  const toggleBillboardSelection = (billboardId: string) => {
    const newSelected = new Set(selectedBillboards)
    if (newSelected.has(billboardId)) newSelected.delete(billboardId)
    else newSelected.add(billboardId)
    setSelectedBillboards(newSelected)
  }

  const selectMultipleBillboards = (billboardIds: string[]) => {
    const newSelected = new Set(selectedBillboards)
    billboardIds.forEach(id => newSelected.add(id))
    setSelectedBillboards(newSelected)
  }

  const clearSelection = () => setSelectedBillboards(new Set())

  // لوحات السوسيت لها تحديد مستقل لأنها غالباً غير مطلوبة ضمن تحديد النطاق
  const isSosit = (b: Billboard) => (b.size || '').replace(/\s+/g, '').includes('سوسيت')

  const selectionByPeriod = useMemo(() => {
    const result: Record<string, { selected: number; total: number; sositSelected: number; sositTotal: number }> = {}
    for (const period of ['all', ...filters.availabilityOptions.map(o => o.value)]) {
      const pool = filters.filteredBillboardsForMap.filter(b => matchesAvailability(b, period, filters.excludeSoonFromAvailable))
      const main = pool.filter(b => !isSosit(b))
      const sosit = pool.filter(isSosit)
      result[period] = {
        total: main.length, selected: main.filter(b => selectedBillboards.has(b.id)).length,
        sositTotal: sosit.length, sositSelected: sosit.filter(b => selectedBillboards.has(b.id)).length,
      }
    }
    return result
  }, [filters.filteredBillboardsForMap, selectedBillboards, filters.availabilityOptions, filters.excludeSoonFromAvailable])

  // دالة تحديد/إلغاء تحديد كل لوحات نطاق أو فترة زمنية مع الالتزام بكافة الفلاتر النشطة الحالية
  // sosit=false: كل المقاسات عدا السوسيت، sosit=true: السوسيت فقط
  const togglePeriodSelection = (periodValue: string, sosit = false) => {
    const matchesPeriod = (b: Billboard) => matchesAvailability(b, periodValue, filters.excludeSoonFromAvailable) && isSosit(b) === sosit

    // الالتزام التام بالفلاتر النشطة الحالية (البحث، البلديات، المدن، المقاسات، الموقع)
    const targetPool = filters.filteredBillboardsForMap.filter(matchesPeriod)
    const targetIds = targetPool.map(b => b.id)
    if (targetIds.length === 0) return

    const allPeriodSelected = targetIds.every(id => selectedBillboards.has(id))
    const newSelected = new Set(selectedBillboards)

    if (allPeriodSelected) {
      targetIds.forEach(id => newSelected.delete(id))
    } else {
      targetIds.forEach(id => newSelected.add(id))
    }

    setSelectedBillboards(newSelected)
  }

  // WhatsApp send for selected billboards (0913228908)
  const handleWhatsAppSend = () => {
    if (selectedBillboards.size === 0) return

    const selectedData = billboards.filter(b => selectedBillboards.has(b.id))
    
    let message = `السلام عليكم ورحمة الله وبركاته\nمرحباً، أود الاستفسار وحجز اللوحات الإعلانية التالية (${selectedData.length} لوحة):\n\n`
    
    if (selectedData.length <= 8) {
      selectedData.forEach((b, index) => {
        const code = b.name || b.id || `GF-${String(index + 1).padStart(4, "0")}`
        const statusText = b.status === "متاح" ? "متاح" : `ينتهي في ${b.expiryDate || "-"}`
        message += `${index + 1}. كود: ${code} | مقاس: ${b.size} ${b.level ? `| فئة: ${b.level} ` : ''}| الحالة: ${statusText}\n`
        message += `   الموقع: ${b.landmark || b.location} (${b.area || b.city || ""})\n`
        if (b.coordinates) {
          message += `   الخريطة: https://www.google.com/maps?q=${b.coordinates}\n`
        }
        message += `-----------------------------------\n`
      })
    } else {
      // تنسيق مدمج لمنع تجاوز الحد الأقصى لطول الرابط في المتصفحات
      selectedData.forEach((b, index) => {
        const code = b.name || b.id || `GF-${String(index + 1).padStart(4, "0")}`
        message += `${index + 1}. [${code}] مقاس ${b.size}${b.level ? ` فئة ${b.level}` : ''} - ${b.area || b.city || ''} (${b.landmark || b.location})\n`
      })
      message += `\nيرجى تزويدي بالتوفر وعرض السعر لهذه المجموعة.`
    }

    const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`
    window.open(whatsappUrl, "_blank")
  }

  // PDF Print
  const handlePrint = async (
    includeLogo: boolean,
    includeImages: boolean = true,
    customBillboardsOrPricing?: Billboard[] | PricingOptions,
    pricingOptions?: PricingOptions
  ) => {
    let customBillboards: Billboard[] | undefined
    let pricing: PricingOptions | undefined

    if (Array.isArray(customBillboardsOrPricing)) {
      customBillboards = customBillboardsOrPricing
      pricing = pricingOptions
    } else {
      pricing = customBillboardsOrPricing
    }

    const billboardsToPrint = customBillboards || filteredBillboards
    const perBoardDiscount = !!pricing?.includePricing && hasLevelDiscounts(pricing.discounts)
    return openPrintPreview(async () => {

    const printImages = await preparePrintImages(includeImages ? billboardsToPrint.map(board => board.imageUrl || '') : [], 480)
    const qrCodes: { [key: string]: string } = {}
    for (const billboard of billboardsToPrint) {
      if (billboard.coordinates) {
        try {
          qrCodes[billboard.id] = await (await import('qrcode')).default.toDataURL(
            `https://www.google.com/maps?q=${billboard.coordinates}`,
            { width: 80, margin: 1, color: { dark: '#000000', light: '#ffffff' } }
          )
        } catch (e) { console.error('QR error:', e) }
      }
    }

    const assetBase = (window.location.origin && window.location.origin !== 'null') ? window.location.origin : '.'
    const headerImage = includeLogo
      ? `<img src="${assetBase}/mt.svg" alt="رأس التقرير" class="header-image" />`
      : `<img src="${assetBase}/mtb.svg" alt="رأس التقرير" class="header-image" />`

    const now = new Date()
    const dd = String(now.getDate()).padStart(2, '0')
    const mm = String(now.getMonth() + 1).padStart(2, '0')
    const yyyy = now.getFullYear()
    const rawHour = now.getHours()
    const min = String(now.getMinutes()).padStart(2, '0')
    // نظام 12 ساعة مع ص/م لمطابقة ما يظهر على شاشة المستخدم
    const ampm = rawHour < 12 ? 'ص' : 'م'
    const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12
    const hh12 = String(hour12).padStart(2, '0')
    // فواصل آمنة لأسماء ملفات Windows — بدون / أو : كي لا تُستبدل بـ _
    const pdfTitle = `اللوحات المتاحة — ${dd}-${mm}-${yyyy} — ${hh12}.${min} ${ampm}`

    const printContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${pdfTitle}</title>
        <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700&display=swap" rel="stylesheet">
        <style>
          ${reportFontFaces()}
          @page { size: A4 portrait; margin: 10mm; }
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: ${REPORT_FONT_STACK}; direction: rtl; background: #ffffff; color: #000; line-height: 1.3; font-size: 9px; }
          .header-section { width: 100%; margin-bottom: 10px; }
          .header-image { width: 100%; height: auto; display: block; }
          table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 10px; font-size: 8px; background: #ffffff; }
          th, td { overflow-wrap: normal; word-break: normal; }
          th { font-size: 7px !important; padding: 3px 1px !important; height: 24px !important; }
          tbody td { font-size: 7px !important; line-height: 1.35; }
          td.landmark-cell { font-size: 7.5px !important; }
          td.number-cell, .billboard-number { font-size: 8px !important; }
          td.level-cell { font-size: 8px !important; }
          td.code-cell { font-size: 6px !important; font-weight: 700; color: #1a1a2e; background: #f5f5f5; padding: 2px 1px; white-space: nowrap; letter-spacing: -0.02em; }
          td.price-cell { white-space: nowrap; font-size: 6.8px !important; font-weight: 700; padding: 2px; }
          th { background: #000000; color: #E8CC64; font-weight: 700; font-size: 8px; height: 30px; border: 1px solid #000000; padding: 4px 2px; }
          td { border: 1px solid #000000; padding: 2px; text-align: center; vertical-align: middle; background: #ffffff; color: #000; }
          td.number-cell { background: #E8CC64; padding: 2px 0; font-weight: 800; font-size: 9px; color: #000; white-space: nowrap; overflow-wrap: normal; font-variant-numeric: tabular-nums; }
          th.landmark-head { padding-inline: 8px; }
          td.landmark-cell { text-align: center; padding: 3px 6px; font-weight: 600; line-height: 1.45; overflow-wrap: normal; word-break: normal; }
          ${PERIOD_BAR_CSS}
          td.image-cell { background: #ffffff; padding: 0; height: 64px; position: relative; }
          td.image-cell, .image-placeholder { border-radius: 0 !important; overflow: hidden; }
          td.level-cell { padding: 2px; font-size: 9px; font-weight: 700; color: #000; background: #fff; direction: ltr; }
          .billboard-image { position: absolute; inset: 0; width: 100%; height: 100%; max-height: none; object-fit: contain; display: block; margin: 0; border-radius: 0 !important; }
          .billboard-number { color: #000; font-weight: 700; font-size: 9px; }
          .status-available { color: #16a34a; font-weight: 700; font-size: 8px; }
          td.qr-cell { height: 64px; padding: 0; vertical-align: middle; position: relative; }
          .qr-code { width: 100%; height: 100%; max-height: none; object-fit: contain; border-radius: 0 !important; display: block; cursor: pointer; }
          .qr-link { position: absolute; inset: 0; display: block; text-align: center; }
          .image-placeholder { width: 100%; height: 55px; background: #f0f0f0; display: flex; align-items: center; justify-content: center; font-size: 7px; color: #666; text-align: center; }
          @media print {
            body { print-color-adjust: exact; -webkit-print-color-adjust: exact; background: #ffffff !important; margin: 0 !important; }
            .no-print, button, #mobile-print-btn, .mobile-print-btn {
              display: none !important;
              visibility: hidden !important;
              opacity: 0 !important;
              width: 0 !important;
              height: 0 !important;
              position: absolute !important;
              top: -9999px !important;
              left: -9999px !important;
              pointer-events: none !important;
            }
            table { page-break-inside: auto; }
            tr { page-break-inside: avoid; page-break-after: auto; }
            td, th, .billboard-image, .image-placeholder, td.image-cell, td.number-cell { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="header-section">${headerImage}</div>
        ${pricing?.includePricing ? periodBadgeHTML(pricing.period, billboardsToPrint.length) : ''}
        <table>
          <thead>
            <tr>
              <th style="width: 3%;">م</th>
              <th style="width: 8%;">الكود</th>
              ${includeImages ? '<th style="width: 10%;">صورة</th>' : ''}
              <th class="landmark-head">أقرب نقطة دالة</th>
              <th style="width: 8%;">المنطقة</th>
              <th style="width: 7.5%;">البلدية</th>
              <th style="width: 5%;">المقاس</th>
              <th style="width: 5%;">الأوجه</th>
              <th style="width: 5%;">النوع</th>
              <th style="width: 3.5%;">الفئة</th>
              ${pricing?.includePricing ? `<th style="width: 8%;">السعر</th>${perBoardDiscount ? '<th style="width: 8%;">بعد الخصم</th>' : ''}` : `<th style="width: 8%;">الحالة</th>`}
              <th style="width: 6.5%;">QR</th>
            </tr>
          </thead>
          <tbody>
            ${billboardsToPrint.map((billboard, index) => {
              const exportCode = escapeHtml(billboard.name || billboard.id || `GF-${String(index + 1).padStart(4, "0")}`)
              const level = escapeHtml(billboard.level?.toUpperCase() || '-')
              const price = pricing?.includePricing ? getPrice(billboard.level?.toUpperCase() || 'A', billboard.size, pricing.period, 'company') : 0
              return `
              <tr style="height: 60px;">
                <td class="number-cell"><div class="billboard-number">${index + 1}</div></td>
                <td class="code-cell"><span dir="ltr" style="direction:ltr; unicode-bidi:bidi-override; display:inline-block;">${exportCode}</span></td>
                ${includeImages ? `<td class="image-cell">${billboard.imageUrl ? `<img src="${escapeHtml(printImages.get(billboard.imageUrl) || billboard.imageUrl)}" alt="صورة" class="billboard-image" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';"><div class="image-placeholder" style="display:none;"><span>صورة</span></div>` : `<div class="image-placeholder"><span>صورة</span></div>`}</td>` : ''}
                <td class="landmark-cell">${escapeHtml(billboard.location)}</td>
                <td style="font-size: 8px; padding: 2px;">${escapeHtml(billboard.area)}</td>
                <td style="font-size: 8px; padding: 2px;">${escapeHtml(billboard.municipality)}</td>
                <td style="font-weight: 600; font-size: 8px; color: #000000;">${escapeHtml(billboard.size)}</td>
                <td style="font-size: 9px; padding: 2px; font-weight: 700;">${escapeHtml(billboard.facesCount || '-')}</td>
                <td style="font-size: 8px; padding: 2px;">${escapeHtml(billboard.billboardType || '-')}</td>
                <td class="level-cell">${level}</td>
                ${pricing?.includePricing
                  ? `<td class="price-cell">${price > 0 ? formatPrice(price) : '-'}</td>${perBoardDiscount ? `<td class="price-cell" style="font-weight: 800;">${price > 0 ? formatPrice(levelDiscountedPrice(price, billboard.level?.toUpperCase() || 'A', pricing?.discounts)) : '-'}</td>` : ''}`
                  : `<td style="color: ${billboard.status === 'متاح' ? '#16a34a' : '#b45309'}; font-weight: 600; font-size: 8px;">${billboard.status === 'متاح' ? 'متاح' : formatExpiryDate(billboard.expiryDate)}</td>`
                }
                <td class="qr-cell">${qrCodes[billboard.id] ? `<a href="https://www.google.com/maps?q=${escapeHtml(billboard.coordinates)}" target="_blank" class="qr-link" title="اضغط لفتح الموقع"><img src="${qrCodes[billboard.id]}" class="qr-code"  alt="QR" /></a>` : '<span style="color: #999; font-size: 7px;">-</span>'}</td>
              </tr>`
            }).join("")}
          </tbody>
        </table>
        ${pricing?.includePricing ? (() => {
          const levelSummary: { [level: string]: { count: number; total: number; net: number } } = {}
          let grandTotal = 0; let afterLevels = 0
          billboardsToPrint.forEach(b => {
            const level = b.level?.toUpperCase() || 'A'
            const price = getPrice(level, b.size, pricing.period, 'company')
            const lineNet = levelDiscountedPrice(price, level, pricing.discounts)
            levelSummary[level] ??= { count: 0, total: 0, net: 0 }
            levelSummary[level].count++; levelSummary[level].total += price; levelSummary[level].net += lineNet
            grandTotal += price; afterLevels += lineNet
          })
          const discount = hasTotalDiscount(pricing.totalDiscount) ? pricing.totalDiscount : null
          const net = applyTotalDiscount(afterLevels, discount)
          const anyDiscount = net < grandTotal
          const th = (label: string, align = 'center') => `<th style="padding: 4px; text-align: ${align}; border: 1px solid #000; color: #FFD700; font-weight: 700; font-size: 8px;">${label}</th>`
          const td = (value: string | number, extra = '') => `<td style="padding: 3px; border: 1px solid #000; text-align: center; background: #fff; color: #000; font-size: 7px; ${extra}">${value}</td>`
          const strong = (label: string, value: string, bg: string) => `<tr style="background: ${bg};"><td colspan="${perBoardDiscount ? 3 : 2}" style="padding: 4px; border: 1px solid #000; color: #000; font-weight: 700; font-size: 8px;">${label}</td><td style="padding: 4px; border: 1px solid #000; text-align: center; color: #000; font-weight: 800; font-size: 9px;">${value}</td></tr>`
          return `<table style="width: 100%; font-size: 8px; border-collapse: collapse; border-top: none;">
            <thead>
              <tr style="background: #000000;"><th colspan="${perBoardDiscount ? 4 : 3}" style="padding: 4px 8px; text-align: center; color: #FFD700; font-size: 11px; font-weight: 900; border: 1px solid #000; border-top: none; letter-spacing: 1px;">ملخص الأسعار</th></tr>
              <tr style="background: #000000;">${th('الفئة', 'right')}${th('العدد')}${th('المجموع')}${perBoardDiscount ? th('بعد الخصم') : ''}</tr>
            </thead>
            <tbody>
              ${Object.entries(levelSummary).map(([l, d]) => `<tr>${td('فئة ' + l, 'text-align: right; font-weight: 600;')}${td(d.count)}${td(formatPrice(d.total))}${perBoardDiscount ? td(formatPrice(d.net), 'font-weight: 700;') : ''}</tr>`).join('')}
              ${anyDiscount
                ? strong(`المجموع (${billboardsToPrint.length} لوحة)`, formatPrice(grandTotal), '#f5f5f5') + strong(discount ? `الخصم (${describeTotalDiscount(discount)})` : 'الخصم حسب الفئة', '− ' + formatPrice(grandTotal - net), '#f5f5f5') + strong('الإجمالي بعد الخصم', formatPrice(net), '#E8CC64')
                : strong(`الإجمالي (${billboardsToPrint.length} لوحة)`, formatPrice(grandTotal), '#E8CC64')}
            </tbody>
          </table>`
        })() : ''}
      </body></html>`
    return printContent
    }, 'جدول اللوحات', billboardsToPrint.length)
  }

  // Excel export
  const handleExcelExport = async (data?: Billboard[]) => {
    const XLSX = await import('xlsx')
    const source = data || filteredBillboards
    const excelData = source.map((b, i) => ({
      'م': i + 1,
      'الكود': b.name || b.id || `GF-${String(i + 1).padStart(4, "0")}`,
      'الموقع': b.location,
      'البلدية': b.municipality,
      'المدينة': b.city,
      'المنطقة': b.area,
      'المقاس': b.size,
      'الفئة': b.level || '-',
      'عدد الأوجه': b.facesCount || '-',
      'النوع': b.billboardType || '-',
      'الحالة': b.status,
      'تاريخ الانتهاء': b.expiryDate || '-',
      'الإحداثيات': b.coordinates,
    }))
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(excelData)
    ws['!cols'] = [{ wch: 5 }, { wch: 16 }, { wch: 40 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 12 }, { wch: 8 }, { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 15 }, { wch: 25 }]
    const sheetName = data ? 'اللوحات المحددة' : 'اللوحات الإعلانية'
    XLSX.utils.book_append_sheet(wb, ws, sheetName)
    const today = new Date().toLocaleDateString('ar-LY', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-')
    const fileName = data ? `اللوحات_المحددة_${data.length}_${today}.xlsx` : `اللوحات_الإعلانية_${today}.xlsx`
    XLSX.writeFile(wb, fileName)
  }

  // Error screen
  if (loadError && billboards.length === 0) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6" dir="rtl">
        <div className="text-center max-w-sm">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-destructive/10 flex items-center justify-center">
            <WifiOff className="w-10 h-10 text-destructive" />
          </div>
          <h2 className="text-xl font-black text-foreground mb-2" style={{ fontFamily: 'Doran, Tajawal, sans-serif' }}>
            تعذّر تحميل البيانات
          </h2>
          <p className="text-muted-foreground mb-6 text-sm">تأكد من اتصالك بالإنترنت ثم حاول مجدداً</p>
          <Button onClick={reload} className="gap-2 bg-primary text-primary-foreground">
            <RefreshCw className="w-4 h-4" />
            إعادة المحاولة
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className={"site-redesign min-h-screen bg-background relative" + (selectedBillboards.size ? " has-selection" : "")}>
      {!isMapFullscreen && (
        <SiteHeader
          theme={theme}
          toggleTheme={toggleTheme}
          onShowMap={() => { setShowMap(true); document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth' }) }}
        />
      )}
      {!isMapFullscreen && <LanguageHintToast />}

      {!isMapFullscreen && (
        <HeroSlider
          totalBillboards={billboards.length}
          billboards={billboards}
          theme={theme}
          toggleTheme={toggleTheme}
          onScrollToBillboards={() => document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth' })}
          onShowMap={() => { setShowMap(true); document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth' }) }}
          onSelectCity={city => { filters.setSelectedCities([city]); filters.setSelectedMunicipalities([]); filters.setSelectedAreas([]); filters.setSearchTerm(''); filters.setSelectedSizes([]); filters.setNearbyLocation(null); filters.setSelectedAvailability(['available']); filters.setExcludeSoonFromAvailable(false); document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth' }) }}
        />
      )}

      {!isMapFullscreen && <ValuesMarquee total={billboards.length} />}

      {!isMapFullscreen && <UpdateNotice />}



      <main id="billboards-section" className={`page-width catalog-main relative z-10 ${isMapFullscreen ? 'hidden' : ''}`}>
        {loading ? (
          <div className="mb-8 animate-pulse space-y-4">
            <div className="flex flex-wrap gap-3">
              <div className="h-10 w-64 bg-muted rounded-xl" />
              <div className="h-10 w-32 bg-muted rounded-xl" />
              <div className="h-10 w-32 bg-muted rounded-xl" />
              <div className="h-10 w-28 bg-muted rounded-xl" />
              <div className="h-10 w-28 bg-muted rounded-xl" />
            </div>
          </div>
        ) : (
          <SearchFilters
            searchTerm={filters.searchTerm}
            setSearchTerm={filters.setSearchTerm}
            selectedMunicipalities={filters.selectedMunicipalities}
            setSelectedMunicipalities={filters.setSelectedMunicipalities}
            selectedCities={filters.selectedCities}
            setSelectedCities={filters.setSelectedCities}
            selectedAreas={filters.selectedAreas}
            setSelectedAreas={filters.setSelectedAreas}
            selectedSizes={filters.selectedSizes}
            setSelectedSizes={filters.setSelectedSizes}
            selectedLevels={filters.selectedLevels}
            setSelectedLevels={filters.setSelectedLevels}
            levels={filters.levels}
            selectedAvailability={filters.selectedAvailability}
            setSelectedAvailability={filters.setSelectedAvailability}
            showMap={showMap}
            setShowMap={setShowMap}
            municipalities={filters.municipalities}
            cities={filters.cities}
            areas={filters.areas}
            sizes={filters.sizes}
            availabilityOptions={filters.availabilityOptions}
            totalCount={filteredBillboards.length}
            onPrint={() => setShowPrintDialog(true)}
            onExcel={() => handleExcelExport()}
            onNearbyFilter={(lat, lng, radius) => filters.setNearbyLocation({ lat, lng, radius })}
            isNearbyActive={filters.nearbyLocation !== null}
            onClearNearby={() => filters.setNearbyLocation(null)}
          />
        )}

        {showMap && (
          <Suspense fallback={<MapSkeleton />}><InteractiveMap
            billboards={filteredBillboardsForMap}
            availability={filters.selectedAvailability}
            strictAvailability={filters.excludeSoonFromAvailable}
            onAvailabilityChange={(period, strict) => { filters.setSelectedAvailability([period]); filters.setExcludeSoonFromAvailable(strict) }}
            onImageView={setSelectedImage}
            selectedBillboards={selectedBillboards}
            onToggleSelection={toggleBillboardSelection}
            onSelectMultiple={selectMultipleBillboards}
            onDownloadSelected={() => { if (selectedBillboards.size > 0) setShowSelectedPrintDialog(true) }}
            onFullscreenChange={setIsMapFullscreen}
          /></Suspense>
        )}

        <div className="availability-toolbar">
          <div className="availability-heading">
            <div>
              <h3>{ar ? 'التوفر والتحديد السريع' : 'Availability & quick selection'}</h3>
              <p>{ar ? 'الأعداد والتحديد حسب المدينة والمنطقة والمقاس والبحث المطبّق.' : 'Counts and selections respect your city, area, size and search filters.'}</p>
            </div>
            <div className="availability-heading-tools">
              {(selectionByPeriod.all?.sositTotal ?? 0) > 0 && (
                <button type="button" className="quiet-button sosit-toggle" aria-pressed={showSositSelect} onClick={() => setShowSositSelect(v => !v)}>
                  {showSositSelect ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                  <span>{showSositSelect ? (ar ? 'إخفاء السوسيت' : 'Hide Sosit') : (ar ? 'تحديد السوسيت' : 'Sosit selection')}</span>
                  <bdi>{selectionByPeriod.all.sositTotal}</bdi>
                </button>
              )}
              <div className="catalog-density">
                <DisplayModeToggle mode={displayMode.mode} onToggle={displayMode.toggleMode} />
                <label className="desktop-density" aria-label={ar ? 'كروت في الصف' : 'Cards per row'}>
                  <span>{ar ? 'في الصف' : 'Per row'}</span>
                  <select value={cardsPerRow} onChange={e => setCardsPerRow(Number(e.target.value))}>{[3, 4, 5, 6].map(n => <option key={n}>{n}</option>)}</select>
                </label>
              </div>
            </div>
          </div>
          <div className="availability-range-grid">
            {[{ value: 'all', label: ar ? 'جميع اللوحات' : 'All billboards' }, ...filters.availabilityOptions].map(option => {
              const active = option.value === 'all' ? !filters.selectedAvailability.length || filters.selectedAvailability.includes('all') : filters.selectedAvailability.includes(option.value)
              const range = selectionByPeriod[option.value] || { total: 0, selected: 0, sositTotal: 0, sositSelected: 0 }
              const allSelected = range.total > 0 && range.selected === range.total
              const allSositSelected = range.sositTotal > 0 && range.sositSelected === range.sositTotal
              const label = option.value === 'available' && !filters.excludeSoonFromAvailable ? (ar ? 'متاح أو خلال 20 يومًا' : 'Available or within 20 days') : option.label.replace(/\s*\(\d+\)$/, '')
              return <div key={option.value} className={'availability-range' + (active ? ' is-active' : '')}>
                <button className="availability-range-filter" aria-pressed={active} onClick={() => filters.toggleAvailability(option.value)}><span>{label}</span><strong>{range.total}</strong></button>
                <button className="availability-range-select" disabled={!range.total} aria-pressed={allSelected} onClick={() => togglePeriodSelection(option.value)}><CheckSquare size={16} /><span>{allSelected ? (ar ? 'إلغاء التحديد' : 'Deselect') : (ar ? 'تحديد النطاق' : 'Select range')}</span><bdi>{range.selected}/{range.total}</bdi></button>
                {showSositSelect && range.sositTotal > 0 && <button className="availability-range-select availability-range-sosit" aria-pressed={allSositSelected} onClick={() => togglePeriodSelection(option.value, true)}><CheckSquare size={14} /><span>{allSositSelected ? (ar ? 'إلغاء السوسيت' : 'Deselect Sosit') : (ar ? 'تحديد السوسيت' : 'Select Sosit')}</span><bdi>{range.sositSelected}/{range.sositTotal}</bdi></button>}
              </div>
            })}
          </div>
        </div>
        <div className="results-summary">
          <p className="rs-count" aria-live="polite"><b>{filteredBillboards.length}</b><span>{ar ? 'لوحة' : 'billboards'}</span><small>{ar ? `يُعرض ${paginatedBillboards.length}` : `showing ${paginatedBillboards.length}`}</small></p>

          {showAllBillboards && totalPages > 1 && (
            <div className="catalog-top-pagination" aria-label={ar ? 'أزرار الانتقال بين اللوحات' : 'Billboard navigation'}>
              <button
                type="button"
                className="catalog-pagination-arrow"
                aria-label={t('list.prev')}
                onClick={() => {
                  setCurrentPage(p => Math.max(1, p - 1))
                  document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth' })
                }}
                disabled={currentPage === 1}
                title={ar ? 'الانتقال للّوحات السابقة' : 'Previous billboards'}
              >
                {ar ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
              </button>

              <span className="catalog-pagination-indicator" aria-live="polite">
                {ar ? 'صفحة' : 'Page'} <b>{currentPage}</b> / {totalPages}
              </span>

              <button
                type="button"
                className="catalog-pagination-arrow"
                aria-label={t('list.next')}
                onClick={() => {
                  setCurrentPage(p => Math.min(totalPages, p + 1))
                  document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth' })
                }}
                disabled={currentPage === totalPages}
                title={ar ? 'الانتقال للّوحات التالية' : 'Next billboards'}
              >
                {ar ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
              </button>
            </div>
          )}

          <div className="rs-actions">
            <div className="view-switch" role="group" aria-label={ar ? 'طريقة عرض اللوحات' : 'Billboard layout'}>
              <button type="button" aria-pressed={viewMode === 'grid'} aria-label={ar ? 'عرض شبكي' : 'Grid view'} title={ar ? 'عرض شبكي' : 'Grid view'} onClick={() => setViewMode('grid')}><Grid size={16} /></button>
              <button type="button" aria-pressed={viewMode === 'list'} aria-label={ar ? 'عرض قائمة' : 'List view'} title={ar ? 'عرض قائمة' : 'List view'} onClick={() => setViewMode('list')}><List size={17} /></button>
            </div>
            <button type="button" className="quiet-button rs-select" disabled={!filteredBillboards.length} aria-pressed={filteredBillboards.length > 0 && filteredBillboards.every(b => selectedBillboards.has(b.id))} onClick={() => {
              const ids = filteredBillboards.map(b => b.id)
              const all = ids.length > 0 && ids.every(id => selectedBillboards.has(id))
              setSelectedBillboards(previous => {
                const selection = new Set(previous)
                ids.forEach(id => all ? selection.delete(id) : selection.add(id))
                return selection
              })
            }}><CheckSquare size={17} /><span>{filteredBillboards.length > 0 && filteredBillboards.every(b => selectedBillboards.has(b.id)) ? (ar ? 'إلغاء التحديد' : 'Deselect all') : (ar ? 'تحديد الكل' : 'Select all')}</span></button>
          </div>
        </div>
        {!isMapFullscreen && !showMapPanel && !selectedImage && !showSelectedPrintDialog && !showPrintDialog && (
          <CampaignDock
            items={billboards.filter(b => selectedBillboards.has(b.id))}
            ar={ar}
            onRemove={toggleBillboardSelection}
            onClear={clearSelection}
            onWhatsApp={handleWhatsAppSend}
            onPdf={() => setShowSelectedPrintDialog(true)}
            onExcel={() => handleExcelExport(billboards.filter(b => selectedBillboards.has(b.id)))}
            onViewImage={setSelectedImage}
          />
        )}

        <Suspense fallback={null}>
        {showPrintDialog && <PrintDialog
          isOpen={showPrintDialog}
          onClose={() => setShowPrintDialog(false)}
          onPrint={(includeLogo, includeImages, pricingOptions) => handlePrint(includeLogo, includeImages, pricingOptions)}
          billboards={filteredBillboards}
        />}

        {showSelectedPrintDialog && <PrintDialog
          isOpen={showSelectedPrintDialog}
          allowCardLayout
          onClose={() => setShowSelectedPrintDialog(false)}
          onPrint={(includeLogo, includeImages, pricingOptions) => {
            const selectedData = billboards.filter(b => selectedBillboards.has(b.id))
            return handlePrint(includeLogo, includeImages, selectedData, pricingOptions)
          }}
          billboards={billboards.filter(b => selectedBillboards.has(b.id))}
        />}
        </Suspense>





        {/* Billboard Cards */}
        <div className="catalog-results">
          <div
            className={"catalog-grid" + (viewMode === "list" ? " catalog-list" : "")}
            data-cols={cardsPerRow.toString()}
          >
            {loading
              ? Array.from({ length: skeletonCount }).map((_, i) => (
                  <BillboardCardSkeleton key={i} isCompact={displayMode.mode === 'compact'} />
                ))
              : paginatedBillboards.map((billboard) => (
                  <div
                    key={billboard.id}
                    className="catalog-grid-item"
                  >
                    <BillboardCard
                      billboard={billboard}
                      isSelected={selectedBillboards.has(billboard.id)}
                      onToggleSelection={toggleBillboardSelection}
                      onViewImage={setSelectedImage}
                      onShowMap={b => { setMapPanelBillboard(b); setShowMapPanel(true) }}
                      displayMode={displayMode.mode}
                      onFilterByArea={(v) => {
                        filters.setSelectedAreas([v])
                        setCurrentPage(1)
                        document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        toast({ title: t('list.filter_applied'), description: t('list.area_filter', { value: v }) })
                      }}
                      onFilterByMunicipality={(v) => {
                        filters.setSelectedMunicipalities([v])
                        setCurrentPage(1)
                        document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        toast({ title: t('list.filter_applied'), description: t('list.municipality_filter', { value: v }) })
                      }}
                      onFilterByCity={(v) => {
                        filters.setSelectedCities([v])
                        setCurrentPage(1)
                        document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        toast({ title: t('list.filter_applied'), description: t('list.city_filter', { value: v }) })
                      }}
                      onFilterBySize={(v) => {
                        filters.setSelectedSizes([v])
                        setCurrentPage(1)
                        document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        toast({ title: t('list.filter_applied'), description: t('list.size_filter', { value: v }) })
                      }}
                      onFilterByLevel={(v) => {
                        filters.setSelectedLevels([v])
                        setCurrentPage(1)
                        document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        toast({ title: t('list.filter_applied'), description: t('card.level', { level: v }) })
                      }}
                      onFilterByType={(v) => {
                        filters.setSearchTerm(v)
                        setCurrentPage(1)
                        document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        toast({ title: t('list.filter_applied'), description: t('list.type_filter', { value: v }) })
                      }}
                    />
                  </div>
                ))}
          </div>
        </div>

        {showAllBillboards && totalPages > 1 && (
          <nav className="catalog-pagination" aria-label={ar ? 'صفحات اللوحات' : 'Billboard pages'}>
            <button
              type="button"
              className="brand-button brand-button-secondary catalog-pagination-arrow"
              onClick={() => {
                setCurrentPage(p => Math.max(1, p - 1))
                document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth' })
              }}
              disabled={currentPage === 1}
              title={ar ? 'الصفحة السابقة' : 'Previous page'}
            >
              {ar ? <ChevronRight size={16} className="stroke-[2.5]" /> : <ChevronLeft size={16} className="stroke-[2.5]" />}
              <span>{t('list.prev')}</span>
            </button>

            <span aria-live="polite">{ar ? 'صفحة' : 'Page'} <b>{currentPage}</b> / {totalPages}</span>

            <button
              type="button"
              className="brand-button brand-button-secondary catalog-pagination-arrow"
              onClick={() => {
                setCurrentPage(p => Math.min(totalPages, p + 1))
                document.getElementById('billboards-section')?.scrollIntoView({ behavior: 'smooth' })
              }}
              disabled={currentPage === totalPages}
              title={ar ? 'الصفحة التالية' : 'Next page'}
            >
              <span>{t('list.next')}</span>
              {ar ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
            </button>
          </nav>
        )}

        {filteredBillboards.length === 0 && !loading && (
          <div className="text-center py-16">
            <div className="w-24 h-24 mx-auto mb-6 bg-primary/10 rounded-full flex items-center justify-center border border-primary/30">
              <Search className="w-12 h-12 text-primary" />
            </div>
            <p className="text-foreground text-xl mb-4 font-bold">{t('list.no_results_title')}</p>
            <p className="text-muted-foreground font-semibold">{t('list.no_results_subtitle')}</p>
            <Button className="mt-6 min-h-11" onClick={() => {
              filters.setSearchTerm(''); filters.setSelectedCities([]); filters.setSelectedMunicipalities([])
              filters.setSelectedAreas([]); filters.setSelectedSizes([]); filters.setSelectedLevels([]); filters.setNearbyLocation(null)
              filters.setSelectedAvailability(['available']); filters.setExcludeSoonFromAvailable(false)
            }}>{ar ? 'إعادة البحث وعرض المتاح' : 'Reset search and show availability'}</Button>
            <a href="/billboard-guide.html" className="block mt-4 underline">{ar ? 'مساعدة في اختيار اللوحات' : 'Help choosing billboards'}</a>
          </div>
        )}
      </main>

      {!isMapFullscreen && !showMapPanel && selectedBillboards.size === 0 && showFloatingWa && (
        <div className="fixed bottom-4 end-4 md:bottom-6 md:end-6 z-50">
          <a
            aria-label={ar ? "تواصل عبر واتساب" : "Contact on WhatsApp"}
            href={`${WHATSAPP_BASE_URL}?text=${encodeURIComponent('مرحباً، أريد الاستفسار عن اللوحات الإعلانية المتاحة')}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center w-11 h-11 md:w-14 md:h-14 bg-[hsl(142,72%,45%)] hover:bg-[hsl(142,72%,38%)] text-white rounded-full shadow-xl hover:shadow-2xl transform hover:scale-110 transition-all duration-300"
          >
            <MessageCircle className="w-5 h-5 md:w-7 md:h-7" />
          </a>
        </div>
      )}

      {/* Scroll to Top Button */}
      {!isMapFullscreen && !showMapPanel && selectedBillboards.size === 0 && showScrollTop && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-20 end-4 md:bottom-24 md:end-6 z-50 w-11 h-11 bg-card/90 hover:bg-primary/20 border border-primary/30 hover:border-primary/60 text-primary rounded-full shadow-lg hover:shadow-gold backdrop-blur-md flex items-center justify-center transition-all duration-300 hover:scale-110"
          aria-label="العودة للأعلى"
          title="العودة للأعلى"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
      )}

      {/* Advanced Full-Screen Image Lightbox with Smooth Drag & Pinch Zoom */}
      <ImageViewerModal
        imageUrl={selectedImage}
        onClose={() => setSelectedImage(null)}
        info={viewerBillboard && {
          id: viewerBillboard.id,
          title: viewerBillboard.landmark || viewerBillboard.location || viewerBillboard.city,
          place: [viewerBillboard.area, viewerBillboard.city].filter(Boolean).join(' · '),
          size: viewerBillboard.size,
          code: viewerBillboard.name || viewerBillboard.id,
        }}
        isSelected={!!viewerBillboard && selectedBillboards.has(viewerBillboard.id)}
        onToggleSelection={toggleBillboardSelection}
      />

      {!isMapFullscreen && !loading && <div id="stats-section" className="page-width insights-section scroll-mt-24"><DeferredSection><Suspense fallback={null}><StatsSection billboards={billboards} sizeOrder={filters.sizes} municipalityOrder={filters.municipalities} /></Suspense></DeferredSection></div>}
      {!isMapFullscreen && <HowItWorks />}
      {!isMapFullscreen && <DeferredSection><Suspense fallback={null}><ClientLogos /></Suspense></DeferredSection>}
      {!isMapFullscreen && <FinalCTA />}
      {!isMapFullscreen && <Footer id="footer" theme={theme} />}

      {/* Global MapSidePanel outside main stack context */}
      <MapSidePanel
        billboard={mapPanelBillboard}
        isOpen={showMapPanel}
        onClose={() => { setShowMapPanel(false); setMapPanelBillboard(null) }}
        onViewImage={setSelectedImage}
      />
    </div>
  )
}
