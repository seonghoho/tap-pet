// Prints a fresh key pair for notifications while the game is closed. Run it once and keep it:
// a new pair means everyone has to open the game again before notifications reach them.
import { generateKeyPairSync } from 'node:crypto'

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const { x, y, d } = privateKey.export({ format: 'jwk' })
const point = Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')])

console.log(`NUXT_PUBLIC_PUSH_KEY=${point.toString('base64url')}`)
console.log(`NUXT_PUSH_PRIVATE_KEY=${d}`)
