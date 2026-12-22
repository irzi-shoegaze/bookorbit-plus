import { ref } from 'vue'
import { translateWithGoogle } from '../services/google-translate'
import { translateWithAzure } from '../services/azure-translate'
import { SUPPORTED_LANGUAGES, TRANSLATION_CHAR_LIMIT } from '../services/translation.types'
import type { TranslationResult } from '../services/translation.types'

const STORAGE_KEY = 'translation_target_lang'
const DEFAULT_LANG = 'en'

function loadPersistedLang(): string {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored && SUPPORTED_LANGUAGES.some((l) => l.code === stored)) {
      return stored
    }
  } catch {
    // localStorage unavailable (e.g. SSR or private mode)
  }
  return DEFAULT_LANG
}

function persistLang(code: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, code)
  } catch {
    // ignore
  }
}

async function requestTranslation(text: string, lang: string): Promise<TranslationResult | null> {
  try {
    return await translateWithGoogle(text, lang)
  } catch {
    try {
      return await translateWithAzure(text, lang)
    } catch {
      return null
    }
  }
}

export function useTranslation() {
  const targetLang = ref<string>(loadPersistedLang())
  const loading = ref(false)
  const error = ref<string | null>(null)
  const result = ref<TranslationResult | null>(null)
  let latestRequest = 0

  function setTargetLang(code: string): void {
    targetLang.value = code
    persistLang(code)
  }

  async function translate(text: string, lang: string): Promise<void> {
    const trimmed = text.trim()

    if (trimmed.length > TRANSLATION_CHAR_LIMIT) {
      error.value = `Selection is too long. Please select ${TRANSLATION_CHAR_LIMIT} characters or fewer.`
      result.value = null
      return
    }

    if (!trimmed) {
      error.value = 'Nothing to translate.'
      result.value = null
      return
    }

    const request = ++latestRequest
    loading.value = true
    error.value = null
    result.value = null

    const translated = await requestTranslation(trimmed, lang)
    // A newer request, or a reset, owns the state now.
    if (request !== latestRequest) return

    result.value = translated
    if (!translated) error.value = 'Translation failed. Check your connection and try again.'
    loading.value = false
  }

  function reset(): void {
    latestRequest++
    loading.value = false
    error.value = null
    result.value = null
  }

  return {
    supportedLanguages: SUPPORTED_LANGUAGES,
    targetLang,
    loading,
    error,
    result,
    setTargetLang,
    translate,
    reset,
  }
}
