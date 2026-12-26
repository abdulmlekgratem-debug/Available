import { availabilityStatus } from '@/utils/availability'
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ChevronDown, ChevronUp, Building2, Ruler, MapPin } from "lucide-react"
import { Billboard } from "@/types"

interface StatsSectionProps {
  billboards: Billboard[]
  id?: string
  sizeOrder: string[]
  municipalityOrder: string[]
}

export default function StatsSection({ billboards, id, sizeOrder, municipalityOrder }: StatsSectionProps) {
  const { i18n } = useTranslation()
  const ar = i18n.language.startsWith('ar')
  const [showStats, setShowStats] = useState(false)
  const [expandedMunicipality, setExpandedMunicipality] = useState<string | null>(null)

  const classifyBoard = (b: Billboard) => availabilityStatus(b)
  const position = (order: string[], value: string) => {
    const index = order.indexOf(value)
    return index < 0 ? order.length : index
  }

  const fallbackLabel = ar ? "غير محدد" : "Unspecified"

  const statsBySize = (() => {
    const sizeStats: { [key: string]: { available: number; soon: number; total: number } } = {}
    billboards.forEach(b => {
      const size = b.size || fallbackLabel
      if (!sizeStats[size]) sizeStats[size] = { available: 0, soon: 0, total: 0 }
      sizeStats[size].total++
      const c = classifyBoard(b)
      if (c === 'available') sizeStats[size].available++
      else if (c === 'soon') sizeStats[size].soon++
    })
    return Object.entries(sizeStats)
      .filter(([, stats]) => stats.available > 0 || stats.soon > 0)
      .sort((a, b) => position(sizeOrder, a[0]) - position(sizeOrder, b[0]))
  })()

  const statsByMunicipality = (() => {
    const munStats: { [key: string]: { available: number; soon: number; total: number } } = {}
    billboards.forEach(b => {
      const mun = b.municipality || fallbackLabel
      if (!munStats[mun]) munStats[mun] = { available: 0, soon: 0, total: 0 }
      munStats[mun].total++
      const c = classifyBoard(b)
      if (c === 'available') munStats[mun].available++
      else if (c === 'soon') munStats[mun].soon++
    })
    return Object.entries(munStats)
      .filter(([, stats]) => stats.available > 0 || stats.soon > 0)
      .sort((a, b) => position(municipalityOrder, a[0]) - position(municipalityOrder, b[0]))
  })()

  const sizesByMunicipality = (() => {
    const data: { [municipality: string]: { [size: string]: { available: number; soon: number } } } = {}
    billboards.forEach(b => {
      const mun = b.municipality || fallbackLabel
      const size = b.size || fallbackLabel
      if (!data[mun]) data[mun] = {}
      if (!data[mun][size]) data[mun][size] = { available: 0, soon: 0 }
      const c = classifyBoard(b)
      if (c === 'available') data[mun][size].available++
      else if (c === 'soon') data[mun][size].soon++
    })
    return data
  })()

  let totalAvailable = 0
  let totalSoon = 0
  billboards.forEach(b => {
    const c = classifyBoard(b)
    if (c === 'available') totalAvailable++
    else if (c === 'soon') totalSoon++
  })

  const uniqueMunicipalitiesCount = Array.from(new Set(billboards.map(b => b.municipality).filter(Boolean))).length
  const uniqueSizesCount = Array.from(new Set(billboards.map(b => b.size).filter(Boolean))).length

  return (
    <div id={id} className="mb-8 scroll-mt-24" dir={ar ? 'rtl' : 'ltr'} style={{ fontFamily: 'Doran, Tajawal, sans-serif' }}>
      <section className="stats-overview" aria-label={ar ? 'إحصائيات التوفر' : 'Availability stats'}>
        <div className="stats-overview-heading">
          <h3>{ar ? 'إحصائيات التوفر' : 'Availability stats'}</h3>
          <button
            type="button"
            className="stats-details-toggle"
            aria-expanded={showStats}
            aria-controls="stats-details"
            onClick={() => setShowStats(!showStats)}
          >
            {showStats ? (ar ? 'إخفاء التفاصيل' : 'Hide breakdown') : (ar ? 'عرض التفاصيل' : 'Show breakdown')}
            <ChevronDown size={16} style={{ transform: showStats ? 'rotate(180deg)' : undefined, transition: 'transform 0.2s' }} />
          </button>
        </div>
        <div className="stats-metrics">
          {[
            { label: ar ? 'متاح الآن' : 'Available now', value: totalAvailable },
            { label: ar ? 'سيتاح خلال 20 يومًا' : 'Available within 20 days', value: totalSoon },
            { label: ar ? 'البلديات' : 'Municipalities', value: uniqueMunicipalitiesCount },
            { label: ar ? 'المقاسات' : 'Sizes', value: uniqueSizesCount },
          ].map(metric => (
            <div className="stats-metric" key={metric.label}>
              <strong>{metric.value}</strong>
              <span>{metric.label}</span>
            </div>
          ))}
        </div>
      </section>

      {showStats && (
        <div id="stats-details" className="stats-details-grid">
          {/* 1. Availability by size */}
          <div className="stats-panel">
            <div className="stats-panel-head">
              <h4>
                <span className="stats-panel-icon" aria-hidden="true"><Ruler size={15} /></span>
                <span>{ar ? 'التوفر حسب المقاس' : 'Availability by size'}</span>
              </h4>
              <span className="stats-panel-count">
                {ar ? `${statsBySize.length} مقاس` : `${statsBySize.length} sizes`}
              </span>
            </div>

            <div className="stats-rows">
              {statsBySize.map(([size, stats]) => (
                <div key={size} className="stats-row">
                  <div className="stats-row-title">
                    <bdi className="stats-row-name">{size}</bdi>
                    <small>{ar ? `${stats.total} إجمالاً` : `${stats.total} total`}</small>
                  </div>
                  <div className="stats-row-pills">
                    {stats.available > 0 && (
                      <span className="stats-pill is-available">
                        {ar ? `${stats.available} متاح` : `${stats.available} available`}
                      </span>
                    )}
                    {stats.soon > 0 && (
                      <span className="stats-pill is-soon">
                        {ar ? `${stats.soon} قريباً` : `${stats.soon} soon`}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Availability by municipality */}
          <div className="stats-panel">
            <div className="stats-panel-head">
              <h4>
                <span className="stats-panel-icon" aria-hidden="true"><Building2 size={15} /></span>
                <span>{ar ? 'التوزيع الجغرافي حسب البلديات' : 'Breakdown by municipality'}</span>
              </h4>
              <span className="stats-panel-count">
                {ar ? `${statsByMunicipality.length} بلدية` : `${statsByMunicipality.length} municipalities`}
              </span>
            </div>

            <div className="stats-rows">
              {statsByMunicipality.map(([mun, stats]) => {
                const isExpanded = expandedMunicipality === mun
                return (
                  <div key={mun} className={'stats-acc' + (isExpanded ? ' is-open' : '')}>
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedMunicipality(isExpanded ? null : mun)}
                      className="stats-acc-trigger"
                    >
                      <div className="stats-row-title">
                        <MapPin size={14} className="text-primary flex-shrink-0" aria-hidden="true" />
                        <span className="stats-row-name">{mun}</span>
                        <small>({stats.total})</small>
                      </div>

                      <div className="stats-row-pills">
                        {stats.available > 0 && (
                          <span className="stats-pill is-available">
                            {ar ? `${stats.available} متاح` : `${stats.available} avail`}
                          </span>
                        )}
                        {stats.soon > 0 && (
                          <span className="stats-pill is-soon">
                            {ar ? `${stats.soon} قريباً` : `${stats.soon} soon`}
                          </span>
                        )}
                        <span className="stats-acc-chevron" aria-hidden="true">
                          {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                        </span>
                      </div>
                    </button>

                    {isExpanded && sizesByMunicipality[mun] && (
                      <div className="stats-acc-body">
                        <p>{ar ? `المقاسات المتوفرة في ${mun}:` : `Available sizes in ${mun}:`}</p>
                        <div className="stats-size-chips">
                          {Object.entries(sizesByMunicipality[mun])
                            .filter(([, sizeStats]) => sizeStats.available > 0 || sizeStats.soon > 0)
                            .sort((a, b) => position(sizeOrder, a[0]) - position(sizeOrder, b[0]))
                            .map(([size, sizeStats]) => (
                              <div key={size} className="stats-size-chip">
                                <bdi>{size}</bdi>
                                {sizeStats.available > 0 && (
                                  <span className="stats-pill is-available">
                                    {ar ? `${sizeStats.available} متاح` : `${sizeStats.available}`}
                                  </span>
                                )}
                                {sizeStats.soon > 0 && (
                                  <span className="stats-pill is-soon">
                                    {ar ? `${sizeStats.soon} قريباً` : `${sizeStats.soon} soon`}
                                  </span>
                                )}
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
