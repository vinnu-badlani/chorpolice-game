import { useEffect, useRef, useState } from 'react'

declare global { interface Window { adsbygoogle?: unknown[] } }

export const AD_MAIN = '6473860531'
export const AD_GAME = '2091286068'

/** AdSense banner for menu and result screens. Fixed height, so it never pushes the buttons around when it loads. */
export function Ad({ slot }: { slot: string }) {
  const ref = useRef<HTMLModElement>(null)
  // Short landscape phones have no room for a banner that stays clear of the buttons.
  const [fits] = useState(() => matchMedia('(min-height: 600px)').matches)
  useEffect(() => {
    const el = ref.current
    if (!el || el.dataset.requested) return
    el.dataset.requested = '1'
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}) } catch { /* blocked or unavailable */ }
  }, [])
  if (!fits) return null
  return <div className="ad"><ins ref={ref} className="adsbygoogle" data-ad-client="ca-pub-5816011706880814" data-ad-slot={slot} /></div>
}
