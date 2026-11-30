import { useEffect, useState, useCallback } from 'react';
import client from '../api/client';
import Loader from '../components/Loader';
import '../styles/table.css';
import '../styles/date-lottery.css';

interface AvailableDate {
  date: string;
  totalParticipants: number;
  eligibleParticipants: number;
}

interface EligibleParticipant {
  id: string;
  name: string;
  email: string;
  phoneNumber: string;
  region: string | null;
  city: string | null;
  bestScore: number;
  sessionDates: string[];
}

interface DrawnWinner {
  id: number;
  drawId: number;
  userId: string;
  name: string;
  email: string;
  phoneNumber: string;
  region: string | null;
  city: string | null;
  bestScore: number;
  sessionDates: string[];
  rewardType: 'MINI' | 'GRAND';
  drawTime: string;
}

interface DrawSessionResult {
  drawId: number;
  rewardType: 'MINI' | 'GRAND';
  dates: string[];
  poolSizeBeforeDraw: number;
  winners: DrawnWinner[];
}

export default function DateLotteryDraw() {
  const [availableDates, setAvailableDates] = useState<AvailableDate[]>([]);
  const [threshold, setThreshold] = useState<number>(8);
  const [loadingDates, setLoadingDates] = useState(true);

  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [manualDate, setManualDate] = useState('');
  const [winnerCount, setWinnerCount] = useState<number>(1);
  const [rewardType, setRewardType] = useState<'MINI' | 'GRAND'>('MINI');
  const [excludePastWinners, setExcludePastWinners] = useState<boolean>(true);

  const [poolLoading, setPoolLoading] = useState(false);
  const [poolInfo, setPoolInfo] = useState<{
    totalMatched: number;
    alreadyWonCount: number;
    poolSize: number;
    participants: EligibleParticipant[];
  } | null>(null);
  const [showPoolPreview, setShowPoolPreview] = useState(false);

  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestSession, setLatestSession] = useState<DrawSessionResult | null>(null);

  useEffect(() => {
    setLoadingDates(true);
    client
      .get('/lottery/available-dates')
      .then((res) => {
        setAvailableDates(res.data.dates || []);
        if (typeof res.data.threshold === 'number') {
          setThreshold(res.data.threshold);
        }
      })
      .catch((err) => {
        setError(err.response?.data?.error || 'Failed to load available dates');
      })
      .finally(() => setLoadingDates(false));
  }, []);

  const fetchEligiblePool = useCallback(async () => {
    if (selectedDates.length === 0) {
      setPoolInfo(null);
      return;
    }
    setPoolLoading(true);
    setError(null);
    try {
      const res = await client.post('/lottery/eligible-by-date', {
        dates: selectedDates,
        rewardType,
        excludePastWinners,
      });
      setPoolInfo({
        totalMatched: res.data.totalMatched,
        alreadyWonCount: res.data.alreadyWonCount,
        poolSize: res.data.poolSize,
        participants: res.data.participants || [],
      });
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to check eligible participants');
      setPoolInfo(null);
    } finally {
      setPoolLoading(false);
    }
  }, [selectedDates, rewardType, excludePastWinners]);

  useEffect(() => {
    fetchEligiblePool();
  }, [fetchEligiblePool]);

  const toggleDate = (date: string) => {
    setSelectedDates((prev) =>
      prev.includes(date)
        ? prev.filter((d) => d !== date)
        : [...prev, date].sort()
    );
  };

  const handleAddManualDate = () => {
    if (!manualDate) return;
    if (!selectedDates.includes(manualDate)) {
      setSelectedDates((prev) => [...prev, manualDate].sort());
    }
    setManualDate('');
  };

  const handleSelectAllDates = () => {
    setSelectedDates(availableDates.map((d) => d.date).sort());
  };

  const handleClearDates = () => {
    setSelectedDates([]);
    setPoolInfo(null);
  };

  const handleInitiateDraw = async () => {
    if (selectedDates.length === 0) {
      setError('Please select at least one date.');
      return;
    }
    if (!winnerCount || winnerCount < 1) {
      setError('Please specify at least 1 winner to draw.');
      return;
    }
    setDrawing(true);
    setError(null);
    try {
      const res = await client.post('/lottery/draw-by-date', {
        dates: selectedDates,
        winnerCount,
        rewardType,
        excludePastWinners,
      });
      setLatestSession(res.data);
      // Refresh eligible pool after drawing winners
      await fetchEligiblePool();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to initiate lottery draw');
    } finally {
      setDrawing(false);
    }
  };

  const canDraw =
    !drawing &&
    !poolLoading &&
    selectedDates.length > 0 &&
    winnerCount >= 1 &&
    (poolInfo?.poolSize ?? 0) >= winnerCount;

  return (
    <div className="page-container">
      <h1 className="page-title">Date-Based Lottery Draw</h1>
      <p className="page-subtitle">
        Select specific quiz dates (EAT) to filter eligible participants (Score &ge; {threshold}) and draw multiple winners per session
      </p>

      {error && <div className="draw-error-banner">❌ {error}</div>}

      <div className="date-lottery-grid">
        {/* Step 1: Select Dates */}
        <div className="glass-card date-lottery-card">
          <div className="date-lottery-card-header">
            <div className="date-lottery-card-title">
              <span>📅</span>
              <span>1. Select Eligible Dates</span>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleSelectAllDates}
                disabled={availableDates.length === 0}
              >
                Select All
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleClearDates}
                disabled={selectedDates.length === 0}
              >
                Clear ({selectedDates.length})
              </button>
            </div>
          </div>

          {loadingDates ? (
            <Loader />
          ) : availableDates.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', padding: '20px 0' }}>
              No completed quiz sessions found yet.
            </p>
          ) : (
            <div className="date-chips-grid">
              {availableDates.map((d) => {
                const isSelected = selectedDates.includes(d.date);
                return (
                  <button
                    key={d.date}
                    type="button"
                    className={`date-chip ${isSelected ? 'selected' : ''}`}
                    onClick={() => toggleDate(d.date)}
                  >
                    <span className="date-chip-date">
                      <span>{d.date}</span>
                      <span>{isSelected ? '✓' : ''}</span>
                    </span>
                    <span className="date-chip-meta">
                      {d.eligibleParticipants} eligible / {d.totalParticipants} played
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="manual-date-row">
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Add custom date:
            </span>
            <input
              type="date"
              className="manual-date-input"
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleAddManualDate}
              disabled={!manualDate}
            >
              + Add Date
            </button>
          </div>

          {selectedDates.length > 0 && (
            <div className="selected-tags">
              {selectedDates.map((date) => (
                <span key={date} className="selected-tag">
                  {date}
                  <button
                    type="button"
                    onClick={() => toggleDate(date)}
                    aria-label={`Remove ${date}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Step 2: Configure & Initiate Draw */}
        <div className="glass-card date-lottery-card">
          <div className="date-lottery-card-header">
            <div className="date-lottery-card-title">
              <span>🎯</span>
              <span>2. Configure Draw Session</span>
            </div>
          </div>

          <div className="draw-config-field">
            <label className="draw-config-label">
              Winners to Draw Per Session
            </label>
            <div className="winner-count-row">
              <input
                type="number"
                min={1}
                max={Math.max(poolInfo?.poolSize || 100, 1)}
                className="winner-count-input"
                value={winnerCount}
                onChange={(e) => setWinnerCount(Math.max(1, parseInt(e.target.value || '1', 10)))}
              />
              {[1, 3, 5, 10].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`preset-btn ${winnerCount === preset ? 'active' : ''}`}
                  onClick={() => setWinnerCount(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="draw-config-field">
            <label className="draw-config-label">Reward Tier</label>
            <div className="reward-type-toggle">
              <button
                type="button"
                className={`reward-type-btn ${rewardType === 'MINI' ? 'active-mini' : ''}`}
                onClick={() => setRewardType('MINI')}
              >
                🎰 Mini Lottery
              </button>
              <button
                type="button"
                className={`reward-type-btn ${rewardType === 'GRAND' ? 'active-grand' : ''}`}
                onClick={() => setRewardType('GRAND')}
              >
                🏆 Grand Lottery
              </button>
            </div>
          </div>

          <div className="draw-config-field">
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={excludePastWinners}
                onChange={(e) => setExcludePastWinners(e.target.checked)}
              />
              <span>Exclude previous {rewardType} lottery winners</span>
            </label>
          </div>

          <div className="pool-summary-grid">
            <div className="pool-stat-box">
              <div className="pool-stat-value">
                {poolLoading ? '...' : poolInfo ? poolInfo.totalMatched : '—'}
              </div>
              <div className="pool-stat-label">Matched Eligible</div>
            </div>
            <div className="pool-stat-box">
              <div className="pool-stat-value">
                {poolLoading ? '...' : poolInfo ? poolInfo.alreadyWonCount : '—'}
              </div>
              <div className="pool-stat-label">Already Won</div>
            </div>
            <div className="pool-stat-box">
              <div
                className="pool-stat-value"
                style={{
                  color:
                    poolInfo && poolInfo.poolSize >= winnerCount
                      ? 'var(--accent-emerald)'
                      : poolInfo
                        ? 'var(--accent-rose)'
                        : undefined,
                }}
              >
                {poolLoading ? '...' : poolInfo ? poolInfo.poolSize : '—'}
              </div>
              <div className="pool-stat-label">Available Pool</div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{
                width: '100%',
                justifyContent: 'center',
                padding: '12px 20px',
                fontSize: '0.95rem',
                background:
                  rewardType === 'GRAND'
                    ? 'var(--gradient-amber)'
                    : 'var(--gradient-primary)',
                opacity: canDraw ? 1 : 0.5,
                cursor: canDraw ? 'pointer' : 'not-allowed',
              }}
              disabled={!canDraw}
              onClick={handleInitiateDraw}
            >
              {drawing
                ? '🎰 Drawing Winners...'
                : `🎲 Initiate Draw (${winnerCount} Winner${winnerCount > 1 ? 's' : ''})`}
            </button>

            {poolInfo && poolInfo.poolSize < winnerCount && (
              <div style={{ fontSize: '0.82rem', color: 'var(--accent-rose)', textAlign: 'center' }}>
                Requested {winnerCount} winners, but only {poolInfo.poolSize} eligible participant(s) available.
              </div>
            )}

            {poolInfo && poolInfo.poolSize > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ width: '100%', justifyContent: 'center' }}
                onClick={() => setShowPoolPreview((p) => !p)}
              >
                {showPoolPreview
                  ? 'Hide Eligible Pool Preview'
                  : `Preview Eligible Pool (${poolInfo.poolSize})`}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Latest Draw Session Results */}
      {latestSession && (
        <div className="glass-card winners-result-card">
          <div className="date-lottery-card-header">
            <div className="date-lottery-card-title">
              <span>🎉</span>
              <span>
                Draw Session #{latestSession.drawId} Complete — {latestSession.winners.length} Winner
                {latestSession.winners.length > 1 ? 's' : ''} Drawn
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span
                className={`badge ${
                  latestSession.rewardType === 'GRAND' ? 'badge-amber' : 'badge-blue'
                }`}
              >
                {latestSession.rewardType}
              </span>
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Pool: {latestSession.poolSizeBeforeDraw} eligible
              </span>
            </div>
          </div>

          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
            Selected dates: {latestSession.dates.join(', ')} — Saved to Lottery Winners records.
          </p>

          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Winner Name</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Location</th>
                  <th>Best Score</th>
                  <th>Date(s) Played</th>
                </tr>
              </thead>
              <tbody>
                {latestSession.winners.map((w, idx) => (
                  <tr key={w.id}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-emerald)' }}>
                      #{idx + 1}
                    </td>
                    <td style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{w.name}</td>
                    <td>{w.phoneNumber}</td>
                    <td>{w.email}</td>
                    <td>{[w.city, w.region].filter(Boolean).join(', ') || '—'}</td>
                    <td>
                      <span className="badge badge-emerald">{w.bestScore}</span>
                    </td>
                    <td>{w.sessionDates.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Eligible Pool Preview Table */}
      {showPoolPreview && poolInfo && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div className="date-lottery-card-header">
            <div className="date-lottery-card-title">
              <span>👥</span>
              <span>Eligible Participants Pool ({poolInfo.poolSize})</span>
            </div>
          </div>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Location</th>
                  <th>Best Score</th>
                  <th>Date(s) Played</th>
                </tr>
              </thead>
              <tbody>
                {poolInfo.participants.map((p) => (
                  <tr key={p.id}>
                    <td style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{p.name}</td>
                    <td>{p.phoneNumber}</td>
                    <td>{p.email}</td>
                    <td>{[p.city, p.region].filter(Boolean).join(', ') || '—'}</td>
                    <td>
                      <span className="badge badge-blue">{p.bestScore}</span>
                    </td>
                    <td>{p.sessionDates.join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
