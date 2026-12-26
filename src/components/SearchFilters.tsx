import { Search, FileDown, FileSpreadsheet, Map, RotateCcw, Locate, Loader2, X, SlidersHorizontal, ChevronDown } from "lucide-react"
import { MultiSelect } from "@/components/ui/multi-select"
import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "@/hooks/use-toast"

interface SearchFiltersProps {
  searchTerm: string
  setSearchTerm: (term: string) => void
  selectedMunicipalities: string[]
  setSelectedMunicipalities: (municipalities: string[]) => void
  selectedCities: string[]
  setSelectedCities: (cities: string[]) => void
  selectedAreas: string[]
  setSelectedAreas: (areas: string[]) => void
  selectedSizes: string[]
  setSelectedSizes: (sizes: string[]) => void
  selectedLevels: string[]
  setSelectedLevels: (levels: string[]) => void
  levels: string[]
  selectedAvailability: string[]
  setSelectedAvailability?: (availability: string[]) => void
  showMap: boolean
  setShowMap: (show: boolean) => void
  municipalities: string[]
  cities: string[]
  areas: string[]
  sizes: string[]
  availabilityOptions: { value: string; label: string }[]
  totalCount: number
  onPrint: () => void
  onExcel?: () => void
  onNearbyFilter?: (lat: number, lng: number, radius: number) => void
  isNearbyActive?: boolean
  onClearNearby?: () => void
}

