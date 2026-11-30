'use client'

import { useState, useEffect, useRef } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/lib/db/index'

interface SyncStatusBadgeProps {
  drawerOpen: boolean
  onToggleDrawer: () => void
}

export function SyncStatusBadge({ drawerOpen: _drawerOpen, onToggleDrawer }: SyncStatusBadgeProps) {
  const queuedCount = useLiveQuery<number, 0>(
    () => db.pending_ops.where('status').equals('queued').count(),
    [],
    0
  )

  const processingCount = useLiveQuery<number, 0>(
    () => db.pending_ops.where('status').equals('processing').count(),
    [],
    0
  )

  const failedCount = useLiveQuery<number, 0>(
    () => db.pending_ops.where('status').equals('failed').count(),
    [],
    0
  )

  const inProgressCount = queuedCount + processingCount

  const [justSynced, setJustSynced] = useState(false)
  const prevInProgressRef = useRef(inProgressCount)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (prevInProgressRef.current > 0 && inProgressCount === 0) {
      setJustSynced(true)
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        setJustSynced(false)
        timerRef.current = null
      }, 2000)
    }
    prevInProgressRef.current = inProgressCount
  }, [inProgressCount])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  if (!queuedCount && !failedCount && !justSynced) return null

  return (
    <div className="flex items-center gap-1.5 transition-opacity duration-200">
      {justSynced && !queuedCount && (
        <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400">
          <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          Sincronizado
        </span>
      )}
      {queuedCount > 0 && (
        <span className="flex items-center gap-1 rounded-full bg-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-700 dark:text-zinc-300">
          <span className="inline-block h-2 w-2 animate-spin rounded-full border border-zinc-500 border-t-transparent dark:border-zinc-400" />
          {queuedCount}
        </span>
      )}
      {failedCount > 0 && (
        <button
          onClick={onToggleDrawer}
          className="flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 hover:bg-rose-200 dark:bg-rose-900/40 dark:text-rose-400 dark:hover:bg-rose-900/60"
        >
          <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />
          {failedCount}
        </button>
      )}
    </div>
  )
}
