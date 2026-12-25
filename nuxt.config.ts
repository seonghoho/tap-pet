import { DISGUISE_TITLES } from './constants/titles'

// Absolute origin for share previews (e.g. https://tabpet.app). Crawlers need absolute og:image URLs.
const siteUrl = (process.env.NUXT_PUBLIC_SITE_URL ?? '').replace(/\/$/, '')
// Pictures for link previews need a full address even when the one above is not set. A preview
// deployment shows its own pictures, since new ones are not on the real site yet.
const vercelHost = process.env.VERCEL_ENV === 'preview' ? process.env.VERCEL_URL : process.env.VERCEL_PROJECT_PRODUCTION_URL
const previewOrigin = process.env.VERCEL_ENV === 'preview' && vercelHost ? `https://${vercelHost}` : siteUrl || (vercelHost ? `https://${vercelHost}` : '')
// Tells real visitors from tests in the statistics, even when nobody set it by hand.
const vercelStage = process.env.VERCEL_ENV && (process.env.VERCEL_ENV === 'production' ? 'production' : 'staging')
const description = '탭 한 칸에 사는 작은 친구. 작은 섬에서 함께 살고, 배고프거나 심심하면 탭 아이콘에서 불러요.'

// Bagel Fat One: doughy Korean/Latin display type to match the clay world. Mochiy Pop One covers Japanese.
const fonts = [
  'https://fonts.googleapis.com/css2?family=Bagel+Fat+One&family=Mochiy+Pop+One&display=swap',
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css',
]

const disguises = Object.fromEntries(DISGUISE_TITLES.map(({ id, values }) => [id, values]))

// Runs before the app arrives. Fonts are added by script so a slow font host cannot hold back
// the first picture, the loading screen already shows whoever lives here, and a tab that
// passes for work does so from the start.
const firstPaint = `(function(d){
${JSON.stringify(fonts)}.forEach(function(h){var l=d.createElement('link');l.rel='stylesheet';l.href=h;d.head.appendChild(l)});
var s=(/[?&]pet=(cat|dog|hedgehog|rabbit|penguin|hamster)(&|$)/.exec(location.search)||[])[1]||'cat';
try{var p=JSON.parse(localStorage.getItem('tab-pet:state')),o=p.settings||{};if(/^(cat|dog|hedgehog|rabbit|penguin|hamster)$/.test(p.species))s=p.species;
if(o.titleMode!=='status'){var t=${JSON.stringify(disguises)},n=t[o.disguiseTitleId]||t['project-dashboard'];d.title=(o.customDisguiseTitle||'').trim()||n[localStorage.getItem('tab-pet:locale')]||n[navigator.language.slice(0,2)]||n.en}}catch(e){}
d.documentElement.style.setProperty('--friend','url(/pets/'+s+'.webp)')
})(document)`

// Pictures keep their names when they change, so they are checked again after a day.
const PICTURES = 'public, max-age=86400, stale-while-revalidate=604800'

const LINK_KINDS = ['invite', 'dare', 'island']
const SPECIES = ['cat', 'dog', 'hedgehog', 'rabbit', 'penguin', 'hamster']

export default defineNuxtConfig({
  compatibilityDate: '2025-01-01',
  css: ['~/assets/css/game.css'],
  devtools: { enabled: false },
  experimental: {
    appManifest: false,
    // The page carries its own data; nothing is worth a second request.
    payloadExtraction: false,
  },
  app: {
    head: {
      title: 'Tab Pet',
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: '/app/apple-180.png' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'preconnect', href: 'https://cdn.jsdelivr.net', crossorigin: '' },
      ],
      script: [{ innerHTML: firstPaint, tagPosition: 'head' }],
      meta: [
        { name: 'description', content: description },
        { name: 'theme-color', content: '#7ccbff' },
        { name: 'apple-mobile-web-app-title', content: 'Tab Pet' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Tab Pet' },
        { property: 'og:title', content: 'Tab Pet · 탭 한 칸에 사는 작은 친구' },
        { property: 'og:description', content: description },
        { property: 'og:image', content: `${previewOrigin}/og.png` },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { name: 'twitter:card', content: 'summary_large_image' },
      ],
    },
  },
  // The page is the same for everyone (each pet lives in its browser), so it is made once.
  routeRules: {
    '/': { prerender: true },
    '/ui/**': { headers: { 'cache-control': PICTURES } },
    '/og/**': { headers: { 'cache-control': PICTURES } },
    '/pets/**': { headers: { 'cache-control': PICTURES } },
  },
  nitro: {
    // The addresses friends send each other, each with its own preview picture.
    prerender: { routes: LINK_KINDS.flatMap((kind) => SPECIES.map((species) => `/${kind}/${species}`)) },
    vercel: {
      functions: { maxDuration: 60 },
      // Sends the "come see me" notifications that are due (19:00 in Korea). Vercel's free plan
      // allows one run a day; on a paid plan '0 * * * *' reaches people at their own best time.
      config: {
        version: 3,
        crons: process.env.NUXT_PUBLIC_PUSH_KEY
          ? [{ path: '/api/push/send', schedule: process.env.NUXT_PUSH_SCHEDULE || '0 10 * * *' }]
          : [],
      },
    },
  },
  typescript: {
    strict: true,
  },
  runtimeConfig: {
    // Server-only secrets for purchases. Without them the shop shows "coming soon".
    tossSecretKey: process.env.NUXT_TOSS_SECRET_KEY ?? '',
    purchaseSigningSecret: process.env.NUXT_PURCHASE_SIGNING_SECRET ?? '',
    // Notifications while the game is closed. See docs/07-launch.md.
    pushPrivateKey: process.env.NUXT_PUSH_PRIVATE_KEY ?? '',
    pushContact: process.env.NUXT_PUSH_CONTACT ?? '',
    // All optional: without a key the matching integration stays off. See .env.example.
    public: {
      tossClientKey: process.env.NUXT_PUBLIC_TOSS_CLIENT_KEY ?? '',
      siteUrl,
      previewOrigin,
      appEnv: process.env.NUXT_PUBLIC_APP_ENV || vercelStage || 'development',
      posthogKey: process.env.NUXT_PUBLIC_POSTHOG_KEY ?? '',
      posthogHost: process.env.NUXT_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com',
      feedbackUrl: process.env.NUXT_PUBLIC_FEEDBACK_URL ?? '',
      pushKey: process.env.NUXT_PUBLIC_PUSH_KEY ?? '',
      sentryDsn: process.env.NUXT_PUBLIC_SENTRY_DSN ?? '',
    },
  },
})
