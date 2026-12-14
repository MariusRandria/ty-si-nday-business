export type Language = 'fr' | 'en' | 'de'

export function getIntlLocale(language: Language): string {
  return language === 'de' ? 'de-DE' : language === 'en' ? 'en-US' : 'fr-FR'
}
