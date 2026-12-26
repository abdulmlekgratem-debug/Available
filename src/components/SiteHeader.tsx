import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { Menu, X, Map, LayoutGrid, BarChart3, Phone } from "lucide-react"
import ThemeToggle from "@/components/ThemeToggle"
import LanguageToggle from "@/components/LanguageToggle"

interface SiteHeaderProps {
  theme: "light" | "dark"
  toggleTheme: () => void
  onShowMap: () => void
}

export default function SiteHeader({ theme, toggleTheme, onShowMap }: SiteHeaderProps) {
  const { i18n } = useTranslation()
  const ar = i18n.language.startsWith("ar")
  const [isScrolled, setIsScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY
      setIsScrolled(prev => (prev ? y > 8 : y > 48))
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    handleScroll()
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false) }
    const onResize = () => { if (window.innerWidth >= 768) setMenuOpen(false) }
    window.addEventListener("keydown", onKey)
    window.addEventListener("resize", onResize)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("resize", onResize)
    }
  }, [menuOpen])

  const closeAndMap = () => {
    setMenuOpen(false)
    onShowMap()
  }

  return (
    <div className={`site-header-wrapper ${isScrolled ? "is-scrolled" : ""}`} dir={ar ? "rtl" : "ltr"}>
      <header className={`site-header ${isScrolled ? "is-scrolled" : ""}`}>
        <div className="page-width site-header-inner">
          <a
            href="#hero-section"
            aria-label={ar ? "الفارس الذهبي — الرئيسية" : "Al Fares Al Dahabi — home"}
            className="site-brand"
          >
            <img
              src={theme === "light" ? "/new-logo-laigt.svg" : "/new-logo.svg"}
              alt={ar ? "الفارس الذهبي" : "Al Fares Al Dahabi"}
              width="184"
              height="56"
            />
          </a>

          <nav className="header-links" aria-label={ar ? "القائمة الرئيسية" : "Main navigation"}>
            <a href="#billboards-section">{ar ? "اللوحات الإعلانية" : "Billboards"}</a>
            <button type="button" onClick={onShowMap}>
              {ar ? "استكشف الخريطة" : "Explore the map"}
            </button>
            <a href="#stats-section">{ar ? "الإحصائيات" : "Stats"}</a>
            <a href="#footer">{ar ? "تواصل معنا" : "Contact"}</a>
          </nav>

          <div className="header-tools">
            <ThemeToggle theme={theme} toggleTheme={toggleTheme} isLightModeVisual={theme === "light"} />
            <LanguageToggle theme={theme} />
            <button
              type="button"
              className="mobile-menu-toggle"
              onClick={() => setMenuOpen(o => !o)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={menuOpen ? (ar ? "إغلاق القائمة" : "Close menu") : (ar ? "فتح القائمة" : "Open menu")}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav id="mobile-nav-drawer" className="mobile-nav-drawer" aria-label={ar ? "قائمة الجوال" : "Mobile navigation"}>
            <div className="page-width mobile-nav-list">
              <a href="#billboards-section" onClick={() => setMenuOpen(false)}>
                <LayoutGrid size={17} aria-hidden="true" />
                <span>{ar ? "اللوحات الإعلانية" : "Billboards"}</span>
              </a>
              <button type="button" onClick={closeAndMap}>
                <Map size={17} aria-hidden="true" />
                <span>{ar ? "استكشف الخريطة" : "Explore the map"}</span>
              </button>
              <a href="#stats-section" onClick={() => setMenuOpen(false)}>
                <BarChart3 size={17} aria-hidden="true" />
                <span>{ar ? "الإحصائيات" : "Availability stats"}</span>
              </a>
              <a href="#footer" onClick={() => setMenuOpen(false)}>
                <Phone size={17} aria-hidden="true" />
                <span>{ar ? "تواصل معنا" : "Contact us"}</span>
              </a>
            </div>
          </nav>
        )}
      </header>
    </div>
  )
}
