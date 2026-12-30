import { frameMessageOf, WIDGET_PROTOCOL, type AnswerOutcome, type HostMessage } from './protocol'

export type { AnswerOutcome }

export interface WidgetSession {
  readonly token: string
  readonly expiresAt: string
}

export interface ApprovalsOptions {
  /** Your Pushary site id. The session your server creates returns it as `siteId`. */
  readonly siteId: string
  /** Asks your server for a session for the signed-in customer. Called again before each session ends. */
  readonly getSession: () => Promise<WidgetSession>
  readonly locale?: 'en' | 'de' | 'fr' | 'nl' | 'tr' | 'ar'
  /** Defaults to `light`. `auto` follows the customer's system setting. */
  readonly theme?: 'light' | 'dark' | 'auto'
  /** A six digit hex colour for the main button, such as `#2a6b6b`. */
  readonly accent?: string
  /** Corner size in pixels, 0 to 20. */
  readonly radius?: number
  /** Accessible name of the frame. Defaults to `Approvals`. */
  readonly title?: string
  /** Past this height in pixels the widget scrolls inside itself. */
  readonly maxHeight?: number
  readonly onOpenCountChange?: (open: number) => void
  readonly onAnswered?: (answer: { readonly correlationId: string; readonly outcome: AnswerOutcome }) => void
  readonly onError?: (error: Error) => void
  readonly baseUrl?: string
}

export interface MountedApprovals {
  /** Reads the list again now, for example after your agent opened a question. */
  readonly refresh: () => void
  readonly destroy: () => void
}

const DEFAULT_BASE_URL = 'https://pushary.com'
const FIRST_HEIGHT_PX = 180
const FRAME_READY_WITHIN_MS = 15_000
const TOP_LAYER = '2147483647'

const FULL_SCREEN: Readonly<Record<string, string>> = {
  position: 'fixed', inset: '0', width: '100vw', height: '100dvh', 'max-height': 'none', 'z-index': TOP_LAYER,
}

const frameUrlOf = (options: ApprovalsOptions): URL => {
  const url = new URL(`/embed/${encodeURIComponent(options.siteId)}/approvals`, options.baseUrl ?? DEFAULT_BASE_URL)
  const settings = { locale: options.locale, theme: options.theme, accent: options.accent?.replace(/^#/, ''), radius: options.radius }
  for (const [name, value] of Object.entries(settings)) {
    if (value !== undefined) url.searchParams.set(name, String(value))
  }
  return url
}

const createFrame = (url: URL, title: string): HTMLIFrameElement => {
  const frame = document.createElement('iframe')
  frame.src = url.href
  frame.title = title
  frame.allow = 'fullscreen'
  frame.referrerPolicy = 'strict-origin'
  frame.style.cssText = `display:block;width:100%;height:${FIRST_HEIGHT_PX}px;border:0;background:transparent;color-scheme:normal`
  return frame
}

const isSession = (value: unknown): value is WidgetSession =>
  typeof value === 'object' && value !== null && 'token' in value && typeof value.token === 'string' && 'expiresAt' in value && typeof value.expiresAt === 'string'

const errorOf = (cause: unknown): Error => cause instanceof Error ? cause : new Error(String(cause))

export const mountApprovals = (container: HTMLElement, options: ApprovalsOptions): MountedApprovals => {
  const url = frameUrlOf(options)
  const holder = document.createElement('div')
  const frame = createFrame(url, options.title ?? 'Approvals')
  let height = FIRST_HEIGHT_PX
  let closeViewer: (() => void) | null = null
  let destroyed = false

  const report = (error: Error): void => {
    if (options.onError) options.onError(error)
    else console.error('[pushary widget]', error)
  }
  const send = (message: HostMessage): void => {
    if (!destroyed) frame.contentWindow?.postMessage({ protocol: WIDGET_PROTOCOL, ...message }, url.origin)
  }
  const provideSession = async (): Promise<void> => {
    try {
      const session: unknown = await options.getSession()
      if (!isSession(session)) throw new Error('getSession did not return a session. Check that your server answered with the token and expiresAt it got from Pushary.')
      send({ type: 'session', token: session.token, expiresAt: session.expiresAt })
    } catch (cause) {
      send({ type: 'session_failed' })
      report(errorOf(cause))
    }
  }
  const showHeight = (): void => {
    frame.style.height = `${Math.min(height, options.maxHeight ?? Number.POSITIVE_INFINITY)}px`
  }
  const openViewer = (): void => {
    if (closeViewer) return
    const styleBefore = frame.style.cssText
    const overflowBefore = document.documentElement.style.overflow
    holder.style.height = `${frame.getBoundingClientRect().height}px`
    for (const [property, value] of Object.entries(FULL_SCREEN)) frame.style.setProperty(property, value)
    document.documentElement.style.overflow = 'hidden'
    closeViewer = () => {
      frame.style.cssText = styleBefore
      holder.style.height = ''
      document.documentElement.style.overflow = overflowBefore
      closeViewer = null
      showHeight()
    }
  }

  const readyTimer = setTimeout(
    () => report(new Error(`The approvals frame did not load. Check that this page's address (${location.origin}) is saved in your Pushary settings and that your Content-Security-Policy allows ${url.origin} in frame-src.`)),
    FRAME_READY_WITHIN_MS,
  )

  const listen = (event: MessageEvent<unknown>): void => {
    if (event.origin !== url.origin || event.source !== frame.contentWindow) return
    const message = frameMessageOf(event.data)
    if (message === null) return
    clearTimeout(readyTimer)
    switch (message.type) {
      case 'ready':
      case 'session_needed':
        void provideSession()
        return
      case 'resize':
        height = message.height
        if (!closeViewer) showHeight()
        return
      case 'change':
        options.onOpenCountChange?.(message.open)
        return
      case 'answered':
        options.onAnswered?.({ correlationId: message.correlationId, outcome: message.outcome })
        return
      case 'viewer_open':
        openViewer()
        return
      case 'viewer_close':
        closeViewer?.()
    }
  }

  window.addEventListener('message', listen)
  holder.append(frame)
  container.append(holder)

  return {
    refresh: () => send({ type: 'refresh' }),
    destroy: () => {
      if (destroyed) return
      destroyed = true
      clearTimeout(readyTimer)
      window.removeEventListener('message', listen)
      closeViewer?.()
      holder.remove()
    },
  }
}
