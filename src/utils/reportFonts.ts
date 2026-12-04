// Site fonts for printed reports. Manrope comes first so digits and Latin text use it;
// it has no Arabic letters, so Arabic falls through to Doran.
export const REPORT_FONT_STACK = "'Manrope', 'Doran', 'Tajawal', Arial, sans-serif"

const FACES: { family: string; file: string; weight: number }[] = [
  { family: 'Doran', file: 'Doran-Regular.otf', weight: 400 },
  { family: 'Doran', file: 'Doran-Medium.otf', weight: 500 },
  { family: 'Doran', file: 'Doran-Bold.otf', weight: 700 },
  { family: 'Manrope', file: 'Manrope-Regular.otf', weight: 400 },
  { family: 'Manrope', file: 'Manrope-SemiBold.ttf', weight: 600 },
  { family: 'Manrope', file: 'Manrope-Bold.otf', weight: 700 },
  { family: 'Manrope', file: 'Manrope-ExtraBold.otf', weight: 800 },
]

const fontUrl = (file: string) => new URL(`${import.meta.env.BASE_URL}fonts/${file}`, document.baseURI).href
const format = (file: string) => (file.endsWith('.ttf') ? 'truetype' : 'opentype')
const face = (f: typeof FACES[number], src: string) =>
  `@font-face{font-family:'${f.family}';src:url('${src}') format('${format(f.file)}');font-weight:${f.weight};font-display:block}`

/** @font-face rules that link to the site's font files (for the print window). */
export function reportFontFaces(): string {
  return FACES.map(f => face(f, fontUrl(f.file))).join('')
}

let inlined: Promise<string> | null = null
/** Same rules with the fonts embedded, for sandboxed previews that cannot load site files. */
export function inlineReportFontFaces(): Promise<string> {
  inlined ??= Promise.all(FACES.map(async f => {
    try {
      const blob = await (await fetch(fontUrl(f.file))).blob()
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = reject
        reader.readAsDataURL(blob)
      })
      return face(f, data)
    } catch { return '' }
  })).then(rules => rules.join(''))
  return inlined
}
