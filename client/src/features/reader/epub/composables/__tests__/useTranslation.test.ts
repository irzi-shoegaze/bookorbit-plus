import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TranslationResult } from '../../services/translation.types'

vi.mock('../../services/google-translate', () => ({
  translateWithGoogle: vi.fn<(text: string, targetLang: string) => Promise<TranslationResult>>(),
  GoogleTranslateError: class GoogleTranslateError extends Error {
    constructor(msg: string) {
      super(msg)
      this.name = 'GoogleTranslateError'
    }
  },
}))

vi.mock('../../services/azure-translate', () => ({
  translateWithAzure: vi.fn<(text: string, targetLang: string) => Promise<TranslationResult>>(),
  resetTokenCache: vi.fn<() => void>(),
  AzureTranslateError: class AzureTranslateError extends Error {
    constructor(msg: string) {
      super(msg)
      this.name = 'AzureTranslateError'
    }
  },
}))

const account = vi.hoisted(() => ({
  user: { value: null as { id: number; publicDemo?: boolean; settings: Record<string, unknown> } | null },
  api: vi.fn<(url: string, init?: RequestInit) => Promise<{ ok: boolean }>>(),
}))

vi.mock('@/features/auth/composables/useAuth', () => ({ useAuth: () => ({ user: account.user }) }))
vi.mock('@/lib/api', () => ({ api: account.api }))

import { translateWithGoogle } from '../../services/google-translate'
import { translateWithAzure } from '../../services/azure-translate'
import { SUPPORTED_LANGUAGES, TRANSLATION_CHAR_LIMIT } from '../../services/translation.types'

const mockGoogle = vi.mocked(translateWithGoogle)
const mockAzure = vi.mocked(translateWithAzure)

const GOOGLE_SUCCESS: TranslationResult = { translatedText: 'Bonjour', detectedSourceLang: 'en', provider: 'Google' }
const AZURE_SUCCESS: TranslationResult = { translatedText: 'Salut', detectedSourceLang: 'en', provider: 'Azure' }

async function loadComposable() {
  const mod = await import('../useTranslation')
  return mod.useTranslation()
}

function makeLocalStorageMock(getItemImpl: (() => string | null) | (string | null) = null, setItemImpl?: () => void): Storage {
  const getItem =
    typeof getItemImpl === 'function'
      ? vi.fn<(key: string) => string | null>().mockImplementation(getItemImpl)
      : vi.fn<(key: string) => string | null>().mockReturnValue(getItemImpl)

  const setItem = setItemImpl
    ? vi.fn<(key: string, value: string) => void>().mockImplementation(setItemImpl)
    : vi.fn<(key: string, value: string) => void>()

  return { getItem, setItem, removeItem: vi.fn<(key: string) => void>() } as unknown as Storage
}

