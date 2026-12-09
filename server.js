import express from 'express';
import dotenv from 'dotenv';
import { initDB, getQuery } from './config/db.js';
import expenseRoutes from './routes/expenses.js';
import analyticsRoutes from './routes/analytics.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// 1. Built-in Middleware
app.use(express.json());
app.use(express.static('public'));

// 2. Custom Request Logger Middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
  next();
});

// 3. API Routes
app.get('/api/health', async (req, res) => {
  try {
    const row = await getQuery('SELECT COUNT(*) AS expenseCount FROM expenses');
    res.status(200).json({
      status: 'OK',
      app: 'SpendPulse Expense Tracker API',
      database: 'SQLite Connected',
      expensesLogged: row.expenseCount
    });
  } catch (err) {
    res.status(500).json({ status: 'ERROR', details: err.message });
  }
});

app.use('/api/expenses', expenseRoutes);
app.use('/api/analytics', analyticsRoutes);

// 4. Initialize Database & Boot Server
async function startServer() {
  try {
    await initDB();
    app.listen(PORT, () => {
      console.log(`💸 SpendPulse server running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('❌ Failed to start server:', err);
  }
}

startServer();