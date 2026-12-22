import { ref } from 'vue'
import { isPublicDemo } from '@/composables/usePublicDemo'
import { useAuth } from '@/features/auth/composables/useAuth'
import { api } from '@/lib/api'
import { translateWithGoogle } from '../services/google-translate'
import { translateWithAzure } from '../services/azure-translate'
import { SUPPORTED_LANGUAGES, TRANSLATION_CHAR_LIMIT } from '../services/translation.types'
import type { TranslationResult } from '../services/translation.types'

const STORAGE_KEY = 'translation_target_lang'
const DEFAULT_LANG = 'en'

function isSupportedLanguage(code: string | null | undefined): code is string {
  return SUPPORTED_LANGUAGES.some((language) => language.code === code)
}

/** The account's choice follows the reader between devices; the browser's copy covers a failed save. */
function loadPersistedLang(): string {
  const saved = useAuth().user.value?.settings?.translationTargetLanguage
  if (isSupportedLanguage(saved)) return saved

  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (isSupportedLanguage(stored)) return stored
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
  void saveLangToAccount(code)
}

async function saveLangToAccount(code: string): Promise<void> {
  const { user } = useAuth()
  if (!user.value || isPublicDemo()) return

  user.value = { ...user.value, settings: { ...user.value.settings, translationTargetLanguage: code } }
  try {
    await api('/api/v1/users/me/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: { translationTargetLanguage: code } }),
    })
  } catch {
    // This browser still has the choice.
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
    // Line breaks in the book's markup would make the provider translate each line as its own sentence.
    const trimmed = text.replace(/\s+/g, ' ').trim()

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
