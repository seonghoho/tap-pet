import { describe, expect, it } from 'vitest'
import { buildChallengeUrl, buildShareUrl, readChallenge, readInviteSpecies, shareHost, withoutChallenge } from '~/utils/shareLink'

describe('share link', () => {
  it('builds an invite url that round-trips the species', () => {
    const url = buildShareUrl('https://tap-pet.seonghoho.com', 'hamster')

    expect(url.startsWith('https://tap-pet.seonghoho.com/?')).toBe(true)
    expect(url).toContain('utm_source=friend_card')
    expect(readInviteSpecies(new URL(url).search)).toBe('hamster')
  })

  it('ignores visits that are not invites or name an unknown pet', () => {
    expect(readInviteSpecies('')).toBeNull()
    expect(readInviteSpecies('?pet=cat')).toBeNull()
    expect(readInviteSpecies('?ref=share&pet=dragon')).toBeNull()
  })

  it('shows only the host on the card', () => {
    expect(shareHost('https://tap-pet.seonghoho.com')).toBe('tap-pet.seonghoho.com')
    expect(shareHost('not a url')).toBe('')
  })

  it('carries a challenge and still works as an invite', () => {
    const url = new URL(buildChallengeUrl('https://tap-pet.seonghoho.com', 'cat', { seed: 42, score: 300, name: '콩이 & 친구' }))

    // The name stays behind the #, which browsers never send to a server.
    expect(url.search).not.toContain('by=')
    const name = new URLSearchParams(url.hash.slice(1)).get('by')!
    expect(readChallenge(url.search, name)).toEqual({ seed: 42, score: 300, name: '콩이 & 친구' })
    expect(readInviteSpecies(url.search)).toBe('cat')
    expect(readChallenge(new URL(withoutChallenge(url.href), url).search)).toBeNull()
  })

  it('does not believe tampered challenges', () => {
    const read = (challenge: string, by = 'x') => readChallenge(`?ref=share&${new URLSearchParams({ challenge })}`, by)

    for (const bad of ['', '42', '0.100', '42.0', '42.99999', '42.-5', '1e3.10', '42.1.2']) expect(read(bad), bad).toBeNull()
    expect(readChallenge('?challenge=42.100')).toBeNull()
    expect(read('42.100', 'a\u202E\nb'.padEnd(40, '!'))!.name).toHaveLength(12)
    expect(read('42.100', '\u202E')!.name).toBe('')
  })
})
