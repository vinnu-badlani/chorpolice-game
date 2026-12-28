import { createRoot } from 'react-dom/client'
import '@fontsource/modak/latin-400.css'
import '@fontsource/modak/devanagari-400.css'
import '@fontsource/baloo-2/latin-600.css'
import '@fontsource/baloo-2/latin-800.css'
import './index.css'
import { App } from './App'

// Shop signs are painted to a canvas, so the lettering has to be ready first.
const fonts = Promise.all([document.fonts.load('400 40px Modak', 'CHOR'), document.fonts.load('400 40px Modak', 'चोर'), document.fonts.load('800 20px "Baloo 2"', 'A'), document.fonts.load('600 20px "Baloo 2"', 'A')]).catch(() => null)
void Promise.race([fonts, new Promise(r => setTimeout(r, 4000))]).then(() => createRoot(document.getElementById('root')!).render(<App />))
