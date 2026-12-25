import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildChallengeUrl, buildIslandUrl, buildShareUrl, readChallenge, readInviteSpecies, readIsland, readLinkPath, LINK_KINDS, shareHost, withoutChallenge } from '~/utils/shareLink'

describe('share link', () => {
  it('builds an invite url that round-trips the species', () => {
    const url = buildShareUrl('https://tap-pet.seonghoho.com', 'hamster')

    expect(url.startsWith('https://tap-pet.seonghoho.com/invite/hamster?')).toBe(true)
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
    const url = new URL(buildChallengeUrl('https://tap-pet.seonghoho.com', 'cat', { game: 'snack', seed: 42, score: 300, name: '콩이 & 친구' }))

    // The name stays behind the #, which browsers never send to a server.
    expect(url.search).not.toContain('by=')
    const name = new URLSearchParams(url.hash.slice(1)).get('by')!
    expect(readChallenge(url.search, name)).toEqual({ game: 'snack', seed: 42, score: 300, name: '콩이 & 친구' })
    expect(readInviteSpecies(url.search)).toBe('cat')
    expect(readChallenge(new URL(withoutChallenge(url.href), url).search)).toBeNull()
  })

  it('says which game the dare is for', () => {
    const url = new URL(buildChallengeUrl('https://tap-pet.seonghoho.com', 'cat', { game: 'rope', seed: 42, score: 300, name: 'x' }))

    expect(url.searchParams.get('challenge')).toBe('r42.300')
    expect(readChallenge(url.search)).toMatchObject({ game: 'rope', seed: 42, score: 300 })
    const song = new URL(buildChallengeUrl('https://tap-pet.seonghoho.com', 'cat', { game: 'song', seed: 42, score: 300, name: 'x' }))
    expect(readChallenge(song.search)).toMatchObject({ game: 'song', seed: 42, score: 300 })
    expect(readChallenge('?challenge=s42.976')).toBeNull()
    expect(readChallenge('?ref=share&challenge=r42.99999')).toBeNull()
  })

  it('does not believe tampered challenges', () => {
    const read = (challenge: string, by = 'x') => readChallenge(`?ref=share&${new URLSearchParams({ challenge })}`, by)

    for (const bad of ['', '42', '0.100', '42.0', '42.99999', '42.-5', '1e3.10', '42.1.2']) expect(read(bad), bad).toBeNull()
    expect(readChallenge('?challenge=42.100')).toBeNull()
    expect(read('42.100', 'a\u202E\nb'.padEnd(40, '!'))!.name).toHaveLength(12)
    expect(read('42.100', '\u202E')!.name).toBe('')
  })

  it('carries a whole island, with the name kept from servers', () => {
    const island = { species: 'dog', name: '몽이 & 콩이', level: 12, outfit: 'santa-hat', placed: { yard: 'yard-tree', season: 'season-snow' }, mates: [{ species: 'cat', outfit: null }, { species: 'rabbit', outfit: 'flower-crown' }], topLevel: 14 } as const
    const url = new URL(buildIslandUrl('https://tap-pet.seonghoho.com', island))

    expect(decodeURIComponent(url.search)).not.toContain('몽이')
    expect(readIsland(url.search, new URLSearchParams(url.hash.slice(1)).get('by')!)).toEqual(island)
    expect(readInviteSpecies(url.search)).toBe('dog')
    expect(readChallenge(url.search)).toBeNull()
    expect(readIsland(new URL(withoutChallenge(url.href), url).search)).toBeNull()
  })

  it('keeps what it can of an edited or outdated island link', () => {
    const read = (island: string, pet = 'cat') => readIsland(`?${new URLSearchParams({ ref: 'share', pet, island })}`)

    for (const bad of ['', '0', '-1.', 'x.gat', '1e3', '1000']) expect(read(bad), bad).toBeNull()
    expect(read('5', 'dragon')).toBeNull()
    expect(read('5.crown.yard-castle.yard-tent.<b>')).toEqual({ species: 'cat', name: '', level: 5, outfit: null, placed: { yard: 'yard-tent' }, mates: [], topLevel: 5 })
  })

  it('lets only friends who can live there onto a visited island', () => {
    const read = (household: string) => readIsland(`?${new URLSearchParams({ ref: 'share', pet: 'cat', island: '5', with: household })}`)!

    expect(read('9.dog-crown.cat.dragon.dog.penguin-santa-hat')).toMatchObject({ topLevel: 9, mates: [{ species: 'dog', outfit: null }, { species: 'penguin', outfit: 'santa-hat' }] })
    // The best of the house is never below the friend who is out, nor made up.
    expect(read('2.dog').topLevel).toBe(5)
    expect(read('9999.dog').topLevel).toBe(5)
    expect(read('50')).toMatchObject({ topLevel: 5, mates: [] })
  })

  it('gives every kind of link an address with its own preview picture', () => {
    const origin = 'https://tap-pet.seonghoho.com'
    expect(new URL(buildChallengeUrl(origin, 'cat', { game: 'snack', seed: 42, score: 300, name: 'x' })).pathname).toBe('/dare/cat')
    expect(new URL(buildIslandUrl(origin, { species: 'dog', name: 'x', level: 1, outfit: null, placed: {}, mates: [], topLevel: 1 })).pathname).toBe('/island/dog')
    // Previews are made at build time, from lists the config has to repeat.
    const config = readFileSync('nuxt.config.ts', 'utf8')
    for (const kind of LINK_KINDS) {
      expect(config).toContain(`'${kind}'`)
      for (const species of ['cat', 'dog', 'hedgehog', 'rabbit', 'penguin', 'hamster']) {
        expect(config).toContain(`'${species}'`)
        expect(readLinkPath(`/${kind}/${species}`)).toEqual({ kind, species })
        expect(existsSync(`public/og/${kind}-${species}.jpg`), `${kind} ${species}`).toBe(true)
      }
    }
    expect(readLinkPath('/island/cat/')).toEqual({ kind: 'island', species: 'cat' })
    for (const other of ['/', '/island', '/island/dragon', '/island/cat/x', '/api/cat']) expect(readLinkPath(other), other).toBeNull()
  })
})
