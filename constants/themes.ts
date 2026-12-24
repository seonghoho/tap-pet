import type { ThemeId } from '~/types/pet'

export const DEFAULT_THEME_ID: ThemeId = 'system'

// Day and night. Their colours live in assets/css/game.css and game/stage.ts.
export const THEME_IDS: readonly ThemeId[] = ['system', 'light', 'dark']
