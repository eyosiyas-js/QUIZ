'use client'
// @ts-nocheck

import { useEffect, useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Trophy,
  ArrowLeft,
  Crown,
  AlertCircle,
  Gift,
  Calendar,
  Users,
  Settings,
  Sparkles,
  Check,
  RotateCcw,
} from 'lucide-react'
import confetti from 'canvas-confetti'
import MultiLotteryAnimation from '@/components/multi-lottery-animation'
import { useSiteConfig } from '@/context/site-config-context'
import api from '@/lib/api'

interface AvailableDate {
  date: string
  totalParticipants: number
  eligibleParticipants: number
}

interface DrawnWinner {
  id: number
  drawId: number
  userId: string
  name: string
  email: string
  phoneNumber: string
  region: string | null
  city: string | null
  bestScore: number
  sessionDates: string[]
  rewardType: 'MINI' | 'GRAND'
  drawTime: string
}

type Stage = 'config' | 'countdown' | 'animating' | 'winner'

export default function ClientDateLotteryPage() {
  const router = useRouter()
  const { config } = useSiteConfig()

  // Theme config
  const theme = config?.theme
  const gradientFrom = theme?.primaryGradientFrom || '#0b1236'
  const gradientVia = theme?.primaryGradientVia || '#0f1a4a'
  const gradientTo = theme?.primaryGradientTo || '#091029'

  // Data states
  const [availableDates, setAvailableDates] = useState<AvailableDate[]>([])
  const [threshold, setThreshold] = useState<number>(8)
  const [loadingDates, setLoadingDates] = useState<boolean>(true)

  // Selection states
  const [selectedDates, setSelectedDates] = useState<string[]>([])
  const [manualDate, setManualDate] = useState<string>('')
  const [winnerCount, setWinnerCount] = useState<number>(1)
  const [rewardType, setRewardType] = useState<'MINI' | 'GRAND'>('GRAND')
  const [excludePastWinners, setExcludePastWinners] = useState<boolean>(true)

  // Pool preview
  const [poolSize, setPoolSize] = useState<number>(0)
  const [candidateParticipants, setCandidateParticipants] = useState<any[]>([])
  const [poolLoading, setPoolLoading] = useState<boolean>(false)

  // Flow & Animation states
  const [stage, setStage] = useState<Stage>('config')
  const [countdown, setCountdown] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Draw Results
  const [drawnWinners, setDrawnWinners] = useState<DrawnWinner[]>([])

  // Authentication check
  useEffect(() => {
    const token = localStorage.getItem('auth_token')
    if (!token) {
      router.push('/al')
      return
    }

    api
      .get('/auth/verify')
      .catch(() => router.push('/al'))
  }, [router])

  // Fetch available dates
  useEffect(() => {
    setLoadingDates(true)
    api
      .get('/lottery/available-dates')
      .then((res) => {
        setAvailableDates(res.data.dates || [])
        if (typeof res.data.threshold === 'number') {
          setThreshold(res.data.threshold)
        }
      })
      .catch((err) => {
        setError(err.response?.data?.error || 'Failed to load quiz dates')
      })
      .finally(() => setLoadingDates(false))
  }, [])

  // Check eligible pool size whenever selection changes
  const checkPool = useCallback(async () => {
    if (selectedDates.length === 0) {
      setPoolSize(0)
      setCandidateParticipants([])
      return
    }
    setPoolLoading(true)
    try {
      const res = await api.post('/lottery/eligible-by-date', {
        dates: selectedDates,
        rewardType,
        excludePastWinners,
      })
      setPoolSize(res.data.poolSize || 0)
      setCandidateParticipants(res.data.participants || [])
    } catch (err: any) {
      setPoolSize(0)
      setCandidateParticipants([])
    } finally {
      setPoolLoading(false)
    }
  }, [selectedDates, rewardType, excludePastWinners])

  useEffect(() => {
    checkPool()
  }, [checkPool])

  // Countdown timer
  useEffect(() => {
    if (countdown === null) return

    if (countdown > 0) {
      const timer = setTimeout(() => {
        setCountdown((c) => (c !== null ? c - 1 : null))
      }, 1000)
      return () => clearTimeout(timer)
    }

    if (countdown === 0) {
      setCountdown(null)
      executeDraw()
    }
  }, [countdown])

  const toggleDate = (date: string) => {
    setSelectedDates((prev) =>
      prev.includes(date) ? prev.filter((d) => d !== date) : [...prev, date].sort()
    )
  }

  const handleSelectAll = () => {
    setSelectedDates(availableDates.map((d) => d.date).sort())
  }

  const handleClear = () => {
    setSelectedDates([])
    setPoolSize(0)
  }

  const handleAddManual = () => {
    if (!manualDate) return
    if (!selectedDates.includes(manualDate)) {
      setSelectedDates((prev) => [...prev, manualDate].sort())
    }
    setManualDate('')
  }

  const handleStartDraw = () => {
    setError(null)
    if (selectedDates.length === 0) {
      setError('Please select at least one quiz date.')
      return
    }
    if (winnerCount < 1) {
      setError('Please specify at least 1 winner.')
      return
    }
    if (poolSize < winnerCount) {
      setError(`Only ${poolSize} eligible participant(s) available for the requested ${winnerCount} winner(s).`)
      return
    }

    // Start 4-second suspense countdown
    setStage('countdown')
    setCountdown(4)
  }

  const executeDraw = () => {
    setError(null)
    api
      .post('/lottery/draw-by-date', {
        dates: selectedDates,
        winnerCount,
        rewardType,
        excludePastWinners,
      })
      .then((res) => {
        const winners: DrawnWinner[] = res.data.winners || []
        if (winners.length === 0) {
          setError('No winners could be drawn.')
          setStage('config')
          return
        }

        setDrawnWinners(winners)
        setStage('animating')
      })
      .catch((err) => {
        setError(err.response?.data?.error || 'Failed to draw winners.')
        setStage('config')
      })
  }

  const triggerConfetti = () => {
    confetti({ particleCount: 200, spread: 130, origin: { x: 0.5, y: 0.3 } })
    setTimeout(() => {
      confetti({ particleCount: 150, spread: 100, origin: { x: 0.3, y: 0.4 } })
      confetti({ particleCount: 150, spread: 100, origin: { x: 0.7, y: 0.4 } })
    }, 350)
  }

  const handleAnimationComplete = () => {
    setStage('winner')
    triggerConfetti()
  }

  const handleResetDraw = () => {
    setStage('config')
    setDrawnWinners([])
    checkPool()
  }

  // Dynamic card container max width based on winner count & stage
  const cardMaxWidth =
    stage === 'config'
      ? 'max-w-4xl'
      : drawnWinners.length <= 4
      ? 'max-w-4xl'
      : drawnWinners.length <= 8
      ? 'max-w-6xl'
      : 'max-w-7xl'

  // Dynamic winner card layout grid
  const winnersGridCols =
    drawnWinners.length === 1
      ? 'grid-cols-1 max-w-md mx-auto'
      : drawnWinners.length === 2
      ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto'
      : drawnWinners.length <= 4
      ? 'grid-cols-1 sm:grid-cols-2 max-w-3xl mx-auto'
      : drawnWinners.length <= 6
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 max-w-5xl mx-auto'
      : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 max-w-7xl mx-auto'

  const winnersContainerMaxHeight =
    drawnWinners.length <= 4
      ? 'max-h-[420px]'
      : drawnWinners.length <= 8
      ? 'max-h-[560px]'
      : 'max-h-[720px]'

  return (
    <main
      className="flex min-h-screen items-center justify-center p-3 sm:p-6 py-8"
      style={{
        background: `linear-gradient(to bottom right, ${gradientFrom}, ${gradientVia}, ${gradientTo})`,
      }}
    >
      <Card className={`w-full ${cardMaxWidth} transition-all duration-500 bg-white/10 backdrop-blur-md border-white/20 text-white shadow-2xl`}>
        <CardHeader className="text-center">
          <div className="flex justify-center mb-2">
            <Trophy className="h-14 w-14 text-yellow-400 drop-shadow-lg animate-pulse" />
          </div>
          <CardTitle className="text-2xl sm:text-3xl font-extrabold text-white tracking-wide">
            {rewardType === 'GRAND' ? '🏆 Grand Lottery Drawing' : '🎰 Mini Lottery Drawing'}
          </CardTitle>
          <CardDescription className="text-white/80 text-sm sm:text-base">
            Draw lucky winners from eligible quiz participants (Score &ge; {threshold}) based on specific dates
          </CardDescription>
        </CardHeader>

        <CardContent className="min-h-[420px] flex items-center justify-center p-4 sm:p-8">
          <AnimatePresence mode="wait">
            {/* STAGE 1: CONFIGURATION */}
            {stage === 'config' && (
              <motion.div
                key="config"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="w-full space-y-6"
              >
                {error && (
                  <div className="bg-red-500/20 border border-red-500/40 text-red-200 px-4 py-3 rounded-xl flex items-center gap-3">
                    <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-400" />
                    <span className="text-sm">{error}</span>
                  </div>
                )}

                {/* Section 1: Dates */}
                <div className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <Calendar className="h-5 w-5 text-blue-400" />
                      <span>Select Eligible Dates (EAT)</span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-xs text-white/70 hover:text-white hover:bg-white/10"
                        onClick={handleSelectAll}
                        disabled={loadingDates || availableDates.length === 0}
                      >
                        Select All
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-xs text-white/70 hover:text-white hover:bg-white/10"
                        onClick={handleClear}
                        disabled={selectedDates.length === 0}
                      >
                        Clear ({selectedDates.length})
                      </Button>
                    </div>
                  </div>

                  {loadingDates ? (
                    <div className="py-8 text-center text-white/60 text-sm">
                      Loading available dates...
                    </div>
                  ) : availableDates.length === 0 ? (
                    <div className="py-6 text-center text-white/60 text-sm">
                      No quiz sessions found.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 max-h-48 overflow-y-auto pr-1">
                      {availableDates.map((d) => {
                        const isSelected = selectedDates.includes(d.date)
                        return (
                          <button
                            key={d.date}
                            type="button"
                            onClick={() => toggleDate(d.date)}
                            className={`p-2.5 rounded-xl border text-left transition-all ${
                              isSelected
                                ? 'bg-blue-600/30 border-blue-400 text-white shadow-lg shadow-blue-500/20'
                                : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <div className="font-semibold text-sm flex items-center justify-between">
                              <span>{d.date}</span>
                              {isSelected && <Check className="h-4 w-4 text-blue-400" />}
                            </div>
                            <div className="text-[11px] text-white/60 mt-0.5">
                              {d.eligibleParticipants} elig. / {d.totalParticipants} played
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {/* Manual date input */}
                  <div className="mt-3 pt-3 border-t border-white/10 flex items-center gap-2 flex-wrap">
                    <span className="text-xs text-white/60">Custom date:</span>
                    <input
                      type="date"
                      value={manualDate}
                      onChange={(e) => setManualDate(e.target.value)}
                      className="bg-white/10 border border-white/20 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none focus:border-blue-400 [color-scheme:dark]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="text-xs h-7 border-white/20 text-white hover:bg-white/10"
                      onClick={handleAddManual}
                      disabled={!manualDate}
                    >
                      + Add
                    </Button>
                  </div>
                </div>

                {/* Section 2: Draw Configuration */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Winner Count & Tier */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex items-center gap-2 font-semibold text-white">
                      <Settings className="h-5 w-5 text-amber-400" />
                      <span>Number of Winners</span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <input
                        type="number"
                        min={1}
                        max={Math.max(poolSize || 50, 1)}
                        value={winnerCount}
                        onChange={(e) => setWinnerCount(Math.max(1, parseInt(e.target.value || '1', 10)))}
                        className="w-20 bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-center text-lg font-bold text-white focus:outline-none focus:border-yellow-400"
                      />
                      {[1, 3, 5, 10].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setWinnerCount(preset)}
                          className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                            winnerCount === preset
                              ? 'bg-yellow-500/30 border-yellow-400 text-yellow-200'
                              : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {preset} Winner{preset > 1 ? 's' : ''}
                        </button>
                      ))}
                    </div>

                    {/* Reward Tier */}
                    <div className="pt-2 border-t border-white/10">
                      <label className="text-xs text-white/60 mb-1.5 block">Reward Tier</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setRewardType('GRAND')}
                          className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                            rewardType === 'GRAND'
                              ? 'bg-amber-500/30 border-amber-400 text-amber-200 shadow-md shadow-amber-500/20'
                              : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          🏆 Grand Prize
                        </button>
                        <button
                          type="button"
                          onClick={() => setRewardType('MINI')}
                          className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all ${
                            rewardType === 'MINI'
                              ? 'bg-blue-500/30 border-blue-400 text-blue-200 shadow-md shadow-blue-500/20'
                              : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10'
                          }`}
                        >
                          🎰 Mini Prize
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Pool Status */}
                  <div className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 font-semibold text-white mb-3">
                        <Users className="h-5 w-5 text-emerald-400" />
                        <span>Eligible Pool Status</span>
                      </div>

                      <div className="bg-white/5 border border-white/10 rounded-xl p-4 text-center">
                        <div className="text-4xl font-extrabold text-emerald-400">
                          {poolLoading ? '...' : poolSize}
                        </div>
                        <div className="text-xs text-white/60 mt-1">
                          Eligible Participant(s) for Selected Dates
                        </div>
                      </div>

                      <div className="mt-3">
                        <label className="flex items-center gap-2 text-xs text-white/70 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={excludePastWinners}
                            onChange={(e) => setExcludePastWinners(e.target.checked)}
                            className="rounded border-white/20 bg-white/10 text-blue-500 focus:ring-0"
                          />
                          <span>Exclude previous {rewardType} winners</span>
                        </label>
                      </div>
                    </div>

                    {selectedDates.length > 0 && poolSize < winnerCount && !poolLoading && (
                      <div className="mt-3 text-xs text-red-300 bg-red-500/10 p-2.5 rounded-lg border border-red-500/20 text-center">
                        Need at least {winnerCount} eligible participants (currently {poolSize}).
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {/* STAGE 2: COUNTDOWN SUSPENSE */}
            {stage === 'countdown' && countdown !== null && (
              <motion.div
                key="countdown"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.1 }}
                className="text-center py-6"
              >
                <div className="w-56 h-56 mx-auto rounded-full bg-white/5 border-2 border-yellow-400/40 flex items-center justify-center relative shadow-2xl shadow-yellow-500/20">
                  <div className="text-7xl font-extrabold text-yellow-300 animate-bounce">
                    {countdown}
                  </div>
                </div>
                <h3 className="text-2xl font-bold text-white mt-6">
                  Drawing All {winnerCount} {rewardType} Winner{winnerCount > 1 ? 's' : ''} Simultaneously...
                </h3>
                <p className="text-white/70 text-sm mt-2">
                  Selecting randomly from {poolSize} eligible participants in a single draw
                </p>
              </motion.div>
            )}

            {/* STAGE 3: ROTATING SIMULTANEOUS MULTI-WINNER ANIMATION */}
            {stage === 'animating' && drawnWinners.length > 0 && (
              <motion.div
                key="animating"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="w-full text-center py-2"
              >
                <div className="flex items-center justify-center gap-2 mb-3">
                  <Sparkles className="h-5 w-5 text-yellow-300 animate-spin" />
                  <span className="text-xs uppercase tracking-widest text-yellow-300 font-extrabold">
                    Simultaneous Draw in Progress — Selecting All {drawnWinners.length} Winners
                  </span>
                  <Sparkles className="h-5 w-5 text-yellow-300 animate-spin" />
                </div>
                <MultiLotteryAnimation
                  winners={drawnWinners}
                  candidates={candidateParticipants}
                  onComplete={handleAnimationComplete}
                />
              </motion.div>
            )}

            {/* STAGE 4: ALL WINNERS ANNOUNCED SIMULTANEOUSLY */}
            {stage === 'winner' && drawnWinners.length > 0 && (
              <motion.div
                key="winner"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4 }}
                className="text-center w-full space-y-4 py-2"
              >
                <div className="flex items-center justify-center gap-2">
                  <Crown className="h-10 w-10 text-yellow-400 animate-pulse" />
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                    🎉 Congratulations to All {drawnWinners.length} Winner{drawnWinners.length > 1 ? 's' : ''}!
                  </h2>
                  <Crown className="h-10 w-10 text-yellow-400 animate-pulse" />
                </div>

                <p className="text-xs text-yellow-300/80 font-medium">
                  {rewardType} Draw #{drawnWinners[0]?.drawId} — All winners selected simultaneously
                </p>

                {/* All Winners Grid */}
                <div className={`grid ${winnersGridCols} gap-3 ${winnersContainerMaxHeight} overflow-y-auto px-2 py-1`}>
                  {drawnWinners.map((winner, idx) => (
                    <motion.div
                      key={winner.id || idx}
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: idx * 0.04 }}
                      className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/20 shadow-xl text-left relative overflow-hidden flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="bg-yellow-400/20 text-yellow-300 border border-yellow-400/40 text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider">
                          Winner #{idx + 1}
                        </span>
                        <span className="bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          Score: {winner.bestScore}
                        </span>
                      </div>

                      <div className="my-1">
                        <div className="text-base sm:text-lg font-extrabold text-white truncate" title={winner.name}>
                          {winner.name}
                        </div>
                        <div className="text-sm font-mono text-yellow-300 font-semibold tracking-wide mt-0.5">
                          {winner.phoneNumber}
                        </div>
                        {winner.email && (
                          <div className="text-[11px] text-white/60 truncate mt-0.5" title={winner.email}>
                            {winner.email}
                          </div>
                        )}
                      </div>

                      {(winner.city || winner.region) && (
                        <div className="pt-2 border-t border-white/10 text-[10px] text-emerald-300 truncate">
                          📍 {[winner.city, winner.region].filter(Boolean).join(', ')}
                        </div>
                      )}
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>

        <CardFooter className="flex justify-between border-t border-white/10 p-4 sm:p-6">
          <Button
            variant="outline"
            className="border-white/20 text-white hover:bg-white/10"
            onClick={() => router.push('/contest')}
          >
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>

          {stage === 'config' ? (
            <Button
              disabled={selectedDates.length === 0 || poolSize < winnerCount || poolLoading}
              onClick={handleStartDraw}
              className="bg-gradient-to-r from-amber-500 to-yellow-600 hover:from-amber-600 hover:to-yellow-700 text-white font-bold px-6 shadow-lg shadow-yellow-500/20 disabled:opacity-50"
            >
              <Gift className="mr-2 h-4 w-4" /> Start Draw ({winnerCount} Winner{winnerCount > 1 ? 's' : ''})
            </Button>
          ) : stage === 'winner' ? (
            <Button
              variant="outline"
              className="border-white/20 text-white hover:bg-white/10 flex items-center gap-2"
              onClick={handleResetDraw}
            >
              <RotateCcw className="h-4 w-4" /> New Draw Session
            </Button>
          ) : null}
        </CardFooter>
      </Card>
    </main>
  )
}
