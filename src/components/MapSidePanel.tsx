import { useEffect, useRef, useState, useCallback } from "react"
import { useTranslation } from "react-i18next"
import { X, MapPin, Clock, Maximize2, ZoomIn, ZoomOut, Copy, Check, Building2, Tag, Navigation, Globe, Satellite, Map as MapIcon, MessageCircle } from "lucide-react"
import { Billboard } from "@/types"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import { createMarkerIcon, getDaysRemaining } from "@/hooks/useMapMarkers"
import { getStatusFromExpiry } from "@/utils/dateUtils"
import { OSM_TILE_LAYERS } from "@/types/map"
import { WHATSAPP_NUMBER } from "@/constants/contact"
import { handleImageFallback, BILLBOARD_PLACEHOLDER } from "@/utils/imageFallback"
import { toast } from "@/hooks/use-toast"

interface MapSidePanelProps {
  billboard: Billboard | null
  isOpen: boolean
  onClose: () => void
  onViewImage: (imageUrl: string) => void
}

export default function MapSidePanel({ billboard, isOpen, onClose, onViewImage }: MapSidePanelProps) {
  const { t, i18n } = useTranslation()
  const ar = i18n.language.startsWith('ar')
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const tileLayerRef = useRef<L.TileLayer | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [mapLoaded, setMapLoaded] = useState(false)
  const [currentLayer, setCurrentLayer] = useState('google-hybrid')
  const [copiedCode, setCopiedCode] = useState(false)

  const [touchStart, setTouchStart] = useState<number | null>(null)
  const [touchCurrent, setTouchCurrent] = useState<number | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const mapLayers = [
    { id: 'google-hybrid', label: ar ? 'هجين' : 'Hybrid', icon: Globe },
    { id: 'google-nolabels', label: ar ? 'فضائي' : 'Satellite', icon: Satellite },
    { id: 'standard', label: ar ? 'شوارع' : 'Streets', icon: MapIcon },
  ]

  useEffect(() => {
    if (!isOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [isOpen, onClose])

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    const target = e.target as HTMLElement
    if (target.closest('.leaflet-container') || target.closest('button') || target.closest('a') || target.closest('[data-no-swipe]')) {
      return
    }
    setTouchStart(e.touches[0].clientX)
    setTouchCurrent(e.touches[0].clientX)
    setIsDragging(true)
  }, [])

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isDragging || touchStart === null) return
    setTouchCurrent(e.touches[0].clientX)
  }, [isDragging, touchStart])

  const handleTouchEnd = useCallback(() => {
    if (touchStart !== null && touchCurrent !== null) {
      const diff = touchCurrent - touchStart
      if (diff > 120) onClose()
    }
    setTouchStart(null)
    setTouchCurrent(null)
    setIsDragging(false)
  }, [touchStart, touchCurrent, onClose])

  const swipeOffset = isDragging && touchStart !== null && touchCurrent !== null
    ? Math.max(0, touchCurrent - touchStart) : 0

  const switchLayer = (layerId: string) => {
    if (!mapInstanceRef.current || !tileLayerRef.current) return
    const config = OSM_TILE_LAYERS[layerId]
    if (!config) return
    mapInstanceRef.current.removeLayer(tileLayerRef.current)
    tileLayerRef.current = L.tileLayer(config.url, {
      attribution: config.attribution,
      maxZoom: config.maxZoom || 18,
    }).addTo(mapInstanceRef.current)
    setCurrentLayer(layerId)
  }

  useEffect(() => {
    if (!isOpen || !billboard || !mapRef.current) return

    const coords = billboard.coordinates.split(",").map((c) => parseFloat(c.trim()))
    if (coords.length !== 2 || isNaN(coords[0]) || isNaN(coords[1])) return
    const [lat, lng] = coords

    if (!mapInstanceRef.current) {
      const tileConfig = OSM_TILE_LAYERS[currentLayer] || OSM_TILE_LAYERS['google-hybrid']
      mapInstanceRef.current = L.map(mapRef.current, {
        center: [lat, lng],
        zoom: 15,
        zoomControl: false,
        attributionControl: false,
        maxZoom: 18,
        minZoom: 5,
        touchZoom: true,
        dragging: true,
        scrollWheelZoom: true,
        doubleClickZoom: true,
      })
      tileLayerRef.current = L.tileLayer(tileConfig.url, {
        attribution: tileConfig.attribution,
        maxZoom: tileConfig.maxZoom || 18,
      }).addTo(mapInstanceRef.current)
      setMapLoaded(true)
    } else {
      mapInstanceRef.current.setView([lat, lng], 15)
    }

    if (markerRef.current) markerRef.current.remove()

    const days = getDaysRemaining(billboard.expiryDate || null)
    const iconData = createMarkerIcon(billboard.size, billboard.status, true, days)
    const icon = L.icon({
      iconUrl: iconData.url,
      iconSize: [iconData.size.width, iconData.size.height],
      iconAnchor: [iconData.anchor.x, iconData.anchor.y],
    })
    markerRef.current = L.marker([lat, lng], { icon, title: billboard.name }).addTo(mapInstanceRef.current)
  }, [isOpen, billboard])

  useEffect(() => {
    if (!isOpen) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove()
        mapInstanceRef.current = null
      }
      tileLayerRef.current = null
      markerRef.current = null
      setMapLoaded(false)
      setCurrentLayer('google-hybrid')
    }
  }, [isOpen])

  if (!billboard) return null

  const daysRemaining = getDaysRemaining(billboard.expiryDate || null)
  const effectiveStatus = billboard.expiryDate ? getStatusFromExpiry(billboard.expiryDate) : (billboard.status || 'متاح')
  const statusKey = effectiveStatus === 'متاح' ? 'available' : effectiveStatus === 'قريباً' ? 'soon' : 'rented'
  const photoUrl = billboard.imageUrl || BILLBOARD_PLACEHOLDER

  const handleCopyCode = async (e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(billboard.name || billboard.id)
      setCopiedCode(true)
      toast({ title: ar ? 'تم النسخ' : 'Copied', description: billboard.name || billboard.id })
      setTimeout(() => setCopiedCode(false), 1800)
    } catch { /* ignore */ }
  }

  return (
    <>
      <div
        className={'msp-backdrop' + (isOpen ? ' is-open' : '')}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={billboard.landmark || billboard.location || billboard.name}
        dir={ar ? 'rtl' : 'ltr'}
        className={'msp-panel' + (isOpen ? ' is-open' : '')}
        style={{
          transform: isOpen ? `translateX(${swipeOffset}px)` : 'translateX(100%)',
          transition: isDragging ? 'none' : undefined,
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <header className="msp-head">
          <div className="msp-head-meta">
            <button type="button" className="msp-code-btn" onClick={handleCopyCode} title={ar ? 'نسخ الكود' : 'Copy code'}>
              <bdi>{billboard.name || billboard.id}</bdi>
              {copiedCode ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
            </button>
            <span className={'catalog-status status-' + statusKey}>
              <span />
              {statusKey === 'available'
                ? t('status.available')
                : daysRemaining && daysRemaining > 0
                  ? (ar ? `متاح بعد ${daysRemaining} يوم` : `Available in ${daysRemaining}d`)
                  : statusKey === 'soon' ? t('status.soon') : t('status.rented')}
            </span>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="msp-close"
            onClick={onClose}
            aria-label={ar ? 'إغلاق اللوحة الجانبية' : 'Close panel'}
            title={ar ? 'إغلاق (Esc)' : 'Close (Esc)'}
          >
            <X size={20} />
          </button>
        </header>

        <div className="msp-scroll">
          {/* 1. Photo */}
          <div className="msp-photo">
            <img
              src={photoUrl}
              alt=""
              aria-hidden="true"
              className="msp-photo-bg"
              referrerPolicy="no-referrer"
              onError={handleImageFallback}
            />
            <button
              type="button"
              className="msp-photo-trigger"
              onClick={() => onViewImage(photoUrl)}
              aria-label={t('panel.view_image')}
            >
              <img
                src={photoUrl}
                alt={billboard.landmark || billboard.name}
                className="msp-photo-img"
                referrerPolicy="no-referrer"
                onError={handleImageFallback}
              />
            </button>
            <div className="msp-photo-badges">
              {billboard.size && <span className="msp-size-pill"><bdi>{billboard.size}</bdi></span>}
              {billboard.level && <span className="msp-level-pill">{t('card.level', { level: billboard.level.toUpperCase() })}</span>}
            </div>
            <button type="button" className="msp-expand-btn" onClick={() => onViewImage(photoUrl)}>
              <Maximize2 size={14} aria-hidden="true" />
              <span>{t('panel.view_image')}</span>
            </button>
          </div>

          {/* 2. Map */}
          <div
            data-no-swipe="true"
            className="msp-map-wrap"
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            onTouchEnd={(e) => e.stopPropagation()}
          >
            <div ref={mapRef} className="w-full h-full" />

            {!mapLoaded && isOpen && (
              <div className="msp-map-loading">
                <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            )}

            <div className="msp-layers" role="group" aria-label={ar ? 'طبقة الخريطة' : 'Map layer'}>
              {mapLayers.map((layer) => {
                const Icon = layer.icon
                const active = currentLayer === layer.id
                return (
                  <button
                    key={layer.id}
                    type="button"
                    aria-pressed={active}
                    className={active ? 'is-on' : ''}
                    onClick={() => switchLayer(layer.id)}
                  >
                    <Icon size={13} aria-hidden="true" />
                    <span>{layer.label}</span>
                  </button>
                )
              })}
            </div>

            <div className="msp-zoom">
              <button type="button" onClick={() => mapInstanceRef.current?.zoomIn()} aria-label={ar ? 'تكبير الخريطة' : 'Zoom in'} title={ar ? 'تكبير (+)' : 'Zoom in (+)'}>
                <ZoomIn size={18} />
              </button>
              <button type="button" onClick={() => mapInstanceRef.current?.zoomOut()} aria-label={ar ? 'تصغير الخريطة' : 'Zoom out'} title={ar ? 'تصغير (-)' : 'Zoom out (-)'}>
                <ZoomOut size={18} />
              </button>
            </div>
          </div>

          {/* 3. Details */}
          <div className="msp-info">
            <div className="msp-landmark">
              <MapPin size={18} className="text-primary flex-shrink-0 mt-0.5" aria-hidden="true" />
              <h3>{billboard.landmark || billboard.location || billboard.city}</h3>
            </div>

            <div className="msp-tags">
              {billboard.area && <span className="msp-tag is-strong">{billboard.area}</span>}
              {billboard.municipality && (
                <span className="msp-tag">
                  <Building2 size={13} className="text-primary" aria-hidden="true" />
                  {billboard.municipality}
                </span>
              )}
              {billboard.city && billboard.city !== billboard.municipality && (
                <span className="msp-tag">{billboard.city}</span>
              )}
              {billboard.billboardType?.trim() && (
                <span className="msp-tag">
                  <Tag size={13} className="text-primary" aria-hidden="true" />
                  {billboard.billboardType}
                </span>
              )}
              {billboard.facesCount?.trim() && (
                <span className="msp-tag">{billboard.facesCount}</span>
              )}
              {daysRemaining !== null && daysRemaining > 0 && (
                <span className="msp-tag">
                  <Clock size={13} className="text-primary" aria-hidden="true" />
                  {ar ? `متبقي ${daysRemaining} يوم` : `${daysRemaining} days left`}
                </span>
              )}
            </div>
          </div>
        </div>

        <footer className="msp-foot">
          <button
            type="button"
            className="brand-button brand-button-secondary"
            onClick={() => {
              const url = billboard.gpsLink || `https://www.google.com/maps?q=${billboard.coordinates}`
              window.open(url, "_blank", "noopener,noreferrer")
            }}
          >
            <Navigation size={16} />
            <span>{ar ? 'الاتجاهات' : 'Directions'}</span>
          </button>
          <button
            type="button"
            className="brand-button brand-button-gold"
            onClick={() => {
              const msg = ar
                ? `مرحباً، أريد الاستفسار عن حجز اللوحة: ${billboard.name || billboard.id}\nالموقع: ${billboard.location}\nالمقاس: ${billboard.size || ''}`
                : `Hello, I'd like to inquire about billboard ${billboard.name || billboard.id}\nLocation: ${billboard.location}\nSize: ${billboard.size || ''}`
              window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer")
            }}
          >
            <MessageCircle size={16} />
            <span>{ar ? 'استفسار واتساب' : 'WhatsApp enquiry'}</span>
          </button>
        </footer>
      </aside>
    </>
  )
}
