// Sandboxed preview iframes cannot load site files, so embed SVG artwork as data URLs.
const cache = new Map<string, Promise<string>>()

export function inlineSvg(url: string): Promise<string> {
  if (!cache.has(url)) {
    cache.set(url, fetch(url)
      .then(r => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(svg => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
      .catch(() => url))
  }
  return cache.get(url)!
}
