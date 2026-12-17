// Preferências de acessibilidade da interface, guardadas só neste
// navegador: tamanho da fonte, alto contraste, reduzir animações e
// destacar elementos clicáveis.

export const ACCESSIBILITY_STORAGE_KEY = 'match-vagas.accessibility.v1'

export const FONT_SCALE_STEPS = [0.9, 1, 1.1, 1.25]
export const DEFAULT_FONT_SCALE = 1

export function defaultAccessibilityPreferences(systemReducedMotion = false) {
  return {
    fontScale: DEFAULT_FONT_SCALE,
    highContrast: false,
    reduceMotion: Boolean(systemReducedMotion),
    highlightInteractive: false,
    colorblindPalette: false,
    focusMode: false,
  }
}

// Valida o que veio do armazenamento antes de usar: dado antigo, editado à
// mão ou corrompido nunca quebra a interface nem liga uma preferência sem
// querer (só `true` explícito ativa cada opção, e a escala de fonte precisa
// ser um dos degraus conhecidos). `reduceMotion` é a exceção: sem valor
// salvo, respeita a preferência do sistema operacional.
export function parseAccessibilityPreferences(value, systemReducedMotion = false) {
  const defaults = defaultAccessibilityPreferences(systemReducedMotion)
  if (!value || typeof value !== 'object') return defaults
  const fontScale = FONT_SCALE_STEPS.includes(value.fontScale)
    ? value.fontScale
    : defaults.fontScale
  return {
    fontScale,
    highContrast: value.highContrast === true,
    reduceMotion:
      typeof value.reduceMotion === 'boolean'
        ? value.reduceMotion
        : defaults.reduceMotion,
    highlightInteractive: value.highlightInteractive === true,
    colorblindPalette: value.colorblindPalette === true,
    focusMode: value.focusMode === true,
  }
}

// Carregar/salvar nunca lançam erro: sem acesso ao localStorage (modo
// privado, cota cheia), as preferências valem só para a sessão.
export function loadAccessibilityPreferences(
  storage = globalThis.localStorage,
  systemReducedMotion = false,
) {
  try {
    const raw = storage.getItem(ACCESSIBILITY_STORAGE_KEY)
    if (!raw) return defaultAccessibilityPreferences(systemReducedMotion)
    return parseAccessibilityPreferences(JSON.parse(raw), systemReducedMotion)
  } catch {
    return defaultAccessibilityPreferences(systemReducedMotion)
  }
}

export function saveAccessibilityPreferences(
  preferences,
  storage = globalThis.localStorage,
) {
  const normalized = parseAccessibilityPreferences(preferences)
  try {
    storage.setItem(ACCESSIBILITY_STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    // Sem armazenamento as preferências valem só nesta sessão.
  }
  return normalized
}

// Próxima escala ao aumentar (+1) ou diminuir (-1), sem passar dos limites.
export function stepFontScale(current, direction) {
  const index = FONT_SCALE_STEPS.indexOf(current)
  const safeIndex = index === -1 ? FONT_SCALE_STEPS.indexOf(DEFAULT_FONT_SCALE) : index
  const next = Math.min(
    FONT_SCALE_STEPS.length - 1,
    Math.max(0, safeIndex + (direction > 0 ? 1 : -1)),
  )
  return FONT_SCALE_STEPS[next]
}
