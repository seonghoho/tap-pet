import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CHARTS, DASHBOARD, makeDashboard } from '../tools/stats-dashboard.mjs'

type Node = { event?: string, id?: string, properties?: { key: string, value: unknown }[] }
type Chart = { name: string, query: { properties: unknown[], series?: Node[], retentionFilter?: { targetEntity: Node, returningEntity: Node } } }
const charts = CHARTS as Chart[]
const nodes = charts.flatMap(({ query }) => query.series ?? [query.retentionFilter!.targetEntity, query.retentionFilter!.returningEntity])
// The event map is a type, so its source is read instead.
const source = readFileSync('composables/useAnalytics.ts', 'utf8')

// A small stand-in for PostHog that keeps what it is sent.
function fakePostHog() {
  const dashboards: { id: number, name: string }[] = []
  const insights: { id: number, name: string, short_id: string, dashboards?: number[], query?: unknown }[] = []
  const fetch: typeof globalThis.fetch = async (url, init) => {
    const { method, headers, body } = init as { method: string, headers: Record<string, string>, body?: string }
    expect(headers.authorization).toBe('Bearer phx_test')
    const path = new URL(String(url)).pathname.replace('/api/projects/7', '')
    const id = Number(path.split('/')[2])
    const sent = body ? JSON.parse(body) : {}
    const answer = () => {
      if (path === '/dashboards/' && method === 'GET') return { results: dashboards }
      if (path === '/dashboards/') return dashboards[dashboards.push({ id: 1, ...sent }) - 1]
      if (path.startsWith('/dashboards/')) return { tiles: insights.filter((it) => it.dashboards?.includes(id)).map((insight) => ({ insight })) }
      if (path === '/insights/') return insights[insights.push({ id: insights.length + 10, short_id: `s${insights.length}`, ...sent }) - 1]
      return Object.assign(insights.find((it) => it.id === id)!, sent)
    }

    return new Response(JSON.stringify(answer()))
  }

  return { dashboards, insights, fetch }
}

describe('stats dashboard', () => {
  it('only asks for events and properties the game sends', () => {
    for (const { event, id, properties = [] } of nodes) {
      const name = (event ?? id)!
      if (name === '$pageview') continue
      const start = source.indexOf(`\n  ${name.replace('tab_pet_', '')}: `)
      expect(start, name).toBeGreaterThan(0)
      const shape = source.slice(start, source.indexOf('\n  }', start))
      for (const { key } of properties) expect(shape, `${name}.${key}`).toContain(`${key}: `)
    }
  })

  it('has no property that would hide the name of its event', () => {
    expect(source.slice(source.indexOf('AnalyticsEvents = {'), source.indexOf('AnalyticsEventName'))).not.toMatch(/\bevent: /)
  })

  it('counts only the real site', () => {
    for (const { query } of charts) expect(query.properties).toContainEqual({ key: 'app_env', value: 'production', operator: 'exact', type: 'event' })
  })

  it('makes every chart once, and only refreshes them when run again', async () => {
    const posthog = fakePostHog()
    const run = () => makeDashboard({ key: 'phx_test', project: '7', fetch: posthog.fetch, log: () => {} })
    expect(await run()).toBe('https://us.posthog.com/project/7/dashboard/1')
    posthog.insights[0]!.query = 'changed by hand'
    await run()

    expect(posthog.dashboards.map(({ name }) => name)).toEqual([DASHBOARD])
    expect(posthog.insights.map(({ name }) => name)).toEqual(charts.map(({ name }) => name))
    expect(posthog.insights.every(({ dashboards }) => dashboards?.[0] === 1)).toBe(true)
    expect(posthog.insights[0]!.query).toEqual({ kind: 'InsightVizNode', source: charts[0]!.query })
  })

  it('says what went wrong', async () => {
    const fetch = async () => new Response('{"detail":"missing scope"}', { status: 403 })
    await expect(makeDashboard({ key: 'x', project: '7', fetch })).rejects.toThrow(/403.*missing scope/)
  })
})
