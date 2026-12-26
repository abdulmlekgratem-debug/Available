import * as React from "react"
import * as ReactDOM from "react-dom"
import { ChevronDown, Search, X, Check } from "lucide-react"
import { useTranslation } from "react-i18next"
import { cn } from "@/lib/utils"
import { Badge } from "./badge"

interface MultiSelectProps {
  labelId?: string
  values: string[]
  onValuesChange: (values: string[]) => void
  options: string[]
  placeholder?: string
  className?: string
  searchable?: boolean
  allLabel?: string
}

export function MultiSelect({
  labelId,
  values,
  onValuesChange,
  options,
  className,
  searchable = true,
  allLabel = "الكل"
}: MultiSelectProps) {
  const { i18n } = useTranslation()
  const ar = i18n.language?.startsWith("ar") ?? true
  const dir = ar ? "rtl" : "ltr"
  const [isOpen, setIsOpen] = React.useState(false)
  const [searchTerm, setSearchTerm] = React.useState("")
  const [rect, setRect] = React.useState<DOMRect | null>(null)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const portalRef = React.useRef<HTMLDivElement>(null)

  const handleClose = React.useCallback(() => {
    setIsOpen(false)
    setSearchTerm("")
  }, [])

  React.useEffect(() => {
    if (!isOpen) return
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node
      const isInsideContainer = containerRef.current?.contains(target)
      const isInsideTrigger = triggerRef.current?.contains(target)
      const isInsidePortal = portalRef.current?.contains(target)
      if (!isInsideContainer && !isInsideTrigger && !isInsidePortal) {
        handleClose()
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [isOpen, handleClose])

  React.useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return
    const updatePosition = () => {
      const el = triggerRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      if (r.bottom < 0 || r.top > window.innerHeight) {
        handleClose()
        return
      }
      setRect(r)
    }
    updatePosition()
    let raf = 0
    const onScrollOrResize = (e: Event) => {
      if (portalRef.current && e.target instanceof Node && portalRef.current.contains(e.target)) return
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(updatePosition)
    }
    window.addEventListener("scroll", onScrollOrResize, true)
    window.addEventListener("resize", onScrollOrResize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("scroll", onScrollOrResize, true)
      window.removeEventListener("resize", onScrollOrResize)
    }
  }, [isOpen, handleClose])

  const filteredOptions = options.filter(option =>
    option.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const isAllSelected = values.length === 0 || values.includes("all")

  const toggleOption = (option: string) => {
    if (option === "all") {
      onValuesChange([])
      return
    }
    const newValues = values.includes(option)
      ? values.filter(v => v !== option)
      : [...values.filter(v => v !== "all"), option]
    onValuesChange(newValues.length === 0 ? [] : newValues)
  }

  const removeValue = (valueToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation()
    onValuesChange(values.filter(v => v !== valueToRemove))
  }

  const displayText = isAllSelected
    ? allLabel
    : values.length > 2
      ? (ar ? `${values.length} محدد` : `${values.length} selected`)
      : values.join(", ")

  const handleToggle = () => {
    if (isOpen) handleClose()
    else setIsOpen(true)
  }

  const dropdownMaxH = 264
  const spaceBelow = rect ? window.innerHeight - rect.bottom : 999
  const openUpward = rect ? spaceBelow < dropdownMaxH + 8 && rect.top > dropdownMaxH : false

  const dropdownStyle: React.CSSProperties = rect ? {
    position: 'fixed',
    left: Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8)),
    width: Math.min(rect.width, window.innerWidth - 16),
    zIndex: 999999,
    ...(openUpward
      ? { bottom: window.innerHeight - rect.top + 6 }
      : { top: rect.bottom + 6 }),
  } : {}

  return (
    <div ref={containerRef} className="relative group" dir={dir}>
      <button
        ref={triggerRef}
        type="button"
        aria-labelledby={labelId}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={cn(
          "relative flex min-h-[50px] w-full items-center justify-between gap-2 rounded-xl border border-border bg-input px-3.5 py-2 text-sm font-medium text-start",
          "transition-colors duration-150 hover:border-primary/60",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:cursor-not-allowed disabled:opacity-50",
          isOpen && "border-primary ring-1 ring-primary",
          className
        )}
        onClick={handleToggle}
      >
        <div className="flex flex-wrap gap-1.5 flex-1 min-w-0 text-start">
          {isAllSelected ? (
            <span className="text-foreground/90 truncate">{allLabel}</span>
          ) : values.length <= 2 ? (
            values.map((value) => (
              <Badge
                key={value}
                variant="secondary"
                className="bg-primary/15 text-foreground border border-primary/30 text-xs px-2 py-0.5 rounded-lg inline-flex items-center gap-1 hover:bg-primary/25 transition-colors"
              >
                <span className="truncate max-w-[140px]">{value}</span>
                <X
                  className="w-3.5 h-3.5 cursor-pointer opacity-70 hover:opacity-100 hover:text-destructive transition-opacity"
                  onClick={(e) => removeValue(value, e)}
                />
              </Badge>
            ))
          ) : (
            <span className="text-foreground font-bold">{displayText}</span>
          )}
        </div>
        <ChevronDown className={cn(
          "h-4 w-4 text-muted-foreground transition-transform duration-200 flex-shrink-0",
          isOpen && "rotate-180 text-primary"
        )} />
      </button>

      {isOpen && rect && ReactDOM.createPortal(
        <div
          role="dialog"
          aria-labelledby={labelId}
          onKeyDown={e => { if (e.key === 'Escape') { handleClose(); triggerRef.current?.focus() } }}
          ref={portalRef}
          style={dropdownStyle}
          className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl overflow-y-auto max-h-[280px] z-[999999] p-1.5 backdrop-blur-xl"
          dir={dir}
        >
          {searchable && (
            <div className="sticky top-0 bg-card z-10 p-1.5 pb-2 border-b border-border/60 mb-1">
              <div className="relative flex items-center">
                <Search className={cn("absolute w-4 h-4 text-muted-foreground pointer-events-none", ar ? "right-3" : "left-3")} />
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={ar ? "اكتب للبحث…" : "Type to search…"}
                  className={cn(
                    "w-full h-10 rounded-xl bg-secondary/70 border border-border text-foreground text-sm font-medium placeholder:text-muted-foreground focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors",
                    ar ? "pr-9 pl-3" : "pl-9 pr-3"
                  )}
                  onClick={(e) => e.stopPropagation()}
                  autoFocus
                />
              </div>
            </div>
          )}

          <div className="space-y-0.5">
            <DropdownItem isSelected={isAllSelected} onClick={() => toggleOption("all")}>
              {allLabel}
            </DropdownItem>

            {filteredOptions.length > 0 ? (
              filteredOptions.map((option) => (
                <DropdownItem
                  key={option}
                  isSelected={values.includes(option)}
                  onClick={() => toggleOption(option)}
                >
                  {option}
                </DropdownItem>
              ))
            ) : (
              <div className="py-4 text-center text-xs font-semibold text-muted-foreground">
                {ar ? "لا توجد نتائج مطابقة" : "No matching results"}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

function DropdownItem({
  isSelected,
  onClick,
  children,
}: {
  isSelected: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      className={cn(
        "relative flex w-full min-h-11 items-center justify-between gap-2 px-3 py-2 rounded-xl cursor-pointer text-sm font-semibold transition-colors select-none text-start",
        isSelected
          ? "bg-primary/15 text-foreground"
          : "text-foreground/90 hover:bg-secondary/80 hover:text-foreground"
      )}
      onClick={onClick}
    >
      <span className="truncate">{children}</span>
      <div className={cn(
        "w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 transition-colors",
        isSelected
          ? "bg-primary border-primary text-primary-foreground"
          : "border-border bg-background/60"
      )}>
        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
      </div>
    </button>
  )
}
