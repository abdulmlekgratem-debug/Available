import { useTranslation } from "react-i18next"
import { useReveal } from "@/hooks/useReveal"

export default function HowItWorks() {
  const { t } = useTranslation()
  const ref = useReveal<HTMLElement>()
  const STEPS = [
    { title: t('how.step1_title'), desc: t('how.step1_desc') },
    { title: t('how.step2_title'), desc: t('how.step2_desc') },
    { title: t('how.step3_title'), desc: t('how.step3_desc') },
  ]
  return (
    <section ref={ref} id="how-it-works" className="vx-section vx-contrast" aria-labelledby="how-title">
      <div className="page-width">
        <header className="vx-head vx-head-row reveal">
          <div>
            <span className="vx-kicker">{t('how.badge')}</span>
            <h2 id="how-title" className="vx-title">
              {t('how.title_a')}<em>{t('how.title_b')}</em>
            </h2>
          </div>
          <p className="vx-lead">{t('how.subtitle')}</p>
        </header>
        <ol className="vx-steps">
          {STEPS.map((s, i) => (
            <li key={i} className="vx-step reveal" style={{ transitionDelay: `${i * 120}ms` }}>
              <span className="vx-step-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <h3>{s.title}</h3>
              <p>{s.desc}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
