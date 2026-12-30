'use client'

import { useEffect, useRef } from 'react'
import { mountApprovals, type ApprovalsOptions } from './index'

export type { AnswerOutcome, ApprovalsOptions, WidgetSession } from './index'

export interface PusharyApprovalsProps extends ApprovalsOptions {
  readonly className?: string
}

export function PusharyApprovals({ className, ...options }: PusharyApprovalsProps) {
  const container = useRef<HTMLDivElement>(null)
  const latest = useRef(options)
  useEffect(() => { latest.current = options })
  const { siteId, locale, theme, accent, radius, title, maxHeight, baseUrl } = options

  useEffect(() => {
    if (!container.current) return
    const mounted = mountApprovals(container.current, {
      siteId, locale, theme, accent, radius, title, maxHeight, baseUrl,
      getSession: () => latest.current.getSession(),
      onOpenCountChange: open => latest.current.onOpenCountChange?.(open),
      onAnswered: answer => latest.current.onAnswered?.(answer),
      onError: error => {
        if (latest.current.onError) latest.current.onError(error)
        else console.error('[pushary widget]', error)
      },
    })
    return mounted.destroy
  }, [siteId, locale, theme, accent, radius, title, maxHeight, baseUrl])

  return <div ref={container} className={className} />
}
