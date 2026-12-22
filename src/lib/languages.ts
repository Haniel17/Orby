// The languages Orby's main words come in, besides English (lib/translations.ts). Each is named in itself.
export const LANGUAGES = { hi: 'हिन्दी', ta: 'தமிழ்', te: 'తెలుగు', bn: 'বাংলা', mr: 'मराठी' } as const
export type Language = keyof typeof LANGUAGES
export const isLanguage = (x: unknown): x is Language => typeof x === 'string' && Object.hasOwn(LANGUAGES, x)
