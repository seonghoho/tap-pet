// Makes (or refreshes) the PostHog dashboard that answers "where do people stop?".
//   npm run stats:dashboard            needs the two keys below, in .env or the shell
//   npm run stats:dashboard -- --dry   prints the charts without sending anything
// Run it again after changing a chart: charts are matched by name, so nothing doubles.
import { pathToFileURL } from 'node:url'

export const DASHBOARD = 'Tab Pet 한눈에'

const is = (key, value) => ({ key, value, operator: 'exact', type: 'event' })
const step = (name, custom_name, more = {}) => ({ kind: 'EventsNode', event: name.startsWith('$') ? name : `tab_pet_${name}`, custom_name, ...more })
const people = (name, custom_name, ...properties) => step(name, custom_name, { math: 'dau', properties })
// Only the real site: previews and local runs are tagged differently.
const common = (days) => ({ dateRange: { date_from: `-${days}d` }, properties: [is('app_env', 'production')], filterTestAccounts: false })

const funnel = (days, [amount, unit], series) => ({
  kind: 'FunnelsQuery',
  ...common(days),
  series,
  funnelsFilter: { funnelVizType: 'steps', funnelOrderType: 'ordered', funnelWindowInterval: amount, funnelWindowIntervalUnit: unit },
})
const trend = (days, series, trendsFilter = {}) => ({ kind: 'TrendsQuery', ...common(days), interval: 'day', series, trendsFilter: { display: 'ActionsLineGraph', showLegend: series.length > 1, ...trendsFilter } })
const percent = (formula) => ({ formula, aggregationAxisPostfix: '%', decimalPlaces: 1 })

export const CHARTS = [
  {
    name: '1. 하루 이용자',
    description: '게임을 연 사람과 친구를 실제로 돌본 사람. 둘의 차이가 크면 들어와도 할 일이 없다는 뜻입니다.',
    query: trend(30, [people('$pageview', '게임을 연 사람'), people('care_performed', '돌본 사람')]),
  },
  {
    name: '2. 첫 1분',
    description: '처음 온 사람이 10분 안에 어디까지 가는지. 가장 많이 줄어드는 칸부터 고칩니다.',
    query: funnel(14, [10, 'minute'], [
      step('$pageview', '처음 방문', { math: 'first_time_for_user' }),
      step('pet_created', '친구를 고름'),
      step('care_performed', '처음 돌봄'),
      step('welcome_step', '환영 선물 받음', { properties: [is('done', 'gift')] }),
    ]),
  },
  {
    name: '3. 둘째 날',
    description: '친구를 만든 사람 중 이틀 안에 다시 와서 약속한 선물을 연 비율.',
    query: funnel(30, [2, 'day'], [step('pet_created', '친구를 고름'), step('tomorrow_gift_opened', '다음 날 선물을 엶')]),
  },
  {
    name: '4. 7일째까지',
    description: '친구를 만들고 14일 안에 연속 돌봄 3일, 7일 선물까지 간 비율. 최근 2주에 온 사람은 아직 가는 중일 수 있습니다.',
    query: funnel(45, [14, 'day'], [
      step('pet_created', '친구를 고름'),
      step('streak_extended', '이틀 연속', { properties: [is('days', 2)] }),
      step('streak_gift', '3일 선물', { properties: [is('days', 3)] }),
      step('streak_gift', '7일 선물', { properties: [is('days', 7)] }),
    ]),
  },
  {
    name: '5. 다시 오는 사람',
    description: '친구를 만든 날부터 하루 단위로, 그날 돌보러 온 비율. Day 1과 Day 7을 봅니다.',
    query: {
      kind: 'RetentionQuery',
      ...common(30),
      retentionFilter: {
        period: 'Day',
        totalIntervals: 15,
        retentionType: 'retention_first_time',
        retentionReference: 'total',
        targetEntity: { id: 'tab_pet_pet_created', name: 'tab_pet_pet_created', type: 'events' },
        returningEntity: { id: 'tab_pet_care_performed', name: 'tab_pet_care_performed', type: 'events' },
      },
    },
  },
  {
    name: '6. 친구가 친구를 부르는지',
    description: '무언가를 보낸 사람과, 초대 링크로 와서 친구를 만든 사람.',
    query: trend(30, [
      people('share_card_created', '카드를 보낸 사람'),
      people('island_shared', '섬 링크를 보낸 사람'),
      people('pet_created', '초대로 시작한 사람', is('source', 'invite')),
    ]),
  },
  {
    name: '7. 돌봄 횟수가 모자란 사람',
    description: '돌본 사람 중 남은 횟수가 0이 된 사람의 비율. 30%를 넘으면 횟수를 늘립니다.',
    query: trend(30, [people('care_limit_reached', '횟수를 다 씀'), people('care_performed', '돌본 사람')], percent('A / B * 100')),
  },
  {
    name: '8. 미니게임을 한 사람',
    description: '돌본 사람 수와 견준 게임을 한 사람의 비율.',
    query: trend(30, [people('game_started', '게임을 한 사람'), people('care_performed', '돌본 사람')], percent('A / B * 100')),
  },
  {
    name: '9. 구매',
    description: '꾸미기를 연 사람이 하루 안에 결제까지 간 비율. 결제 키를 넣기 전에는 비어 있습니다.',
    query: funnel(30, [1, 'day'], [step('shop_viewed', '꾸미기를 엶'), step('checkout_started', '결제창을 엶'), step('purchase_completed', '구매함')]),
  },
  {
    name: '10. 휴대폰에서 느린 사람',
    description: '속도를 잰 휴대폰 이용자 중 초당 28장을 못 넘긴 사람의 비율. 10%를 넘으면 휴대폰 화질과 섬의 친구 수를 줄입니다.',
    query: trend(30, [
      people('speed_measured', '느린 사람', is('device', 'phone'), { key: 'fps', value: 28, operator: 'lt', type: 'event' }),
      people('speed_measured', '속도를 잰 사람', is('device', 'phone')),
    ], percent('A / B * 100')),
  },
  {
    name: '11. 휴대폰이 따뜻해지면',
    description: '휴대폰의 초당 장면 수(가운데 값). 처음과 3분 뒤의 차이가 크면 기기가 뜨거워져 느려진다는 뜻입니다.',
    query: trend(30, ['start', 'later'].map((moment) => step('speed_measured', moment === 'start' ? '처음' : '3분 뒤', {
      math: 'median',
      math_property: 'fps',
      properties: [is('device', 'phone'), is('moment', moment)],
    }))),
  },
]

