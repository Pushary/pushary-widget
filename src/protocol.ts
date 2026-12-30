export const WIDGET_PROTOCOL = 'pushary-widget/1'

export type AnswerOutcome = 'approved' | 'denied' | 'answered'

export type FrameMessage =
  | { readonly type: 'ready' }
  | { readonly type: 'session_needed' }
  | { readonly type: 'resize'; readonly height: number }
  | { readonly type: 'change'; readonly open: number }
  | { readonly type: 'answered'; readonly correlationId: string; readonly outcome: AnswerOutcome }
  | { readonly type: 'viewer_open' }
  | { readonly type: 'viewer_close' }

export type HostMessage =
  | { readonly type: 'session'; readonly token: string; readonly expiresAt: string }
  | { readonly type: 'session_failed' }
  | { readonly type: 'refresh' }

const OUTCOMES: readonly AnswerOutcome[] = ['approved', 'denied', 'answered']

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

export const frameMessageOf = (data: unknown): FrameMessage | null => {
  if (!isRecord(data) || data.protocol !== WIDGET_PROTOCOL) return null
  switch (data.type) {
    case 'ready':
    case 'session_needed':
    case 'viewer_open':
    case 'viewer_close':
      return { type: data.type }
    case 'resize':
      return isCount(data.height) ? { type: 'resize', height: data.height } : null
    case 'change':
      return isCount(data.open) ? { type: 'change', open: data.open } : null
    case 'answered': {
      const outcome = OUTCOMES.find(known => known === data.outcome)
      return typeof data.correlationId === 'string' && outcome ? { type: 'answered', correlationId: data.correlationId, outcome } : null
    }
    default:
      return null
  }
}
