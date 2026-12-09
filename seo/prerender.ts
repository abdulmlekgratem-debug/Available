/**
 * ملخص كتالوج قابل للقراءة دون JavaScript — يُحقن داخل #root وقت البناء.
 * زواحف الذكاء الاصطناعي (GPTBot, ClaudeBot, PerplexityBot...) لا تشغّل JavaScript،
 * فبدون هذا الملخص تجد الصفحة الرئيسية فارغة. React يستبدل المحتوى عند التحميل،
 * والنص يطابق ما يعرضه الكتالوج نفسه (المدن، الأعداد، المقاسات، الفئات).
 */
import type { Plugin } from 'vite'
import * as XLSX from 'xlsx'
import { readFileSync } from 'node:fs'
import path from 'node:path'

interface Summary {
  total: number
  cities: [string, number][]
  sizes: [string, number][]
  levels: [string, number][]
  types: string[]
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const pick = (row: Record<string, unknown>, keys: string[]) => {
  for (const k of keys) {
    const v = row[k]
    if (v !== undefined && v !== null && String(v).trim()) return String(v).trim()
  }
  return ''
}
const countBy = (values: string[]) => {
  const m = new Map<string, number>()
  values.filter(v => v && v !== 'غير محدد').forEach(v => m.set(v, (m.get(v) || 0) + 1))
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

// The live sheet, fetched once per build; also shipped as the site's offline fallback copy.
let fetchedWorkbook: Uint8Array | null = null

async function loadRows(root: string, url?: string): Promise<Record<string, unknown>[]> {
  let wb: XLSX.WorkBook | null = null
  if (url) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) })
      if (res.ok) {
        const bytes = new Uint8Array(await res.arrayBuffer())
        wb = XLSX.read(bytes, { type: 'array' })
        if (bytes.byteLength > 500) fetchedWorkbook = bytes
      }
    } catch { /* نرجع للملف المحلي */ }
  }
  if (!wb) wb = XLSX.read(readFileSync(path.join(root, 'public', 'billboards.xlsx')), { type: 'buffer' })
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
}

function summarize(rows: Record<string, unknown>[]): Summary {
  // نفس منطق billboardService: اللوحات المرتبطة بعقد لا تظهر في الكتالوج
  const visible = rows.filter(r => !r['رقم العقد'] || r['رقم العقد'] === '#N/A')
  return {
    total: visible.length,
    cities: countBy(visible.map(r => pick(r, ['مدينة', 'المدينة']))),
    sizes: countBy(visible.map(r => pick(r, ['حجم', 'الحجم', 'المقاس']))).slice(0, 8),
    levels: countBy(visible.map(r => pick(r, ['مستوى', 'المستوى', 'الفئة']).toUpperCase())).sort((a, b) => a[0].localeCompare(b[0])),
    types: countBy(visible.map(r => pick(r, ['نوع اللوحة', 'نوع']))).map(([t]) => t).slice(0, 6),
  }
}

function render(s: Summary) {
  const list = (items: [string, number][], unit: string) =>
    items.map(([k, n]) => `<li><strong>${esc(k)}</strong> — ${n} ${unit}</li>`).join('')
  return `<main class="seo-snapshot" dir="rtl" lang="ar">
<h1>تأجير لوحات إعلانية في ليبيا — الفارس الذهبي للدعاية والإعلان</h1>
<p>كتالوج يضم ${s.total} لوحة إعلانية طرقية في ${s.cities.length} مدن ليبية. ابحث حسب المدينة والمقاس والفئة، وشاهد المتاح الآن وخلال 20 يومًا على الخريطة، ثم أرسل قائمة حملتك لتأكيد السعر والحجز.</p>
<h2>اللوحات حسب المدينة</h2><ul>${list(s.cities, 'لوحة')}</ul>
<h2>المقاسات الأكثر توفرًا</h2><ul>${list(s.sizes, 'لوحة')}</ul>
${s.levels.length ? `<h2>فئات اللوحات</h2><p>لكل لوحة فئة (مستوى) تحدد شريحة سعرها، وتظهر على كرت اللوحة ويمكن التصفية بها.</p><ul>${list(s.levels.map(([l, n]) => ['فئة ' + l, n]), 'لوحة')}</ul>` : ''}
${s.types.length ? `<p>أنواع اللوحات: ${s.types.map(esc).join('، ')}.</p>` : ''}
<h2>كيف تحجز لوحتك؟</h2>
<ol><li>اختر المدينة والمقاس والفئة، أو ابحث برقم اللوحة أو أقرب معلم.</li><li>عاين صورة اللوحة وموقعها على الخريطة وأضفها إلى قائمة حملتك.</li><li>أرسل القائمة عبر واتساب أو نزّلها PDF/Excel لتأكيد التوفر والسعر.</li></ol>
<h2>التواصل</h2>
<p>المقر الرئيسي: زليتن، بجوار مدرسة عقبة بن نافع. هاتف وواتساب: <a href="tel:+218913228908"><bdi>+218 91 322 8908</bdi></a> · <a href="mailto:g.faris.business@gmail.com">g.faris.business@gmail.com</a></p>
<p><a href="/about.html">عن الشركة وخدماتها</a> · <a href="/billboard-guide.html">دليل اختيار اللوحة وطلب السعر</a></p>
</main>`
}

const DEFAULT_SHEET_XLSX = 'https://docs.google.com/spreadsheets/d/1adhOR9DcIiu4Q63EH--TdMinnUU3QtEp/export?format=xlsx'

export function seoPrerender(sheetUrl: string = DEFAULT_SHEET_XLSX): Plugin {
  let root = process.cwd()
  let html = ''
  return {
    name: 'seo-prerender',
    apply: 'build',
    configResolved(config) { root = config.root },
    async buildStart() {
      try {
        html = render(summarize(await loadRows(root, sheetUrl)))
      } catch (e) {
        this.warn('seo-prerender: تعذر إنشاء الملخص — ' + (e as Error).message)
      }
    },
    // Replace public/billboards.xlsx in the output with today's sheet, so the fallback is never stale.
    generateBundle() {
      if (fetchedWorkbook) this.emitFile({ type: 'asset', fileName: 'billboards.xlsx', source: fetchedWorkbook })
    },
    transformIndexHtml(source) {
      return html ? source.replace('<div id="root"></div>', `<div id="root">${html}</div>`) : source
    },
  }
}
