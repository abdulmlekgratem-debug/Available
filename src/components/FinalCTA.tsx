import { ArrowUpRight } from "lucide-react"
import { useTranslation } from "react-i18next"
import { WHATSAPP_BASE_URL } from "@/constants/contact"
import { useReveal } from "@/hooks/useReveal"

export default function FinalCTA() {
  const { t } = useTranslation()
  const ref = useReveal<HTMLElement>()
  return (
    <section ref={ref} className="vx-section vx-cta" aria-labelledby="cta-title">
      <div className="vx-cta-glow" aria-hidden="true" />
      <div className="page-width vx-cta-inner">
        <span className="vx-kicker reveal">{t('cta.kicker')}</span>
        <h2 id="cta-title" className="vx-giant reveal">
          <span>{t('cta.ready')}</span>{' '}
          <em>{t('cta.your_billboard')}</em>
        </h2>
        <p className="vx-lead reveal">{t('cta.subtitle')}</p>
        <a
          className="vx-pill vx-pill-lg reveal"
          href={`${WHATSAPP_BASE_URL}?text=${encodeURIComponent(t('footer.cta_whatsapp_msg'))}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('cta.start')}
          <ArrowUpRight className="vx-pill-icon" aria-hidden="true" />
        </a>
      </div>
    </section>
  )
}
