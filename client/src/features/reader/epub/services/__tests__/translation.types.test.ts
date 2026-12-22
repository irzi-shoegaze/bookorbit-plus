import { describe, expect, it } from 'vitest'
import { SUPPORTED_LANGUAGES } from '../translation.types'

const codes = SUPPORTED_LANGUAGES.map((language) => language.code)

describe('SUPPORTED_LANGUAGES', () => {
  it('offers Indonesian and the other requested targets', () => {
    expect(codes).toEqual(expect.arrayContaining(['id', 'ms', 'th', 'vi', 'ar', 'hi', 'nl', 'pl', 'tr', 'uk', 'sv']))
  })

  it('keeps every code that could already be saved in a browser', () => {
    expect(codes).toEqual(expect.arrayContaining(['en', 'es', 'fr', 'de', 'zh', 'ja', 'ko', 'ar', 'hi', 'pt']))
  })

  it('lists each language once', () => {
    expect(new Set(codes).size).toBe(codes.length)
    expect(new Set(SUPPORTED_LANGUAGES.map((language) => language.name)).size).toBe(codes.length)
  })
})
