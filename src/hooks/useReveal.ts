import { useEffect, useRef } from "react"

/**
 * Adds `is-visible` to the element (and any `.reveal` children) once it
 * scrolls into view, so CSS can fade it in. Runs once per element.
 */
export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const targets = [root, ...Array.from(root.querySelectorAll<HTMLElement>(".reveal"))]
    if (typeof IntersectionObserver === "undefined") {
      targets.forEach(el => el.classList.add("is-visible"))
      return
    }
    const io = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible")
          io.unobserve(entry.target)
        }
      }
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.12 })
    targets.forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [])
  return ref
}
