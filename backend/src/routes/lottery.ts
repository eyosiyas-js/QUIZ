import { Router } from 'express';
import { prisma } from '../db';
import { authenticateToken } from '../middleware/auth';

const router = Router();

router.get('/check/:type', authenticateToken, async (req, res) => {
  try {
    const { type } = req.params; // mini or grand
    const rewardType = type.toUpperCase() === 'GRAND' ? 'GRAND' : 'MINI';

    if (req.user?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only admins can check lottery status' });
    }

    const thresholdSetting = await prisma.systemSetting.findUnique({ where: { key: 'eligibilityScoreThreshold' } });
    const threshold = parseInt(thresholdSetting?.value || process.env.ELIGIBILITY_SCORE_THRESHOLD || '7');

    const timeWindowSetting = await prisma.systemSetting.findUnique({ where: { key: 'lotteryTimeWindow' } });
    const timeWindowHours = parseFloat(timeWindowSetting?.value || '0');

    let sessionFilter: any = { score: { gte: threshold } };
    if (timeWindowHours > 0) {
      const windowStart = new Date();
      windowStart.setTime(windowStart.getTime() - (timeWindowHours * 60 * 60 * 1000));
      sessionFilter.createdAt = { gte: windowStart };
    }

    const eligibleUsers = await prisma.user.findMany({
      where: {
        role: 'PARTICIPANT',
        quizSessions: {
          some: sessionFilter
        }
      }
    });

    if (eligibleUsers.length === 0) {
      return res.status(400).json({ error: 'No eligible users found' });
    }

    const pastWinners = await prisma.lotteryWinner.findMany({
      where: { rewardType }
    });
    const pastWinnerIds = pastWinners.map(w => w.userId);

    const pool = eligibleUsers.filter(u => !pastWinnerIds.includes(u.id));

    if (pool.length === 0) {
      return res.status(400).json({ error: 'All eligible users have already won this lottery' });
    }

    res.json({ message: 'Ready to draw', poolSize: pool.length });
  } catch (error) {
    console.error('Lottery Check Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/draw/:type', authenticateToken, async (req, res) => {
  try {
    const { type } = req.params; // mini or grand
    const rewardType = type.toUpperCase() === 'GRAND' ? 'GRAND' : 'MINI';

    // Must be admin to draw (we can check role)
    if (req.user?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only admins can draw lotteries' });
    }

    const thresholdSetting = await prisma.systemSetting.findUnique({ where: { key: 'eligibilityScoreThreshold' } });
    const threshold = parseInt(thresholdSetting?.value || process.env.ELIGIBILITY_SCORE_THRESHOLD || '7');

    const timeWindowSetting = await prisma.systemSetting.findUnique({ where: { key: 'lotteryTimeWindow' } });
    const timeWindowHours = parseFloat(timeWindowSetting?.value || '0');

    let sessionFilter: any = { score: { gte: threshold } };
    if (timeWindowHours > 0) {
      const windowStart = new Date();
      windowStart.setTime(windowStart.getTime() - (timeWindowHours * 60 * 60 * 1000));
      sessionFilter.createdAt = { gte: windowStart };
    }

    // Find eligible users
    const eligibleUsers = await prisma.user.findMany({
      where: {
        role: 'PARTICIPANT',
        quizSessions: {
          some: sessionFilter
        }
      }
    });

    if (eligibleUsers.length === 0) {
      return res.status(400).json({ error: 'No eligible users found' });
    }

    // Filter out users who already won this type of lottery
    const pastWinners = await prisma.lotteryWinner.findMany({
      where: { rewardType }
    });
    const pastWinnerIds = pastWinners.map(w => w.userId);

    const pool = eligibleUsers.filter(u => !pastWinnerIds.includes(u.id));

    if (pool.length === 0) {
      return res.status(400).json({ error: 'All eligible users have already won this lottery' });
    }

    // Pick random winner
    const winnerIndex = Math.floor(Math.random() * pool.length);
    const winner = pool[winnerIndex];

    // Determine draw ID
    const latestDraw = await prisma.lotteryWinner.findFirst({
      where: { rewardType },
      orderBy: { drawId: 'desc' }
    });
    const newDrawId = latestDraw ? latestDraw.drawId + 1 : 1;

    // Save winner
    await prisma.lotteryWinner.create({
      data: {
        drawId: newDrawId,
        userId: winner.id,
        rewardType
      }
    });

    res.json({
      winner: winner.name,
      phone_number: winner.phoneNumber,
      email: winner.email
    });

  } catch (error) {
    console.error('Lottery Draw Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Helper: convert EAT (UTC+3) YYYY-MM-DD date string to UTC [start, end] Date range
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;

function parseEatDateRange(dateStr: string): { start: Date; end: Date } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcMidnight = Date.UTC(y, m - 1, d, 0, 0, 0, 0);
  if (Number.isNaN(utcMidnight)) return null;
  const start = new Date(utcMidnight - EAT_OFFSET_MS);
  const end = new Date(utcMidnight + 24 * 60 * 60 * 1000 - 1 - EAT_OFFSET_MS);
  return { start, end };
}

function toEatDateString(date: Date): string {
  const eatDate = new Date(date.getTime() + EAT_OFFSET_MS);
  return eatDate.toISOString().slice(0, 10);
}

async function getEligiblePoolForDates(
  dates: string[],
  rewardType: 'MINI' | 'GRAND',
  excludePastWinners: boolean
) {
  const ranges = dates
    .map(parseEatDateRange)
    .filter((r): r is { start: Date; end: Date } => r !== null);

  if (ranges.length === 0) {
    throw new Error('INVALID_DATES');
  }

  const thresholdSetting = await prisma.systemSetting.findUnique({
    where: { key: 'eligibilityScoreThreshold' }
  });
  const threshold = parseInt(thresholdSetting?.value || process.env.ELIGIBILITY_SCORE_THRESHOLD || '7');

  const dateOrFilters = ranges.map(r => ({
    createdAt: { gte: r.start, lte: r.end }
  }));

  const eligibleSessions = await prisma.quizSession.findMany({
    where: {
      total: { gt: 0 },
      score: { gte: threshold },
      OR: dateOrFilters,
      user: { role: 'PARTICIPANT' }
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          phoneNumber: true,
          region: true,
          city: true
        }
      }
    },
    orderBy: { score: 'desc' }
  });

  // Deduplicate by userId, keeping bestScore and matched EAT dates
  const userMap = new Map<string, {
    id: string;
    name: string;
    email: string;
    phoneNumber: string;
    region: string | null;
    city: string | null;
    bestScore: number;
    sessionDates: string[];
  }>();

  for (const s of eligibleSessions) {
    const eatDay = toEatDateString(s.createdAt);
    const existing = userMap.get(s.userId);
    if (!existing) {
      userMap.set(s.userId, {
        ...s.user,
        bestScore: s.score,
        sessionDates: [eatDay]
      });
    } else {
      if (s.score > existing.bestScore) existing.bestScore = s.score;
      if (!existing.sessionDates.includes(eatDay)) existing.sessionDates.push(eatDay);
    }
  }

  const allEligible = Array.from(userMap.values());

  let pastWinnerIds = new Set<string>();
  if (excludePastWinners) {
    const pastWinners = await prisma.lotteryWinner.findMany({
      where: { rewardType },
      select: { userId: true }
    });
    pastWinnerIds = new Set(pastWinners.map(w => w.userId));
  }

  const pool = allEligible.filter(u => !pastWinnerIds.has(u.id));

  return {
    threshold,
    totalMatched: allEligible.length,
    alreadyWonCount: allEligible.length - pool.length,
    pool
  };
}

// GET /api/lottery/available-dates — list dates with completed quiz sessions (in EAT)
router.get('/available-dates', authenticateToken, async (req, res) => {
  try {
    if (req.user?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only admins can view available dates' });
    }

    const thresholdSetting = await prisma.systemSetting.findUnique({
      where: { key: 'eligibilityScoreThreshold' }
    });
    const threshold = parseInt(thresholdSetting?.value || process.env.ELIGIBILITY_SCORE_THRESHOLD || '7');

    const sessions = await prisma.quizSession.findMany({
      where: {
        total: { gt: 0 },
        user: { role: 'PARTICIPANT' }
      },
      select: {
        userId: true,
        score: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });

    const dateStats = new Map<string, { allUsers: Set<string>; eligibleUsers: Set<string> }>();

    for (const s of sessions) {
      const day = toEatDateString(s.createdAt);
      let entry = dateStats.get(day);
      if (!entry) {
        entry = { allUsers: new Set(), eligibleUsers: new Set() };
        dateStats.set(day, entry);
      }
      entry.allUsers.add(s.userId);
      if (s.score >= threshold) {
        entry.eligibleUsers.add(s.userId);
      }
    }

    const dates = Array.from(dateStats.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, stats]) => ({
        date,
        totalParticipants: stats.allUsers.size,
        eligibleParticipants: stats.eligibleUsers.size
      }));

    res.json({ threshold, dates });
  } catch (error) {
    console.error('Available Dates Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/lottery/eligible-by-date — preview eligible participants for selected dates
router.post('/eligible-by-date', authenticateToken, async (req, res) => {
  try {
    if (req.user?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only admins can check eligible participants' });
    }

    const { dates, rewardType = 'MINI', excludePastWinners = true } = req.body;
    if (!Array.isArray(dates) || dates.length === 0) {
      return res.status(400).json({ error: 'Please select at least one date' });
    }

    const normalizedType = String(rewardType).toUpperCase() === 'GRAND' ? 'GRAND' : 'MINI';
    const result = await getEligiblePoolForDates(dates, normalizedType, Boolean(excludePastWinners));

    res.json({
      threshold: result.threshold,
      totalMatched: result.totalMatched,
      alreadyWonCount: result.alreadyWonCount,
      poolSize: result.pool.length,
      participants: result.pool
    });
  } catch (error: any) {
    if (error?.message === 'INVALID_DATES') {
      return res.status(400).json({ error: 'Invalid date format provided. Expected YYYY-MM-DD.' });
    }
    console.error('Eligible By Date Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/lottery/draw-by-date — draw N winners from participants who played on selected dates
router.post('/draw-by-date', authenticateToken, async (req, res) => {
  try {
    if (req.user?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only admins can draw lotteries' });
    }

    const { dates, winnerCount, rewardType = 'MINI', excludePastWinners = true } = req.body;

    if (!Array.isArray(dates) || dates.length === 0) {
      return res.status(400).json({ error: 'Please select at least one date' });
    }

    const count = parseInt(String(winnerCount), 10);
    if (Number.isNaN(count) || count < 1) {
      return res.status(400).json({ error: 'Number of winners must be at least 1' });
    }

    const normalizedType = String(rewardType).toUpperCase() === 'GRAND' ? 'GRAND' : 'MINI';
    const { pool } = await getEligiblePoolForDates(dates, normalizedType, Boolean(excludePastWinners));

    if (pool.length === 0) {
      return res.status(400).json({ error: 'No eligible participants found for the selected dates' });
    }

    if (count > pool.length) {
      return res.status(400).json({
        error: `Requested ${count} winners, but only ${pool.length} eligible participant(s) available in the pool`
      });
    }

    // Fisher-Yates shuffle for unbiased random selection without replacement
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const selected = shuffled.slice(0, count);

    const latestDraw = await prisma.lotteryWinner.findFirst({
      where: { rewardType: normalizedType },
      orderBy: { drawId: 'desc' }
    });
    const newDrawId = latestDraw ? latestDraw.drawId + 1 : 1;

    const createdRecords = await prisma.$transaction(
      selected.map(winner =>
        prisma.lotteryWinner.create({
          data: {
            drawId: newDrawId,
            userId: winner.id,
            rewardType: normalizedType
          }
        })
      )
    );

    const winners = selected.map((w, idx) => ({
      id: createdRecords[idx].id,
      drawId: newDrawId,
      userId: w.id,
      name: w.name,
      email: w.email,
      phoneNumber: w.phoneNumber,
      region: w.region,
      city: w.city,
      bestScore: w.bestScore,
      sessionDates: w.sessionDates,
      rewardType: normalizedType,
      drawTime: createdRecords[idx].drawTime
    }));

    res.json({
      drawId: newDrawId,
      rewardType: normalizedType,
      dates,
      poolSizeBeforeDraw: pool.length,
      winners
    });
  } catch (error: any) {
    if (error?.message === 'INVALID_DATES') {
      return res.status(400).json({ error: 'Invalid date format provided. Expected YYYY-MM-DD.' });
    }
    console.error('Draw By Date Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
