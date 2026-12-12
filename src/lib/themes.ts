export const THEME_STORAGE_KEY = 'orby:theme'

export const THEMES = [
  { id: 'default', label: 'Charcoal', description: 'Dark charcoal with pastel accents and a light gradient header.' },
  { id: 'her', label: 'Soft pink', description: 'Light, warm pink and lavender with plum text.' },
  { id: 'professional', label: 'Professional', description: 'Light navy and grey with tighter corners.' },
  { id: 'f1', label: 'Racing', description: 'Black and red with start lights, a checkered strip and uppercase labels.' },
  { id: 'midnight', label: 'Midnight', description: 'Deep navy dark theme.' },
  { id: 'ocean', label: 'Ocean', description: 'Light teal and blue.' },
  { id: 'sunrise', label: 'Sunrise', description: 'Light warm orange and coral.' },
] as const

export type ThemeId = (typeof THEMES)[number]['id']

const THEME_IDS: readonly string[] = THEMES.map((t) => t.id)

export function isThemeId(x: unknown): x is ThemeId {
  return typeof x === 'string' && THEME_IDS.includes(x)
}

// Runs before first paint (see layout.tsx). Unknown, missing or unreadable values fall back to 'default'.
export const THEME_INIT_SCRIPT = `(function () {
  var ids = ${JSON.stringify(THEME_IDS)};
  var theme = 'default';
  try {
    var stored = localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    if (ids.indexOf(stored) !== -1) theme = stored;
  } catch (e) {}
  document.documentElement.setAttribute('data-theme', theme);
})();`