export default function SearchFilters(p: SearchFiltersProps) {
  const { t, i18n } = useTranslation()
  const ar = i18n.language.startsWith('ar')
  const [isLocating, setIsLocating] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)

  const advancedCount = p.selectedMunicipalities.length + p.selectedAreas.length + p.selectedLevels.length
  const count =
    p.selectedMunicipalities.length +
    p.selectedCities.length +
    p.selectedAreas.length +
    p.selectedSizes.length +
    p.selectedLevels.length +
    (p.searchTerm ? 1 : 0) +
    (p.isNearbyActive ? 1 : 0) +
    (p.selectedAvailability.some(v => v !== 'all') ? 1 : 0)

  const clear = () => {
    p.setSearchTerm('')
    p.setSelectedMunicipalities([])
    p.setSelectedCities([])
    p.setSelectedAreas([])
    p.setSelectedSizes([])
    p.setSelectedLevels([])
    p.setSelectedAvailability?.(['all'])
    p.onClearNearby?.()
  }

  const nearby = () => {
    if (!navigator.geolocation) {
      toast({ title: t('search.location_error_default'), description: t('search.location_error_unavailable'), variant: 'destructive' })
      return
    }
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(position => {
      setIsLocating(false)
      p.onNearbyFilter?.(position.coords.latitude, position.coords.longitude, 10)
    }, error => {
      setIsLocating(false)
      toast({
        title: t('search.location_error_default'),
        description: t(error.code === 1 ? 'search.location_error_permission' : error.code === 3 ? 'search.location_error_timeout' : 'search.location_error_unavailable'),
        variant: 'destructive',
      })
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 })
  }

  return (
    <section className="catalog-search" aria-labelledby="catalog-heading" dir={ar ? 'rtl' : 'ltr'}>
      <div className="catalog-heading">
        <div>
          <span className="vx-kicker">{ar ? 'شبكة لوحاتنا' : 'Our network'}</span>
          <h2 id="catalog-heading" className="vx-title">
            {ar ? <>اللوحات <em>الإعلانية</em></> : <>Our <em>billboards</em></>}
          </h2>
        </div>
        <button
          type="button"
          className="brand-button catalog-map-toggle"
          onClick={() => p.setShowMap(!p.showMap)}
          aria-pressed={p.showMap}
        >
          <Map size={20} aria-hidden="true" />
          <span>{p.showMap ? t('search.hide_map') : t('search.show_map')}</span>
        </button>
      </div>

      <div className="search-surface">
        <div className="search-main-fields">
          <div className="search-keyword">
            <label htmlFor="billboard-search-input">{t('search.label')}</label>
            <div className="search-input-wrap">
              <Search size={19} aria-hidden="true" />
              <input
                id="billboard-search-input"
                type="search"
                value={p.searchTerm}
                placeholder={ar ? 'رقم اللوحة، المنطقة، أو أقرب معلم…' : 'Billboard code, area, or landmark…'}
                onChange={e => p.setSearchTerm(e.target.value)}
                autoComplete="off"
              />
              {p.searchTerm && (
                <button type="button" onClick={() => p.setSearchTerm('')} aria-label={t('search.clear_search')}>
                  <X size={17} />
                </button>
              )}
            </div>
          </div>

          <div className="search-field">
            <span id="city-filter-label">{t('search.city')}</span>
            <MultiSelect labelId="city-filter-label" values={p.selectedCities} onValuesChange={p.setSelectedCities} options={p.cities} allLabel={t('search.all_cities')} />
          </div>

          <div className="search-field">
            <span id="size-filter-label">{t('search.size')}</span>
            <MultiSelect labelId="size-filter-label" values={p.selectedSizes} onValuesChange={p.setSelectedSizes} options={p.sizes} allLabel={t('search.all_sizes')} />
          </div>
        </div>

        <div className="search-tools">
          <button
            type="button"
            className="quiet-button search-advanced-toggle"
            aria-expanded={showAdvanced}
            aria-controls="advanced-filters"
            onClick={() => setShowAdvanced(v => !v)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            <span>{ar ? 'فلاتر متقدمة' : 'More filters'}</span>
            {advancedCount > 0 && <span className="filter-count is-accent">{advancedCount}</span>}
            <ChevronDown size={15} className={'search-chevron' + (showAdvanced ? ' is-open' : '')} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={'quiet-button' + (p.isNearbyActive ? ' is-active-pill' : '')}
            onClick={p.isNearbyActive ? p.onClearNearby : nearby}
            disabled={isLocating}
            aria-pressed={!!p.isNearbyActive}
          >
            {isLocating ? <Loader2 className="animate-spin" size={16} /> : <Locate size={16} />}
            <span>
              {isLocating
                ? t('search.locating')
                : p.isNearbyActive
                  ? (ar ? 'إلغاء القريب مني (10 كم)' : 'Clear nearby (10 km)')
                  : (ar ? 'القريب مني' : 'Near me')}
            </span>
          </button>

          <div className="search-tools-export" role="group" aria-label={ar ? 'تصدير نتائج البحث' : 'Export search results'}>
            <button type="button" className="quiet-button" onClick={p.onPrint} title={t('search.pdf_tooltip')}>
              <FileDown size={16} aria-hidden="true" />
              <span>PDF</span>
            </button>
            {p.onExcel && (
              <button type="button" className="quiet-button" onClick={p.onExcel} title={t('search.excel_tooltip')}>
                <FileSpreadsheet size={16} aria-hidden="true" />
                <span>Excel</span>
              </button>
            )}
          </div>

          {count > 0 && (
            <button type="button" className="quiet-button search-reset" onClick={clear}>
              <RotateCcw size={15} aria-hidden="true" />
              <span>{ar ? 'مسح الكل' : t('search.clear')}</span>
              <span className="filter-count">{count}</span>
            </button>
          )}
        </div>

        {showAdvanced && (
          <div className="search-advanced" id="advanced-filters">
            <div className="search-field">
              <span id="municipality-filter-label">{t('search.municipality')}</span>
              <MultiSelect labelId="municipality-filter-label" values={p.selectedMunicipalities} onValuesChange={p.setSelectedMunicipalities} options={p.municipalities} allLabel={t('search.all_municipalities')} />
            </div>
            <div className="search-field">
              <span id="area-filter-label">{t('search.area')}</span>
              <MultiSelect labelId="area-filter-label" values={p.selectedAreas} onValuesChange={p.setSelectedAreas} options={p.areas} allLabel={t('search.all_areas')} />
            </div>
            <div className="search-field">
              <span id="level-filter-label">{t('search.level')}</span>
              <MultiSelect labelId="level-filter-label" values={p.selectedLevels} onValuesChange={p.setSelectedLevels} options={p.levels} allLabel={t('search.all_levels')} />
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
