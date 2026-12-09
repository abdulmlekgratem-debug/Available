// Google Website Translator is only needed for visitors who switch away from Arabic,
// so its script (a slow third-party request) is loaded on demand instead of on every visit.
let requested = false

export function loadGoogleTranslate() {
  if (requested || typeof document === 'undefined') return
  requested = true
  const script = document.createElement('script')
  script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit'
  script.async = true
  document.body.appendChild(script)
}

export function hasTranslateCookie() {
  return /(?:^|;\s*)googtrans=\/ar\/[a-z]/i.test(document.cookie)
}
