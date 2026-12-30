import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { Window } from 'happy-dom'
import { mountApprovals, type ApprovalsOptions, type MountedApprovals } from './index'
import { WIDGET_PROTOCOL } from './protocol'

const ORIGIN = 'https://pushary.test'
const SESSION = { token: 'claims.signature', expiresAt: '2026-12-30T12:10:00.000Z' }

describe('mountApprovals', () => {
  const globals = globalThis as unknown as Record<string, unknown>
  const before = { window: globals.window, document: globals.document, location: globals.location }
  let page: Window
  let mounted: MountedApprovals | null
  let sent: unknown[]

  beforeEach(() => {
    page = new Window({ url: 'https://app.example.com/account', settings: { disableIframePageLoading: true } })
    Object.assign(globals, { window: page, document: page.document, location: page.location })
    mounted = null
    sent = []
  })
  afterEach(async () => {
    mounted?.destroy()
    Object.assign(globals, before)
    await page.happyDOM.close()
  })

  const mount = (options: Partial<ApprovalsOptions> = {}) => {
    const container = document.createElement('div')
    document.body.append(container)
    mounted = mountApprovals(container, { siteId: 'site 1', baseUrl: ORIGIN, getSession: async () => SESSION, ...options })
    const frame = container.querySelector('iframe')
    assert.ok(frame)
    const parent = { postMessage: (message: unknown, origin: string) => sent.push([message, origin]) }
    Object.defineProperty(frame, 'contentWindow', { value: parent })
    const from = (data: object, { origin = ORIGIN, source = parent as unknown } = {}) => {
      const event = new page.Event('message')
      Object.assign(event, { data: { protocol: WIDGET_PROTOCOL, ...data }, origin, source })
      page.dispatchEvent(event)
    }
    return { container, frame, from }
  }
  const settle = () => new Promise(resolve => setImmediate(resolve))

  it('opens the frame of one site, with the look in the address and no session in it', () => {
    const { frame } = mount({ theme: 'dark', accent: '#2a6b6b', radius: 0, locale: 'de' })
    assert.equal(frame.src, `${ORIGIN}/embed/site%201/approvals?locale=de&theme=dark&accent=2a6b6b&radius=0`)
  })

  it('hands the session only to the frame it opened', async () => {
    const { from } = mount()
    from({ type: 'ready' }, { origin: 'https://evil.example' })
    from({ type: 'ready' }, { source: {} })
    await settle()
    assert.deepEqual(sent, [])
    from({ type: 'ready' })
    await settle()
    assert.deepEqual(sent, [[{ protocol: WIDGET_PROTOCOL, type: 'session', ...SESSION }, ORIGIN]])
  })

  it('tells the frame and the page when your server gives no session', async () => {
    const errors: string[] = []
    const { from } = mount({ getSession: async () => { throw new Error('signed out') }, onError: error => errors.push(error.message) })
    from({ type: 'session_needed' })
    await settle()
    assert.deepEqual(errors, ['signed out'])
    assert.deepEqual(sent, [[{ protocol: WIDGET_PROTOCOL, type: 'session_failed' }, ORIGIN]])
  })

  it('reports an answer that is not a session instead of leaving the widget waiting', async () => {
    const errors: string[] = []
    const { from } = mount({ getSession: async () => JSON.parse('{"error":"signed out"}'), onError: error => errors.push(error.message) })
    from({ type: 'ready' })
    await settle()
    assert.match(errors[0] ?? '', /did not return a session/)
    assert.deepEqual(sent, [[{ protocol: WIDGET_PROTOCOL, type: 'session_failed' }, ORIGIN]])
  })

  it('follows the height up to the limit, and restores the page after the picture viewer', () => {
    const { frame, from } = mount({ maxHeight: 400 })
    from({ type: 'resize', height: 320 })
    assert.equal(frame.style.height, '320px')
    from({ type: 'resize', height: 900 })
    assert.equal(frame.style.height, '400px')
    from({ type: 'viewer_open' })
    assert.equal(frame.style.position, 'fixed')
    assert.equal(document.documentElement.style.overflow, 'hidden')
    from({ type: 'resize', height: 250 })
    assert.notEqual(frame.style.height, '250px')
    from({ type: 'viewer_close' })
    assert.equal(frame.style.position, '')
    assert.equal(frame.style.height, '250px')
    assert.equal(document.documentElement.style.overflow, '')
  })

  it('reports counts and answers, then goes quiet and gives the page back once destroyed', () => {
    const seen: unknown[] = []
    const { container, from } = mount({ onOpenCountChange: open => seen.push(open), onAnswered: answer => seen.push(answer) })
    from({ type: 'change', open: 2 })
    from({ type: 'answered', correlationId: 'd-1', outcome: 'denied' })
    from({ type: 'viewer_open' })
    mounted?.destroy()
    from({ type: 'change', open: 1 })
    mounted?.refresh()
    assert.deepEqual(seen, [2, { correlationId: 'd-1', outcome: 'denied' }])
    assert.equal(container.childElementCount, 0)
    assert.equal(document.documentElement.style.overflow, '')
    assert.deepEqual(sent, [])
  })
})
