import sqlite3 from 'sqlite3';

const sql = sqlite3.verbose();
const db = new sql.Database('./expenses.db', (err) => {
  if (err) {
    console.error('❌ SQLite connection error:', err.message);
  } else {
    console.log('💾 Connected to SQLite database (expenses.db)');
  }
});

// Clean async/await helpers for SQL queries
export function runQuery(query, params = []) {
  return new Promise((resolve, reject) => {
    db.run(query, params, function (err) {
      if (err) return reject(err);
      resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

export function getQuery(query, params = []) {
  return new Promise((resolve, reject) => {
    db.get(query, params, (err, row) => {
      if (err) return reject(err);
      resolve(row);
    });
  });
}

export function allQuery(query, params = []) {
  return new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}

// Helper: builds YYYY-MM-DD dates for current and previous month
function makeDate(monthOffset, day) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + monthOffset, day);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export async function initDB() {
  await runQuery(`
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      expense_date TEXT NOT NULL,
      notes TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed realistic demo entries ONLY if the database is brand new
  const countRow = await getQuery('SELECT COUNT(*) AS total FROM expenses');
  if (countRow.total === 0) {
    const starterData = [
      // Last month expenses
      ['Monthly Supermarket Run', 3200, 'Groceries', makeDate(-1, 5), 'Vegetables, rice, snacks'],
      ['IMAX Movie + Popcorn', 1450, 'Entertainment', makeDate(-1, 10), 'Weekend outing with friends'],
      ['Streaming & Gaming Pass', 950, 'Entertainment', makeDate(-1, 14), 'OTT & PlayStation sub'],
      ['Metro & Auto Commute', 1200, 'Transport', makeDate(-1, 18), 'College travel'],
      ['Cafe & Dinner Outing', 1600, 'Food & Dining', makeDate(-1, 22), 'Birthday treat'],
      ['Electricity & Wi-Fi Share', 1800, 'Bills & Utilities', makeDate(-1, 25), 'Monthly bills'],

      // This month expenses (lower entertainment, higher groceries for clear comparison!)
      ['Weekly Fresh Groceries', 2600, 'Groceries', makeDate(0, 2), 'Fruits, milk, essentials'],
      ['Supermarket Restock', 1500, 'Groceries', makeDate(0, 6), 'Pantry supplies'],
      ['Movie Ticket', 550, 'Entertainment', makeDate(0, 4), 'Matinee show'],
      ['Metro Pass', 900, 'Transport', makeDate(0, 3), 'Monthly smart card'],
      ['Coffee & Snacks', 650, 'Food & Dining', makeDate(0, 7), 'Evening hangout']
    ];

    for (const [title, amount, category, date, notes] of starterData) {
      await runQuery(
        'INSERT INTO expenses (title, amount, category, expense_date, notes) VALUES (?, ?, ?, ?, ?)',
        [title, amount, category, date, notes]
      );
    }
    console.log('🌱 Seeded starter expenses for last month & this month!');
  }

  console.log('✅ SQLite expenses table ready!');
}