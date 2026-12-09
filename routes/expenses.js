import express from 'express';
import { allQuery, getQuery, runQuery } from '../config/db.js';

const router = express.Router();

// Helper: returns today's date in YYYY-MM-DD format
function getTodayISO() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// GET /api/expenses — Fetch all expenses (supports ?month=YYYY-MM & ?category=Groceries)
router.get('/', async (req, res) => {
  try {
    const { month, category, search } = req.query;
    let sql = 'SELECT * FROM expenses WHERE 1 = 1';
    const params = [];

    if (month && /^\d{4}-\d{2}$/.test(month)) {
      sql += ' AND expense_date LIKE ?';
      params.push(`${month}-%`);
    }

    if (category && category !== 'All') {
      sql += ' AND category = ?';
      params.push(category);
    }

    if (search?.trim()) {
      const term = `%${search.trim().toLowerCase()}%`;
      sql += ' AND (LOWER(title) LIKE ? OR LOWER(notes) LIKE ?)';
      params.push(term, term);
    }

    sql += ' ORDER BY expense_date DESC, id DESC';

    const rows = await allQuery(sql, params);
    res.status(200).json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load expenses', details: err.message });
  }
});

// POST /api/expenses — Add a new expense with date & category
router.post('/', async (req, res) => {
  try {
    const title = req.body.title?.trim();
    const amount = Number(req.body.amount);
    const category = req.body.category?.trim();
    const expenseDate = req.body.expense_date?.trim() || getTodayISO();
    const notes = req.body.notes?.trim() || '';

    if (!title) {
      return res.status(400).json({ error: 'Expense title is required.' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Amount must be a number greater than 0.' });
    }
    if (!category) {
      return res.status(400).json({ error: 'Category is required.' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
      return res.status(400).json({ error: 'Date must be in YYYY-MM-DD format.' });
    }

    const cleanAmount = Math.round(amount * 100) / 100;

    const result = await runQuery(
      `INSERT INTO expenses (title, amount, category, expense_date, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [title, cleanAmount, category, expenseDate, notes]
    );

    const created = await getQuery('SELECT * FROM expenses WHERE id = ?', [result.id]);
    res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save expense', details: err.message });
  }
});

// DELETE /api/expenses/:id — Delete an expense entry
router.delete('/:id', async (req, res) => {
  try {
    const result = await runQuery('DELETE FROM expenses WHERE id = ?', [req.params.id]);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Expense not found.' });
    }
    res.status(200).json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete expense', details: err.message });
  }
});

export default router;