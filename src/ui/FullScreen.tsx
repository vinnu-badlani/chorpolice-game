import { useEffect, useState } from 'react'
import { play, unlock } from '../audio/audio'
import { Icon } from './icons'

type Doc = Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void }
type El = HTMLElement & { webkitRequestFullscreen?: () => void }

/** Phone-only full screen switch. iPhone Safari has no full screen API, so there it explains Add to Home Screen. */
export function FullScreen({ className = '' }: { className?: string }) {
  const d = document as Doc, current = () => !!(d.fullscreenElement || d.webkitFullscreenElement)
  const [on, setOn] = useState(current), [help, setHelp] = useState(false)
  useEffect(() => {
    const sync = () => setOn(current())
    const events = ['fullscreenchange', 'webkitfullscreenchange']
    events.forEach(e => d.addEventListener(e, sync))
    return () => events.forEach(e => d.removeEventListener(e, sync))
  }, []) // eslint-disable-line
  const can = !!(d.fullscreenEnabled || d.webkitFullscreenEnabled)
  const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || !!(navigator as { standalone?: boolean }).standalone
  if (!matchMedia('(pointer: coarse)').matches || (installed && !on)) return null
  const toggle = () => {
    unlock(); play('click')
    if (!can) return setHelp(h => !h)
    if (current()) { if (d.exitFullscreen) void d.exitFullscreen(); else d.webkitExitFullscreen?.() }
    else { const el = d.documentElement as El; if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => setHelp(true)); else el.webkitRequestFullscreen?.() }
  }
  return <div className={'fs ' + className}>
    <button className="round" data-testid="fullscreen" aria-label={on ? 'Exit full screen' : 'Full screen'} aria-pressed={on} onClick={toggle}><Icon n={on ? 'unfull' : 'full'} /></button>
    {help && <p className="msg" role="status">Full screen ke liye: Share dabao, phir &ldquo;Add to Home Screen&rdquo;.</p>}
  </div>
}
