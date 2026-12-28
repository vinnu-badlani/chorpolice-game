/** Hand-drawn icon set, one 24×24 grid, chunky strokes to match the lettering. */
const P: Record<string, string> = {
  crouch: 'M14 6.5a2 2 0 1 0 .01 0M7 20h6l-2-5 3-5-5 1-3 4M12 10l4 3 3-1',
  run: 'M13 3.5a2 2 0 1 0 .01 0M5 21l4-5 1-4 4 3v6M10 12l1-5-4 2-1.5 3M11 7l4 3 4-1',
  jump: 'M12 20V5M5 11l7-7 7 7M5 21h14', smoke: 'M6 18a4 4 0 0 1 0-8 5 5 0 0 1 9.6-1.4A4.6 4.6 0 0 1 17 18z', samosa: 'M12 4 21 19H3zM5 16h14',
  hide: 'M3 9h18v11H3zM3 9l3-5h12l3 5M9 14h6', grab: 'M7 12V6a1.6 1.6 0 0 1 3.2 0v5-7a1.6 1.6 0 0 1 3.2 0v7-6a1.6 1.6 0 0 1 3.2 0v8c0 5-2 8-6 8s-6-3-7.6-7.4c-.6-1.8 1.6-2.6 2.6-1z',
  whistle: 'M9 9h12v4h-6.2A5.5 5.5 0 1 1 9 9zM9 14.5h.01M12 3v3M16 4l-1 2', radio: 'M7 9h10v12H7zM15 9V2M10 13h4M10 17h.01M14 17h.01', block: 'M3 8h18v6H3zM6 14v6M18 14v6M7 14l4-6M13 14l4-6',
  pause: 'M8 5v14M16 5v14', full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', unfull: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5', coin: 'M12 3a9 9 0 1 0 .01 0M9 8h6M9 11h6M9 8c5 0 5 6 0 6l5 4', bag: 'M8 8V6a4 4 0 0 1 8 0v2M5 8h14l1.5 12h-17z', back: 'M15 5l-7 7 7 7', dance: 'M12 3.5a2 2 0 1 0 .01 0M6 4l3 5h6l3-5M12 9v6l-4 6M12 15l4 6',
  star: 'M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', shirt: 'M8 4 3 7l2 5 2-1v9h10v-9l2 1 2-5-5-3a4 4 0 0 1-8 0z', check: 'M4 13l5 5L20 6', drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
}
export function Icon({ n, s = 24, w = 2.4 }: { n: keyof typeof P | string; s?: number; w?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
}