export async function makeDashboard({ key, project, host = 'https://us.posthog.com', fetch = globalThis.fetch, log = console.log }) {
  const base = `${host.replace(/\/$/, '')}/api/projects/${encodeURIComponent(project)}`
  const call = async (method, path, body) => {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    if (!response.ok) throw new Error(`PostHog ${response.status} (${method} ${path}): ${(await response.text()).slice(0, 300)}`)

    return response.json()
  }

  const { results } = await call('GET', `/dashboards/?search=${encodeURIComponent(DASHBOARD)}&limit=100`)
  const known = results.find(({ name, deleted }) => name === DASHBOARD && !deleted)
  const { id } = known ?? await call('POST', '/dashboards/', { name: DASHBOARD, description: '어디서 그만두는지 위에서부터 봅니다. docs/11-stats.md', pinned: true })
  const { tiles = [] } = known ? await call('GET', `/dashboards/${id}/`) : {}
  const existing = new Map(tiles.flatMap((tile) => (tile?.insight ? [[tile.insight.name, tile.insight]] : [])))

  for (const { name, description, query } of CHARTS) {
    const chart = { name, description, query: { kind: 'InsightVizNode', source: query } }
    const found = existing.get(name)
    if (found) {
      const insight = found.id ?? (await call('GET', `/insights/?short_id=${found.short_id}`)).results[0].id
      await call('PATCH', `/insights/${insight}/`, chart)
    } else {
      const made = await call('POST', '/insights/', { ...chart, favorited: false })
      await call('PATCH', `/insights/${made.id}/`, { dashboards: [id] })
    }
    log(`${found ? '고침' : '만듦'}  ${name}`)
  }

  return `${host.replace(/\/$/, '')}/project/${project}/dashboard/${id}`
}

async function main() {
  if (process.argv.includes('--dry')) return console.log(JSON.stringify(CHARTS, null, 2))
  const { POSTHOG_PERSONAL_API_KEY: key, POSTHOG_PROJECT_ID: project, NUXT_PUBLIC_POSTHOG_HOST: ingest } = process.env
  if (!key || !project) {
    console.error('POSTHOG_PERSONAL_API_KEY와 POSTHOG_PROJECT_ID가 필요합니다. 만드는 방법: docs/11-stats.md')
    process.exitCode = 1
    return
  }
  // Events go to us.i.posthog.com; dashboards live on us.posthog.com.
  const url = await makeDashboard({ key, project, host: ingest?.replace('.i.posthog.com', '.posthog.com') || undefined })
  console.log(`\n대시보드: ${url}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
}
