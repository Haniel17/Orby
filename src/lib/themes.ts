// The looks a person can pick in Settings. Their colours are in app/themes.css (:root.look-…); `swatch` repeats five of
// them (page, card, accent, two tiles) for the picker's previews and the phone's status bar (tests/themes.test.ts
// keeps the two in step).
export const LOOKS = {
  light: { label: 'Cream', dark: false, swatch: ['#f6f1e5', '#fdfaf3', '#141414', '#f3bddb', '#b4cbec'] },
  mint: { label: 'Mint', dark: false, swatch: ['#e9f2ea', '#f8fcf8', '#14503a', '#f6c9b8', '#b5dcc8'] },
  sky: { label: 'Sky', dark: false, swatch: ['#e8eff9', '#f8fbff', '#1d3f91', '#c9c4f5', '#a9cdf5'] },
  blush: { label: 'Blush', dark: false, swatch: ['#faeaee', '#fff8f9', '#8a2347', '#f5b3c8', '#cdc3f0'] },
  dark: { label: 'Dark', dark: true, swatch: ['#12110e', '#1c1a16', '#f4efe3', '#f3bddb', '#b4cbec'] },
  graphite: { label: 'Graphite', dark: true, swatch: ['#0d0d0e', '#171718', '#f4f4f5', '#50505a', '#42424a'] },
  midnight: { label: 'Midnight', dark: true, swatch: ['#0b1026', '#141b3a', '#7c98ff', '#3d55d6', '#2b3f9e'] },
} as const

export type Look = keyof typeof LOOKS
// A look, or follow the phone or computer (Cream by day, Dark by night). Missing means Cream.
export type Theme = 'system' | Look
export const THEMES: Theme[] = ['system', ...(Object.keys(LOOKS) as Look[])]

export const THEME_KEY = 'orby:theme'

// What <html> carries for a look: theme-light or theme-dark drives the dark: utilities, look-… the colours.
export const lookClasses = (look: Look) => [LOOKS[look].dark ? 'theme-dark' : 'theme-light', `look-${look}`]

// Runs in <head> before the first paint (app/layout.tsx), so there is no flash of another look.
const DARK = (Object.keys(LOOKS) as Look[]).filter(l => LOOKS[l].dark)
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}')||'light';if(t!=='system')document.documentElement.classList.add(${JSON.stringify(DARK)}.indexOf(t)<0?'theme-light':'theme-dark','look-'+t)}catch(e){}`
