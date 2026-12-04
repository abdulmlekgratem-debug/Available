import { Navigation, Check, Plus, Ruler, Layers, Copy, Award, MapPin } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { Billboard } from "@/types"
import { DisplayMode } from "@/hooks/useDisplayMode"
import { getDaysRemaining, getStatusFromExpiry } from "@/utils/dateUtils"
import { toast } from "@/hooks/use-toast"
import { BILLBOARD_PLACEHOLDER, cardThumbnail, handleImageFallback } from "@/utils/imageFallback"

interface BillboardCardProps {
  billboard: Billboard
  isSelected: boolean
  onToggleSelection: (billboardId: string) => void
  onViewImage: (imageUrl: string) => void
  onShowMap: (billboard: Billboard) => void
  displayMode?: DisplayMode
  onFilterByArea?: (area: string) => void
  onFilterByMunicipality?: (municipality: string) => void
  onFilterByCity?: (city: string) => void
  onFilterBySize?: (size: string) => void
  onFilterByType?: (type: string) => void
  onFilterByLevel?: (level: string) => void
}

export default function BillboardCard({
  billboard,
  isSelected,
  onToggleSelection,
  onViewImage,
  onShowMap,
  displayMode,
  onFilterByArea,
  onFilterByMunicipality,
  onFilterByCity,
  onFilterBySize,
  onFilterByType,
  onFilterByLevel,
}: BillboardCardProps) {
  const { t, i18n } = useTranslation()
  const ar = i18n.language.startsWith('ar')
  const [copied, setCopied] = useState(false)
  // Photos close to the frame's shape fill it (tiny crop, biased upward where the billboard
  // usually is); very wide or square photos are shown whole over a blurred fill of themselves.
  const [fit, setFit] = useState<'cover' | 'contain'>('cover')
  const fullImage = useRef<HTMLImageElement>(null)
  const chooseFit = () => {
    const img = fullImage.current
    const frame = img?.parentElement
    if (!img || !frame || !img.naturalWidth || !frame.clientHeight) return
    const diff = Math.abs(Math.log((img.naturalWidth / img.naturalHeight) / (frame.clientWidth / frame.clientHeight)))
    setFit(diff < Math.log(1.2) ? 'cover' : 'contain')
  }
  useEffect(() => { if (fullImage.current?.complete) chooseFit() }, [billboard.imageUrl])
  const copyTimer = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => () => clearTimeout(copyTimer.current), [])

  const copyCode = async (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(billboard.name || billboard.id)
      clearTimeout(copyTimer.current)
      setCopied(true)
      copyTimer.current = setTimeout(() => setCopied(false), 2000)
      toast({
        title: ar ? 'تم النسخ' : 'Copied',
        description: billboard.name || billboard.id,
      })
    } catch {
      toast({
        title: ar ? 'تعذّر النسخ التلقائي' : 'Unable to copy',
        description: ar ? 'يمكنك تحديد الكود ونسخه يدوياً.' : 'Select the visible code and copy it manually.',
        variant: 'destructive',
      })
    }
  }

  const days = getDaysRemaining(billboard.expiryDate)
  const effectiveStatus = billboard.expiryDate ? getStatusFromExpiry(billboard.expiryDate) : (billboard.status || 'متاح')
  const status = effectiveStatus === 'متاح' ? 'available' : effectiveStatus === 'قريباً' ? 'soon' : 'rented'

  const hasDays = days !== null && days > 0
  const statusLabel = status === 'available'
    ? t('status.available')
    : hasDays
      ? (ar ? 'متاح بعد ' + days + ' يوم' : 'Available in ' + days + ' days')
      : status === 'soon' ? t('status.soon') : t('status.rented')

  const location = billboard.landmark || billboard.location || billboard.city
  const level = billboard.level?.trim().toUpperCase()

  return (
    <article
      className={'catalog-card' + (isSelected ? ' is-selected' : '') + (displayMode === 'compact' ? ' is-compact' : '')}
      dir={ar ? 'rtl' : 'ltr'}
    >
      <div className="catalog-card-media">
        <button
          type="button"
          className={"catalog-image-button fit-" + fit}
          onClick={() => onViewImage(billboard.imageUrl || BILLBOARD_PLACEHOLDER)}
          aria-label={(ar ? 'معاينة صورة اللوحة ' : 'Preview billboard ') + (billboard.name || location)}
        >
          {fit === 'contain' && (
            <img
              className="catalog-image-backdrop"
              src={cardThumbnail(billboard.imageUrl || BILLBOARD_PLACEHOLDER)}
              referrerPolicy="no-referrer"
              alt=""
              aria-hidden="true"
              decoding="async"
            />
          )}
          <img
            ref={fullImage}
            onLoad={chooseFit}
            className="catalog-image-full"
            src={cardThumbnail(billboard.imageUrl || BILLBOARD_PLACEHOLDER)}
            referrerPolicy="no-referrer"
            alt={location}
            loading="lazy"
            decoding="async"
            onError={handleImageFallback}
          />
        </button>
        {/* Small pills on the photo corners; no gradient so the photo stays clear */}
        <div className="card-photo-band">
          <span className={'catalog-status status-' + status}>
            <span />
            {statusLabel}
          </span>
          <button
            type="button"
            className={'card-select-btn' + (isSelected ? ' is-selected' : '')}
            onClick={(e) => {
              e.stopPropagation()
              onToggleSelection(billboard.id)
            }}
            aria-pressed={isSelected}
            title={isSelected ? (ar ? 'إلغاء التحديد من الحملة' : 'Remove from campaign') : (ar ? 'أضف اللوحة إلى الحملة' : 'Add to campaign')}
            aria-label={isSelected ? (ar ? 'إلغاء التحديد من الحملة' : 'Remove from campaign') : (ar ? 'أضف اللوحة إلى الحملة' : 'Add to campaign')}
          >
            {isSelected ? <Check size={12} className="stroke-[2.5]" /> : <Plus size={12} className="stroke-[2.5]" />}
            <span>{isSelected ? (ar ? 'في حملتك' : 'In campaign') : (ar ? 'أضف للحملة' : 'Shortlist')}</span>
          </button>
        </div>
        {(billboard.size || level) && (
          <div className="card-photo-band card-photo-band-bottom">
            {billboard.size && (
              <button
                type="button"
                className="card-spec card-spec-size"
                onClick={() => onFilterBySize?.(billboard.size)}
                disabled={!onFilterBySize}
                title={t('card.filter_by_size', { size: billboard.size })}
              >
                <Ruler size={11} aria-hidden="true" />
                <bdi>{billboard.size}</bdi>
              </button>
            )}
            {level && (
              <button
                type="button"
                className="card-spec card-spec-level"
                onClick={() => onFilterByLevel?.(level)}
                disabled={!onFilterByLevel}
                title={t('card.level_title', { level })}
              >
                <Award size={11} aria-hidden="true" />
                <span>{t('card.level', { level })}</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="catalog-card-body">
        {(billboard.billboardType?.trim() || billboard.facesCount?.trim()) && (
          <div className="card-specs">
            {billboard.billboardType?.trim() && (
              <button
                type="button"
                className="card-spec"
                onClick={() => onFilterByType?.(billboard.billboardType)}
                disabled={!onFilterByType}
                title={ar ? `تصفية حسب: ${billboard.billboardType}` : `Filter by: ${billboard.billboardType}`}
              >
                <Layers size={13} aria-hidden="true" />
                <span>{billboard.billboardType}</span>
              </button>
            )}
            {billboard.facesCount?.trim() && (
              <span className="card-spec card-spec-plain">{billboard.facesCount}</span>
            )}
          </div>
        )}

        <h3 title={location}>{location}</h3>

        <div className="catalog-location" aria-label={ar ? 'المنطقة والبلدية والمدينة' : 'Area, municipality and city'}>
          <MapPin size={13} aria-hidden="true" />
          {[
            { value: billboard.area, label: ar ? 'المنطقة' : 'Area', handler: onFilterByArea },
            { value: billboard.municipality, label: ar ? 'البلدية' : 'Municipality', handler: onFilterByMunicipality },
            { value: billboard.city, label: ar ? 'المدينة' : 'City', handler: onFilterByCity },
          ].filter((field, index, fields) => field.value && !fields.slice(0, index).some(previous => previous.value === field.value)).map(field => (
            <button key={field.label} type="button" onClick={() => field.handler?.(field.value)} disabled={!field.handler}
              title={`${field.label}: ${field.value}`} aria-label={`${field.label}: ${field.value}`}>
              {field.value}
            </button>
          ))}
        </div>

        <div className="catalog-card-actions">
          <button
            type="button"
            className="card-code-btn"
            onClick={copyCode}
            title={copied ? (ar ? 'تم النسخ!' : 'Copied!') : (ar ? 'نسخ كود اللوحة' : 'Copy billboard code')}
          >
            <bdi>{billboard.name || billboard.id}</bdi>
            {copied ? <Check size={13} className="stroke-[2.5]" /> : <Copy size={13} />}
          </button>
          <button
            type="button"
            className="brand-button brand-button-map"
            onClick={() => onShowMap(billboard)}
            title={ar ? 'عرض تفاصيل وموقع اللوحة على الخريطة' : 'View on map'}
          >
            <Navigation size={15} />
            <span>{ar ? 'على الخريطة' : 'On map'}</span>
          </button>
        </div>
      </div>
    </article>
  )
}
