import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { SUPPORTED_LANGUAGES } from '../../services/translation.types'
import TranslationLanguagePicker from '../TranslationLanguagePicker.vue'

let wrapper: VueWrapper | null = null

beforeAll(() => {
  Element.prototype.scrollIntoView ??= vi.fn<() => void>()
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

async function openPicker(modelValue = 'en') {
  wrapper = mount(TranslationLanguagePicker, { props: { modelValue, languages: SUPPORTED_LANGUAGES }, attachTo: document.body })
  await wrapper.get('button').trigger('click')
  await flushPromises()
  return wrapper
}

const optionLabels = () => [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent?.trim())

async function search(text: string) {
  const input = document.querySelector<HTMLInputElement>('input')!
  input.value = text
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}

describe('TranslationLanguagePicker', () => {
  it('lists every target with the selected language first', async () => {
    const picker = await openPicker('id')

    expect(picker.get('button').text()).toBe('Indonesian')
    expect(optionLabels()).toHaveLength(SUPPORTED_LANGUAGES.length)
    expect(optionLabels().slice(0, 2)).toEqual(['Indonesian', 'Afrikaans'])
  })

  it.each([
    ['indo', 'Indonesian'],
    ['zh-tw', 'Chinese (Traditional)'],
  ])('finds a language by typing %s', async (query, label) => {
    await openPicker()
    await search(query)

    expect(optionLabels()).toEqual([label])
  })

  it('says so when nothing matches', async () => {
    await openPicker()
    await search('klingon')

    expect(optionLabels()).toEqual([])
    expect(document.body.textContent).toContain('klingon')
  })

  it('emits the chosen code and closes', async () => {
    const picker = await openPicker()
    await search('indo')
    document.querySelector<HTMLElement>('[role="option"]')!.click()
    await flushPromises()

    expect(picker.emitted('update:modelValue')).toEqual([['id']])
    expect(document.querySelector('[role="option"]')).toBeNull()
  })
})