describe('useTranslation', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', makeLocalStorageMock())
    mockGoogle.mockReset()
    mockAzure.mockReset()
    account.user.value = null
    account.api.mockReset().mockResolvedValue({ ok: true })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  // -------------------------------------------------------------------------
  // Initial state
  // -------------------------------------------------------------------------

  it('starts with loading=false, error=null, result=null', async () => {
    const { loading, error, result } = await loadComposable()
    expect(loading.value).toBe(false)
    expect(error.value).toBeNull()
    expect(result.value).toBeNull()
  })

  it('exposes supportedLanguages matching the types constant', async () => {
    const { supportedLanguages } = await loadComposable()
    expect(supportedLanguages).toStrictEqual(SUPPORTED_LANGUAGES)
  })

  // -------------------------------------------------------------------------
  // Language persistence
  // -------------------------------------------------------------------------

  it('defaults to "en" when localStorage has no stored value', async () => {
    const { targetLang } = await loadComposable()
    expect(targetLang.value).toBe('en')
  })

  it('reads persisted lang from localStorage on init', async () => {
    vi.stubGlobal('localStorage', makeLocalStorageMock('fr'))
    const { targetLang } = await loadComposable()
    expect(targetLang.value).toBe('fr')
  })

  it('falls back to "en" when localStorage returns an unsupported lang code', async () => {
    vi.stubGlobal('localStorage', makeLocalStorageMock('xx'))
    const { targetLang } = await loadComposable()
    expect(targetLang.value).toBe('en')
  })

  it('falls back to "en" when localStorage.getItem throws', async () => {
    vi.stubGlobal(
      'localStorage',
      makeLocalStorageMock(() => {
        throw new Error('unavailable')
      }),
    )
    const { targetLang } = await loadComposable()
    expect(targetLang.value).toBe('en')
  })

  it('setTargetLang updates targetLang and persists to localStorage', async () => {
    const setItemMock = vi.fn<(key: string, value: string) => void>()
    vi.stubGlobal('localStorage', {
      getItem: vi.fn<(key: string) => string | null>().mockReturnValue(null),
      setItem: setItemMock,
      removeItem: vi.fn<(key: string) => void>(),
    } as unknown as Storage)
    const { targetLang, setTargetLang } = await loadComposable()
    setTargetLang('ja')
    expect(targetLang.value).toBe('ja')
    expect(setItemMock).toHaveBeenCalledWith('translation_target_lang', 'ja')
  })

  it('setTargetLang does not throw when localStorage.setItem throws', async () => {
    vi.stubGlobal(
      'localStorage',
      makeLocalStorageMock(null, () => {
        throw new Error('quota exceeded')
      }),
    )
    const { setTargetLang } = await loadComposable()
    expect(() => setTargetLang('de')).not.toThrow()
  })

  it('prefers the language saved on the account over the one in this browser', async () => {
    vi.stubGlobal('localStorage', makeLocalStorageMock('fr'))
    account.user.value = { id: 7, settings: { translationTargetLanguage: 'id' } }
    const { targetLang } = await loadComposable()
    expect(targetLang.value).toBe('id')
  })

  it('uses this browser when the account has no language or an unknown one', async () => {
    vi.stubGlobal('localStorage', makeLocalStorageMock('fr'))
    account.user.value = { id: 7, settings: { translationTargetLanguage: 'xx' } }
    const { targetLang } = await loadComposable()
    expect(targetLang.value).toBe('fr')
  })

  it('saves only its own key to the account and restores it the next time a panel opens', async () => {
    account.user.value = { id: 7, settings: { cawpileRatings: true } }
    const { setTargetLang } = await loadComposable()
    setTargetLang('id')

    expect(account.api).toHaveBeenCalledWith('/api/v1/users/me/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: { translationTargetLanguage: 'id' } }),
    })
    expect(account.user.value?.settings).toEqual({ cawpileRatings: true, translationTargetLanguage: 'id' })
    expect((await loadComposable()).targetLang.value).toBe('id')
  })

  it.each([null, { id: 7, publicDemo: true, settings: {} }])('does not write to the server without a personal account', async (user) => {
    account.user.value = user
    const { setTargetLang } = await loadComposable()
    setTargetLang('id')
    expect(account.api).not.toHaveBeenCalled()
  })

  // -------------------------------------------------------------------------
  // Character limit
  // -------------------------------------------------------------------------

  it('sets error and skips API calls when text exceeds limit', async () => {
    const { translate, error, result, loading } = await loadComposable()
    const longText = 'a'.repeat(TRANSLATION_CHAR_LIMIT + 1)
    await translate(longText, 'fr')
    expect(error.value).toMatch(/too long/i)
    expect(result.value).toBeNull()
    expect(loading.value).toBe(false)
    expect(mockGoogle).not.toHaveBeenCalled()
    expect(mockAzure).not.toHaveBeenCalled()
  })

  it('accepts text exactly at the character limit', async () => {
    mockGoogle.mockResolvedValueOnce(GOOGLE_SUCCESS)
    const { translate, error } = await loadComposable()
    const exactText = 'a'.repeat(TRANSLATION_CHAR_LIMIT)
    await translate(exactText, 'fr')
    expect(error.value).toBeNull()
    expect(mockGoogle).toHaveBeenCalled()
  })

  it('sets error when trimmed text is empty', async () => {
    const { translate, error } = await loadComposable()
    await translate('   ', 'fr')
    expect(error.value).toMatch(/nothing to translate/i)
    expect(mockGoogle).not.toHaveBeenCalled()
  })

  // -------------------------------------------------------------------------
  // Google success path
  // -------------------------------------------------------------------------

  it('returns Google result on success', async () => {
    mockGoogle.mockResolvedValueOnce(GOOGLE_SUCCESS)
    const { translate, result, loading, error } = await loadComposable()
    await translate('Hello', 'fr')
    expect(result.value).toEqual(GOOGLE_SUCCESS)
    expect(error.value).toBeNull()
    expect(loading.value).toBe(false)
  })

  it('sets loading=true during translation then false after', async () => {
    const states: boolean[] = []
    let resolve!: (r: typeof GOOGLE_SUCCESS) => void
    mockGoogle.mockReturnValueOnce(
      new Promise((res) => {
        resolve = res
      }),
    )
    const { translate, loading } = await loadComposable()
    const translatePromise = translate('Hello', 'fr')
    states.push(loading.value)
    resolve(GOOGLE_SUCCESS)
    await translatePromise
    states.push(loading.value)
    expect(states).toEqual([true, false])
  })

  it('trims whitespace from input before calling APIs', async () => {
    mockGoogle.mockResolvedValueOnce(GOOGLE_SUCCESS)
    const { translate } = await loadComposable()
    await translate('  Hello  ', 'fr')
    expect(mockGoogle).toHaveBeenCalledWith('Hello', 'fr')
  })

  it('joins lines that the book markup breaks mid-sentence', async () => {
    mockGoogle.mockResolvedValueOnce(GOOGLE_SUCCESS)
    const { translate } = await loadComposable()
    await translate('I was duly attached\n  to the Fifth', 'fr')
    expect(mockGoogle).toHaveBeenCalledWith('I was duly attached to the Fifth', 'fr')
  })

  // -------------------------------------------------------------------------
  // Azure fallback
  // -------------------------------------------------------------------------

  it('falls back to Azure when Google throws', async () => {
    mockGoogle.mockRejectedValueOnce(new Error('google fail'))
    mockAzure.mockResolvedValueOnce(AZURE_SUCCESS)
    const { translate, result, error } = await loadComposable()
    await translate('Hello', 'fr')
    expect(result.value).toEqual(AZURE_SUCCESS)
    expect(error.value).toBeNull()
    expect(mockAzure).toHaveBeenCalledWith('Hello', 'fr')
  })

  it('sets error when both Google and Azure throw', async () => {
    mockGoogle.mockRejectedValueOnce(new Error('google fail'))
    mockAzure.mockRejectedValueOnce(new Error('azure fail'))
    const { translate, result, error, loading } = await loadComposable()
    await translate('Hello', 'fr')
    expect(result.value).toBeNull()
    expect(error.value).toMatch(/translation failed/i)
    expect(loading.value).toBe(false)
  })

  // -------------------------------------------------------------------------
  // reset()
  // -------------------------------------------------------------------------

  it('reset() clears result, error, and loading state', async () => {
    mockGoogle.mockResolvedValueOnce(GOOGLE_SUCCESS)
    const { translate, reset, result, error, loading } = await loadComposable()
    await translate('Hello', 'fr')
    expect(result.value).not.toBeNull()
    reset()
    expect(result.value).toBeNull()
    expect(error.value).toBeNull()
    expect(loading.value).toBe(false)
  })

  // -------------------------------------------------------------------------
  // Overlapping requests
  // -------------------------------------------------------------------------

  it('ignores an earlier translation that resolves after a newer one', async () => {
    let resolveFirst!: (r: TranslationResult) => void
    mockGoogle.mockReturnValueOnce(new Promise((res) => (resolveFirst = res)))
    mockGoogle.mockResolvedValueOnce({ translatedText: 'Halo', detectedSourceLang: 'en', provider: 'Google' })
    const { translate, result, loading } = await loadComposable()

    const first = translate('Hello', 'fr')
    await translate('Hello', 'de')
    resolveFirst(GOOGLE_SUCCESS)
    await first

    expect(result.value?.translatedText).toBe('Halo')
    expect(loading.value).toBe(false)
  })

  it('drops a pending translation after reset()', async () => {
    let resolve!: (r: TranslationResult) => void
    mockGoogle.mockReturnValueOnce(new Promise((res) => (resolve = res)))
    const { translate, reset, result } = await loadComposable()

    const pending = translate('Hello', 'fr')
    reset()
    resolve(GOOGLE_SUCCESS)
    await pending

    expect(result.value).toBeNull()
  })

  // -------------------------------------------------------------------------
  // Subsequent calls clear previous state
  // -------------------------------------------------------------------------

  it('clears previous result and error at the start of a new translate call', async () => {
    mockGoogle.mockRejectedValueOnce(new Error('fail'))
    mockAzure.mockRejectedValueOnce(new Error('fail'))
    const { translate, error, result } = await loadComposable()
    await translate('Hello', 'fr')
    expect(error.value).not.toBeNull()

    mockGoogle.mockResolvedValueOnce(GOOGLE_SUCCESS)
    await translate('World', 'es')
    expect(error.value).toBeNull()
    expect(result.value).toEqual(GOOGLE_SUCCESS)
  })
})
