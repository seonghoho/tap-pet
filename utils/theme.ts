import type { ThemeId } from '~/types/pet'

export function resolveThemeId(themeId: ThemeId, prefersDark: boolean): Exclude<ThemeId, 'system'> {
  if (themeId === 'system') return prefersDark ? 'dark' : 'light'

  return themeId
}
