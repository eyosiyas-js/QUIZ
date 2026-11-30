"use client"

import React, { useState, useEffect } from "react"
import { motion } from "framer-motion"

export interface MultiLotteryWinner {
  id: number | string
  name: string
  phoneNumber: string
  email?: string
  bestScore?: number
  city?: string | null
  region?: string | null
}

export interface CandidateParticipant {
  id: string
  name: string
  phoneNumber: string
  email?: string
  bestScore?: number
  city?: string | null
  region?: string | null
}

interface MultiLotteryAnimationProps {
  winners: MultiLotteryWinner[]
  candidates: CandidateParticipant[]
  onComplete: () => void
}

export default function MultiLotteryAnimation({
  winners,
  candidates,
  onComplete,
}: MultiLotteryAnimationProps) {
  // Pool of real candidate participants to visually cycle through
  const candidatePool =
    candidates && candidates.length > 0
      ? candidates
      : winners.map((w) => ({
          id: String(w.id),
          name: w.name,
          phoneNumber: w.phoneNumber,
        }))

  // Current candidate displayed in each winner's slot while spinning
  const [activeCandidateIndices, setActiveCandidateIndices] = useState<number[]>(() =>
    winners.map((_, i) => i % candidatePool.length)
  )

  // Status for each slot: whether it has settled/locked onto the final real winner
  const [lockedStatus, setLockedStatus] = useState<boolean[]>(() =>
    winners.map(() => false)
  )

  useEffect(() => {
    const totalWinners = winners.length
    if (totalWinners === 0) return

    const poolLen = candidatePool.length

    // Rapidly cycle each unlocked slot through the REAL candidate participants
    const interval = setInterval(() => {
      setActiveCandidateIndices((prev) =>
        prev.map((currIdx, slotIdx) => {
          if (lockedStatus[slotIdx]) return currIdx
          // Pick a random real candidate from the pool
          const nextIdx = Math.floor(Math.random() * poolLen)
          return nextIdx
        })
      )
    }, 75) // 75ms rapid, smooth cycling of real participant records

    const timeouts: NodeJS.Timeout[] = []

    // Stagger locking each winner slot so all slots buzz through real participants
    // and resolve together within ~2 to 3.5 seconds
    winners.forEach((_, idx) => {
      const lockDelay = 2200 + Math.min(idx * 150, 1600)
      const t = setTimeout(() => {
        setLockedStatus((prev) => {
          const next = [...prev]
          next[idx] = true
          return next
        })
      }, lockDelay)
      timeouts.push(t)
    })

    // Total completion trigger once all winners have settled
    const totalDuration = 2200 + Math.min((totalWinners - 1) * 150, 1600) + 750
    const finalTimer = setTimeout(() => {
      clearInterval(interval)
      onComplete()
    }, totalDuration)

    return () => {
      clearInterval(interval)
      timeouts.forEach(clearTimeout)
      clearTimeout(finalTimer)
    }
  }, [winners, candidatePool, onComplete])

  // Format real phone numbers cleanly with consistent grouping
  const formatPhoneNumber = (phone: string) => {
    if (!phone) return "—"
    const cleaned = phone.trim()
    return cleaned
  }

  // Dynamic grid columns based on winner count
  const gridCols =
    winners.length === 1
      ? "grid-cols-1 max-w-md mx-auto"
      : winners.length === 2
      ? "grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto"
      : winners.length <= 4
      ? "grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto"
      : winners.length <= 6
      ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto"
      : "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 max-w-7xl mx-auto"

  // Dynamic max-height based on winner count so small draws stay tidy while larger draws expand
  const containerMaxHeight =
    winners.length <= 2
      ? "max-h-[380px]"
      : winners.length <= 6
      ? "max-h-[500px]"
      : "max-h-[680px]"

  return (
    <div className="w-full py-2">
      <div className={`grid ${gridCols} gap-3 ${containerMaxHeight} overflow-y-auto px-2`}>
        {winners.map((winner, idx) => {
          const isLocked = lockedStatus[idx]
          // While spinning, show the cycling real candidate; once locked, show the true chosen winner
          const currentDisplay = isLocked
            ? winner
            : candidatePool[activeCandidateIndices[idx]] || winner

          return (
            <motion.div
              key={winner.id || idx}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, delay: idx * 0.04 }}
              className={`p-3.5 rounded-xl border transition-all duration-300 relative overflow-hidden ${
                isLocked
                  ? "bg-gradient-to-r from-yellow-500/25 via-amber-500/20 to-yellow-600/25 border-yellow-400/80 shadow-lg shadow-yellow-500/20"
                  : "bg-white/5 border-white/15 shadow-inner"
              }`}
            >
              {/* Spinning subtle ambient highlight */}
              {!isLocked && (
                <div className="absolute inset-0 bg-gradient-to-r from-blue-500/10 via-amber-500/10 to-indigo-500/10 animate-pulse pointer-events-none" />
              )}

              <div className="flex items-center justify-between mb-1 relative z-10">
                <span className="text-[11px] font-bold uppercase tracking-wider text-yellow-300/90">
                  Winner #{idx + 1}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    isLocked
                      ? "bg-yellow-400 text-black font-extrabold"
                      : "bg-white/10 text-white/60 animate-pulse"
                  }`}
                >
                  {isLocked ? "SELECTED" : "DRAWING..."}
                </span>
              </div>

              <div className="text-center py-1.5 relative z-10">
                <div
                  className={`font-mono font-bold tracking-wider text-lg sm:text-xl transition-colors ${
                    isLocked ? "text-yellow-300 font-extrabold" : "text-white/80"
                  }`}
                >
                  {formatPhoneNumber(currentDisplay.phoneNumber)}
                </div>
                <div
                  className={`text-xs font-semibold truncate mt-1 ${
                    isLocked ? "text-white font-bold" : "text-white/60"
                  }`}
                >
                  {currentDisplay.name}
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
