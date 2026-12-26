import { useState } from 'react'
import { Info, MessageCircle, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { WHATSAPP_BASE_URL } from '@/constants/contact'

export default function UpdateNotice() {
  const { t, i18n } = useTranslation()
  const ar = i18n.language.startsWith('ar')
  const [dismissed, setDismissed] = useState(false)

  if (dismissed) return null

  return (
    <div id="update-notice-banner" className="update-strip" dir={ar ? 'rtl' : 'ltr'}>
      <div className="page-width update-strip-inner">
        <div className="update-strip-copy">
          <Info size={16} className="update-strip-icon" aria-hidden="true" />
          <p>
            <strong>{t('update.data_updating')}</strong>
            <span className="update-strip-sep" aria-hidden="true">·</span>
            <span>{t('update.contact_for_offers')}</span>
          </p>
        </div>
        <div className="update-strip-actions">
          <a
            href={WHATSAPP_BASE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="update-strip-cta"
          >
            <MessageCircle size={14} aria-hidden="true" />
            <span>{t('update.contact_now')}</span>
          </a>
          <button
            type="button"
            className="update-strip-close"
            onClick={() => setDismissed(true)}
            aria-label={ar ? 'إخفاء التنبيه' : 'Dismiss notice'}
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}
