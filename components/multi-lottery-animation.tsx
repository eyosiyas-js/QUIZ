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

interface MultiLotteryAnimationProps {
  winners: MultiLotteryWinner[]
  onComplete: () => void
}

export default function MultiLotteryAnimation({ winners, onComplete }: MultiLotteryAnimationProps) {
  // Array of running displays for each winner
  const [runningDigits, setRunningDigits] = useState<string[]>(() =>
    winners.map((w) => w.phoneNumber.replace(/\D/g, ""))
  )
  const [lockedStatus, setLockedStatus] = useState<boolean[]>(() =>
    winners.map(() => false)
  )

  useEffect(() => {
    const totalWinners = winners.length
    if (totalWinners === 0) return

    // Target clean phone numbers
    const cleanPhones = winners.map((w) => w.phoneNumber.replace(/\D/g, ""))

    // Interval to randomize digits for unlocked slots
    const interval = setInterval(() => {
      setRunningDigits((prev) =>
        prev.map((val, idx) => {
          if (lockedStatus[idx]) return cleanPhones[idx]
          // generate random digits of same length
          const len = cleanPhones[idx].length || 10
          let rand = ""
          for (let i = 0; i < len; i++) {
            rand += Math.floor(Math.random() * 10).toString()
          }
          return rand
        })
      )
    }, 70)

    // Stagger locking each winner slot slightly so the whole board buzzes and resolves into all winners together
    const timeouts: NodeJS.Timeout[] = []

    winners.forEach((_, idx) => {
      // Base duration 2.2s, each additional slot locks quickly within 200ms of each other
      const lockDelay = 2200 + Math.min(idx * 150, 1500)
      const t = setTimeout(() => {
        setLockedStatus((prev) => {
          const next = [...prev]
          next[idx] = true
          return next
        })
        setRunningDigits((prev) => {
          const next = [...prev]
          next[idx] = cleanPhones[idx]
          return next
        })
      }, lockDelay)
      timeouts.push(t)
    })

    // Total completion trigger once all locked
    const maxDelay = 2200 + Math.min((totalWinners - 1) * 150, 1500) + 700
    const finalTimer = setTimeout(() => {
      clearInterval(interval)
      onComplete()
    }, maxDelay)

    return () => {
      clearInterval(interval)
      timeouts.forEach(clearTimeout)
      clearTimeout(finalTimer)
    }
  }, [winners, onComplete])

  const formatDigitsDisplay = (digitsStr: string) => {
    if (!digitsStr) return "----------"
    if (digitsStr.length <= 4) return digitsStr
    if (digitsStr.length <= 7) {
      const mid = Math.floor(digitsStr.length / 2)
      return `${digitsStr.slice(0, mid)}-${digitsStr.slice(mid)}`
    }
    if (digitsStr.length === 10) {
      return `${digitsStr.slice(0, 3)}-${digitsStr.slice(3, 6)}-${digitsStr.slice(6)}`
    }
    // Longer international numbers
    return `${digitsStr.slice(0, 4)}-${digitsStr.slice(4, 7)}-${digitsStr.slice(7)}`
  }

  // Dynamic grid columns based on winner count
  const gridCols =
    winners.length === 1
      ? "grid-cols-1 max-w-md mx-auto"
      : winners.length === 2
      ? "grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto"
      : winners.length <= 4
      ? "grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto"
      : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-4xl mx-auto"

  return (
    <div className="w-full py-2">
      <div className={`grid ${gridCols} gap-3 max-h-[360px] overflow-y-auto px-1`}>
        {winners.map((winner, idx) => {
          const isLocked = lockedStatus[idx]
          const display = formatDigitsDisplay(runningDigits[idx])

          return (
            <motion.div
              key={winner.id || idx}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3, delay: idx * 0.05 }}
              className={`p-3.5 rounded-xl border transition-all duration-300 relative overflow-hidden ${
                isLocked
                  ? "bg-gradient-to-r from-yellow-500/25 via-amber-500/20 to-yellow-600/25 border-yellow-400/80 shadow-lg shadow-yellow-500/20"
                  : "bg-white/5 border-white/15 shadow-inner"
              }`}
            >
              {/* Spinning / Glowing aura */}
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
                  {isLocked ? "LOCKED" : "DRAWING..."}
                </span>
              </div>

              <div className="text-center py-1.5 relative z-10">
                <div
                  className={`font-mono font-bold tracking-widest text-lg sm:text-xl transition-colors ${
                    isLocked ? "text-yellow-300 font-extrabold" : "text-white/80"
                  }`}
                >
                  {display}
                </div>
                <div className="text-xs font-semibold text-white truncate mt-1">
                  {isLocked ? winner.name : "Selecting contestant..."}
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
