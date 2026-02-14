import { useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useAppSelector } from '@/store/hooks'
import Confetti, { triggerConfetti } from './Confetti'

const MILESTONES = [10, 25, 50, 100, 250, 500]
const STORAGE_KEY = 'roboops_last_milestone'

function getLastMilestone(): number {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored ? parseInt(stored, 10) : 0
  } catch {
    return 0
  }
}

function setLastMilestone(milestone: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(milestone))
  } catch {
    // localStorage unavailable
  }
}

export default function MilestoneTracker() {
  const tasks = useAppSelector((state) => state.tasks.tasks)
  const completedCount = tasks.filter((t) => t.status === 'completed').length
  const lastCelebratedRef = useRef(getLastMilestone())
  const [celebration, setCelebration] = useState<number | null>(null)
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const dismiss = useCallback(() => {
    setCelebration(null)
    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current)
      fadeTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (completedCount === 0) return

    const nextMilestone = MILESTONES.find(
      (m) => m > lastCelebratedRef.current && completedCount >= m
    )

    if (nextMilestone) {
      lastCelebratedRef.current = nextMilestone
      setLastMilestone(nextMilestone)
      triggerConfetti()
      setCelebration(nextMilestone)

      fadeTimerRef.current = setTimeout(() => {
        setCelebration(null)
      }, 4000)
    }

    return () => {
      if (fadeTimerRef.current) {
        clearTimeout(fadeTimerRef.current)
      }
    }
  }, [completedCount])

  return (
    <>
      <Confetti />
      {celebration !== null &&
        createPortal(
          <div
            className="fixed inset-0 z-[190] flex items-center justify-center pointer-events-none"
            role="alert"
            aria-live="assertive"
          >
            {/* Overlay */}
            <div className="absolute inset-0 bg-black/30 animate-fade-in pointer-events-auto" onClick={dismiss} />
            {/* Content */}
            <div className="relative animate-scale-in text-center pointer-events-none">
              <div className="text-7xl font-black text-foreground mb-2 milestone-number-glow">
                {celebration}
              </div>
              <div className="text-lg font-semibold text-primary mb-1">
                Milestone Reached!
              </div>
              <div className="text-sm text-muted-foreground">
                {celebration} tasks completed
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
