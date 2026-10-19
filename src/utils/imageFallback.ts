import type { SyntheticEvent } from 'react'

export const BILLBOARD_PLACEHOLDER = '/roadside-billboard.png'

/**
 * يستبدل الصورة الفاشلة بالصورة البديلة مرة واحدة فقط.
 * onError في React حدث مُدار ولا يُلغى بـ img.onerror = null، لذا نعلّم العنصر
 * لمنع حلقة طلبات لا نهائية إذا فشلت الصورة البديلة نفسها.
 */
export function handleImageFallback(e: SyntheticEvent<HTMLImageElement>, fallback = BILLBOARD_PLACEHOLDER) {
  const img = e.currentTarget
  if (img.dataset.fallback === '1') return
  img.dataset.fallback = '1'
  img.src = fallback
}

/** صورة مصغّرة لكروت الكتالوج: روابط Google (lh3) تدعم تحديد العرض فتقل البيانات للنصف تقريبًا. */
export function cardThumbnail(url: string, width = 640) {
  return /^https:\/\/lh3\.googleusercontent\.com\/d\/[\w-]+$/.test(url) ? `${url}=w${width}` : url
}
