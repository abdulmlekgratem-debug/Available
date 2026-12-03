import { useTranslation } from "react-i18next"

/** Thin gold strip with words sliding sideways, placed under the hero. */
export default function ValuesMarquee({ total }: { total: number }) {
  const { t } = useTranslation()
  const base = [
    ...(total > 0 ? [t("marquee.count", { count: total })] : []),
    t("marquee.i1"), t("marquee.i2"), t("marquee.i3"), t("marquee.i4"), t("marquee.i5"),
  ]
  // Repeat so one group is always wider than the widest screen; two groups then loop with no gap.
  const items = [...base, ...base, ...base, ...base]
  const group = (hidden: boolean) => (
    <ul className="vmq-group" aria-hidden={hidden || undefined}>
      {items.map((item, i) => (
        <li key={i} aria-hidden={i >= base.length || undefined}><span>{item}</span><i className="vmq-dot" /></li>
      ))}
    </ul>
  )
  return (
    <div className="vmq" role="region" aria-label={t("marquee.aria")}>
      <div className="vmq-track">
        {group(false)}
        {group(true)}
      </div>
    </div>
  )
}
