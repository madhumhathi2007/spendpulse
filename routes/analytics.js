import express from 'express';
import { allQuery } from '../config/db.js';

const router = express.Router();

// Helper: returns current month as "YYYY-MM"
function getCurrentMonth() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

// Helper: given "2026-01", safely returns "2025-12"
function getPreviousMonth(monthStr) {
  const [year, month] = monthStr.split('-').map(Number);
  const d = new Date(year, month - 2, 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
}

// Helper: turns "2026-12" into "December 2026"
function formatMonthLabel(monthStr) {
  const [year, month] = monthStr.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleString('en-IN', {
    month: 'long',
    year: 'numeric'
  });
}

function round2(num) {
  return Math.round(num * 100) / 100;
}

function formatINR(num) {
  return `₹${Number(num).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

// GET /api/analytics?month=YYYY-MM
router.get('/', async (req, res) => {
  try {
    const selectedMonth =
      req.query.month && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : getCurrentMonth();

    const previousMonth = getPreviousMonth(selectedMonth);

    // 1. SQL GROUP BY for selected month & previous month
    const currentRows = await allQuery(
      `SELECT category, ROUND(SUM(amount), 2) AS total, COUNT(*) AS count
       FROM expenses
       WHERE expense_date LIKE ?
       GROUP BY category
       ORDER BY total DESC`,
      [`${selectedMonth}-%`]
    );

    const previousRows = await allQuery(
      `SELECT category, ROUND(SUM(amount), 2) AS total, COUNT(*) AS count
       FROM expenses
       WHERE expense_date LIKE ?
       GROUP BY category
       ORDER BY total DESC`,
      [`${previousMonth}-%`]
    );

    // 2. List all months that have logged expenses (for the frontend dropdown)
    const monthRows = await allQuery(
      `SELECT DISTINCT SUBSTR(expense_date, 1, 7) AS month
       FROM expenses
       ORDER BY month DESC`
    );
    const availableMonths = [...new Set([selectedMonth, ...monthRows.map((r) => r.month)])].sort().reverse();

    // 3. Calculate overall totals & percentage change
    const currentTotal = round2(currentRows.reduce((sum, r) => sum + r.total, 0));
    const previousTotal = round2(previousRows.reduce((sum, r) => sum + r.total, 0));
    const totalCount = currentRows.reduce((sum, r) => sum + r.count, 0);
    const overallDiff = round2(currentTotal - previousTotal);
    const overallPercentChange =
      previousTotal > 0 ? round2((overallDiff / previousTotal) * 100) : null;

    // 4. Breakdown with percentage share of this month's spending
    const categoryBreakdown = currentRows.map((row) => ({
      category: row.category,
      total: row.total,
      count: row.count,
      sharePercent: currentTotal > 0 ? round2((row.total / currentTotal) * 100) : 0
    }));

    const topCategory = categoryBreakdown[0] || null;

    // 5. Category-by-category comparison (Current vs Previous Month)
    const currentMap = new Map(currentRows.map((r) => [r.category, r.total]));
    const previousMap = new Map(previousRows.map((r) => [r.category, r.total]));
    const allCategories = [...new Set([...currentMap.keys(), ...previousMap.keys()])];

    const categoryComparison = allCategories
      .map((category) => {
        const current = currentMap.get(category) || 0;
        const previous = previousMap.get(category) || 0;
        const diff = round2(current - previous);
        const percentChange =
          previous > 0 ? round2((diff / previous) * 100) : null;

        let trend = 'same';
        if (previous === 0 && current > 0) trend = 'new';
        else if (current === 0 && previous > 0) trend = 'cleared';
        else if (diff < 0) trend = 'down';
        else if (diff > 0) trend = 'up';

        return { category, current, previous, diff, percentChange, trend };
      })
      .sort((a, b) => Math.max(b.current, b.previous) - Math.max(a.current, a.previous));

    // 6. Generate smart plain-English insights
    const insights = [];
    const currentLabel = formatMonthLabel(selectedMonth);
    const prevLabel = formatMonthLabel(previousMonth);

    if (currentTotal === 0) {
      insights.push({
        type: 'info',
        title: `No expenses logged for ${currentLabel}`,
        message: 'Add an expense with a date in this month to see your spending breakdown and comparisons.'
      });
    } else {
      // Insight A: Overall month-over-month comparison
      if (previousTotal > 0) {
        if (overallDiff < 0) {
          insights.push({
            type: 'good',
            title: `Overall spending down ${Math.abs(overallPercentChange)}%`,
            message: `You saved ${formatINR(Math.abs(overallDiff))} compared to ${prevLabel} (${formatINR(currentTotal)} vs ${formatINR(previousTotal)}).`
          });
        } else if (overallDiff > 0) {
          insights.push({
            type: 'warn',
            title: `Overall spending up ${overallPercentChange}%`,
            message: `You spent ${formatINR(overallDiff)} more than ${prevLabel} (${formatINR(currentTotal)} vs ${formatINR(previousTotal)}).`
          });
        } else {
          insights.push({
            type: 'info',
            title: 'Spending matched last month',
            message: `Your total spending is exactly ${formatINR(currentTotal)}, matching ${prevLabel}.`
          });
        }
      }

      // Insight B: Top spending category
      if (topCategory) {
        insights.push({
          type: 'info',
          title: `Top spend: ${topCategory.category}`,
          message: `You spent the most on ${topCategory.category} — ${formatINR(topCategory.total)}, which is ${topCategory.sharePercent}% of your ${currentLabel} total.`
        });
      }

      // Insight C: Biggest cutback win
      const biggestDrop = categoryComparison
        .filter((c) => c.previous > 0 && c.diff < 0)
        .sort((a, b) => a.diff - b.diff)[0];

      if (biggestDrop) {
        insights.push({
          type: 'good',
          title: `Cut back on ${biggestDrop.category}`,
          message: `Compared to ${prevLabel}, you reduced ${biggestDrop.category} by ${Math.abs(biggestDrop.percentChange)}% (saved ${formatINR(Math.abs(biggestDrop.diff))}).`
        });
      }

      // Insight D: Biggest spike warning
      const biggestSpike = categoryComparison
        .filter((c) => c.previous > 0 && c.diff > 0)
        .sort((a, b) => b.diff - a.diff)[0];

      if (biggestSpike) {
        insights.push({
          type: 'warn',
          title: `${biggestSpike.category} jumped ${biggestSpike.percentChange}%`,
          message: `You spent ${formatINR(biggestSpike.diff)} more on ${biggestSpike.category} than in ${prevLabel}.`
        });
      }
    }

    res.status(200).json({
      selectedMonth,
      selectedMonthLabel: currentLabel,
      previousMonth,
      previousMonthLabel: prevLabel,
      availableMonths,
      summary: {
        currentTotal,
        previousTotal,
        overallDiff,
        overallPercentChange,
        totalCount,
        topCategory
      },
      categoryBreakdown,
      categoryComparison,
      insights
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to compute analytics', details: err.message });
  }
});

export default router;