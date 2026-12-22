import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { TranslationResult } from '../../services/translation.types'

const translateWithGoogle = vi.hoisted(() => vi.fn<(text: string, lang: string) => Promise<TranslationResult>>())
vi.mock('../../services/google-translate', () => ({ translateWithGoogle }))
vi.mock('@/features/auth/composables/useAuth', () => ({ useAuth: () => ({ user: { value: null } }) }))

import TranslationPopover from '../TranslationPopover.vue'

let wrapper: VueWrapper

async function open(text: string, context: string | null) {
  wrapper = mount(TranslationPopover, { props: { text, context, position: { x: 200, y: 200, showBelow: true } } })
  await flushPromises()
}

const sentenceButton = () => [...document.querySelectorAll('button')].find((button) => button.textContent?.includes('whole sentence'))

describe('TranslationPopover', () => {
  beforeEach(() => {
    localStorage.setItem('translation_target_lang', 'id')
    translateWithGoogle.mockReset().mockResolvedValue({ translatedText: 'lentera', detectedSourceLang: 'en', provider: 'Google' })
  })

  afterEach(() => {
    wrapper.unmount()
    localStorage.clear()
  })

  it('translates the word, shows its sentence, and translates the sentence on request', async () => {
    await open('lantern', 'The lantern flickered.')
    expect(translateWithGoogle).toHaveBeenLastCalledWith('lantern', 'id')
    expect(document.body.textContent).toContain('The lantern flickered.')

    sentenceButton()!.click()
    await flushPromises()

    expect(translateWithGoogle).toHaveBeenLastCalledWith('The lantern flickered.', 'id')
    expect(sentenceButton()).toBeUndefined()
  })

  it('shows no context for a longer selection', async () => {
    await open('The lantern flickered.', null)
    expect(sentenceButton()).toBeUndefined()
  })
})
