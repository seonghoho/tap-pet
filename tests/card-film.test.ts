import { describe, expect, it } from 'vitest'
import { filmExtension, pickFilmType } from '~/utils/petCardFilm'

describe('card film', () => {
  it('prefers MP4, which chat apps can play', () => {
    expect(pickFilmType(() => true)).toContain('video/mp4')
    expect(pickFilmType((type) => type.startsWith('video/webm'))).toBe('video/webm;codecs=vp9')
  })

  it('has no film where nothing can be recorded', () => {
    expect(pickFilmType(() => false)).toBeNull()
  })

  it('names the file after what is inside', () => {
    expect(filmExtension('video/mp4')).toBe('mp4')
    expect(filmExtension('video/webm')).toBe('webm')
  })
})
