// State
const state = {
  selectedMonth: getCurrentMonthISO(),
  categoryFilter: 'All',
  searchTerm: '',
  doughnutInstance: null,
  barInstance: null
};

// Palette for categories
const CATEGORY_COLORS = {
  Groceries: '#10B981',
  Entertainment: '#8B5CF6',
  'Food & Dining': '#F59E0B',
  Transport: '#0EA5E9',
  'Bills & Utilities': '#EF4444',
  Shopping: '#EC4899',
  Health: '#14B8A6',
  Education: '#6366F1',
  Other: '#64748B'
};

// DOM Elements
const el = {
  monthSelect: document.getElementById('monthSelect'),
  statCurrentTotal: document.getElementById('statCurrentTotal'),
  statMonthLabel: document.getElementById('statMonthLabel'),
  statOverallBadge: document.getElementById('statOverallBadge'),
  statPreviousTotal: document.getElementById('statPreviousTotal'),
  statPrevMonthLabel: document.getElementById('statPrevMonthLabel'),
  statTopCategory: document.getElementById('statTopCategory'),
  statTopShare: document.getElementById('statTopShare'),
  statTxCount: document.getElementById('statTxCount'),
  insightsGrid: document.getElementById('insightsGrid'),
  addExpenseForm: document.getElementById('addExpenseForm'),
  expTitle: document.getElementById('expTitle'),
  expAmount: document.getElementById('expAmount'),
  expCategory: document.getElementById('expCategory'),
  expDate: document.getElementById('expDate'),
  expNotes: document.getElementById('expNotes'),
  btnAddExpense: document.getElementById('btnAddExpense'),
  doughnutCanvas: document.getElementById('doughnutChart'),
  doughnutEmpty: document.getElementById('doughnutEmpty'),
  comparisonCanvas: document.getElementById('comparisonChart'),
  comparisonEmpty: document.getElementById('comparisonEmpty'),
  comparisonTableBody: document.getElementById('comparisonTableBody'),
  filterCategory: document.getElementById('filterCategory'),
  searchInput: document.getElementById('searchInput'),
  expensesTableBody: document.getElementById('expensesTableBody'),
  expensesEmpty: document.getElementById('expensesEmpty'),
  ledgerCount: document.getElementById('ledgerCount'),
  toast: document.getElementById('toast')
};

// Helpers
function getCurrentMonthISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getTodayISO() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatINR(num) {
  return `₹${Number(num || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatMonthName(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
}

function formatDisplayDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

let toastTimer;
function showToast(msg, isError = false) {
  el.toast.textContent = msg;
  el.toast.className = `fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl text-sm font-semibold shadow-lg ${
    isError ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white'
  }`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), 3000);
}

// 1. Load Analytics & Charts
async function loadAnalytics() {
  const res = await fetch(`/api/analytics?month=${encodeURIComponent(state.selectedMonth)}`);
  const data = await res.json();

  // Populate Month Dropdown
  el.monthSelect.innerHTML = data.availableMonths
    .map((m) => `<option value="${m}" ${m === state.selectedMonth ? 'selected' : ''}>${formatMonthName(m)}</option>`)
    .join('');

  // Render Top KPIs
  const { summary } = data;
  el.statCurrentTotal.textContent = formatINR(summary.currentTotal);
  el.statMonthLabel.textContent = data.selectedMonthLabel;

  el.statPreviousTotal.textContent = formatINR(summary.previousTotal);
  el.statPrevMonthLabel.textContent = data.previousMonthLabel;

  el.statTxCount.textContent = summary.totalCount;

  if (summary.overallPercentChange === null) {
    el.statOverallBadge.textContent = 'New month';
    el.statOverallBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600';
  } else if (summary.overallDiff < 0) {
    el.statOverallBadge.textContent = `↓ ${Math.abs(summary.overallPercentChange)}%`;
    el.statOverallBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700';
  } else if (summary.overallDiff > 0) {
    el.statOverallBadge.textContent = `↑ ${summary.overallPercentChange}%`;
    el.statOverallBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700';
  } else {
    el.statOverallBadge.textContent = '0% change';
    el.statOverallBadge.className = 'text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600';
  }

  if (summary.topCategory) {
    el.statTopCategory.textContent = summary.topCategory.category;
    el.statTopShare.textContent = `${formatINR(summary.topCategory.total)} (${summary.topCategory.sharePercent}% of spend)`;
  } else {
    el.statTopCategory.textContent = '—';
    el.statTopShare.textContent = 'No expenses yet';
  }

  renderInsights(data.insights);
  renderDoughnutChart(data.categoryBreakdown);
  renderComparisonChart(data.categoryComparison, data.selectedMonthLabel, data.previousMonthLabel);
  renderComparisonTable(data.categoryComparison);
}

function renderInsights(insights) {
  const styles = {
    good: {
      box: 'bg-emerald-50 border-emerald-200 text-emerald-950',
      badge: 'bg-emerald-600 text-white',
      icon: '↓ Saved'
    },
    warn: {
      box: 'bg-amber-50 border-amber-200 text-amber-950',
      badge: 'bg-amber-600 text-white',
      icon: '↑ Alert'
    },
    info: {
      box: 'bg-sky-50 border-sky-200 text-sky-950',
      badge: 'bg-sky-600 text-white',
      icon: '★ Stat'
    }
  };

  el.insightsGrid.innerHTML = insights
    .map((item) => {
      const s = styles[item.type] || styles.info;
      return `
        <div class="rounded-2xl border p-4 ${s.box} flex flex-col gap-1.5 shadow-sm">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${s.badge}">
              ${s.icon}
            </span>
          </div>
          <h3 class="text-sm font-extrabold leading-snug mt-0.5">${escapeHtml(item.title)}</h3>
          <p class="text-xs opacity-85 leading-relaxed">${escapeHtml(item.message)}</p>
        </div>
      `;
    })
    .join('');
}

function renderDoughnutChart(breakdown) {
  if (state.doughnutInstance) {
    state.doughnutInstance.destroy();
    state.doughnutInstance = null;
  }

  if (!breakdown.length) {
    el.doughnutEmpty.classList.remove('hidden');
    return;
  }

  el.doughnutEmpty.classList.add('hidden');

  const labels = breakdown.map((b) => b.category);
  const values = breakdown.map((b) => b.total);
  const colors = labels.map((cat) => CATEGORY_COLORS[cat] || '#64748B');

  state.doughnutInstance = new Chart(el.doughnutCanvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: colors,
          borderColor: '#FFFFFF',
          borderWidth: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '64%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 10, padding: 12, font: { size: 11, weight: '600' } }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.label}: ${formatINR(ctx.raw)}`
          }
        }
      }
    }
  });
}

function renderComparisonChart(comparison, currentLabel, prevLabel) {
  if (state.barInstance) {
    state.barInstance.destroy();
    state.barInstance = null;
  }

  if (!comparison.length) {
    el.comparisonEmpty.classList.remove('hidden');
    return;
  }

  el.comparisonEmpty.classList.add('hidden');

  const labels = comparison.map((c) => c.category);

  state.barInstance = new Chart(el.comparisonCanvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: prevLabel,
          data: comparison.map((c) => c.previous),
          backgroundColor: '#CBD5E1',
          borderRadius: 6
        },
        {
          label: currentLabel,
          data: comparison.map((c) => c.current),
          backgroundColor: '#10B981',
          borderRadius: 6
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          grid: { color: '#F1F5F9' },
          ticks: {
            font: { size: 11 },
            callback: (val) => `₹${val}`
          }
        },
        x: {
          grid: { display: false },
          ticks: { font: { size: 10, weight: '600' } }
        }
      },
      plugins: {
        legend: {
          position: 'bottom',
          labels: { boxWidth: 10, padding: 12, font: { size: 11, weight: '600' } }
        },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${formatINR(ctx.raw)}`
          }
        }
      }
    }
  });
}

function renderComparisonTable(comparison) {
  if (!comparison.length) {
    el.comparisonTableBody.innerHTML = `
      <tr><td colspan="4" class="py-6 text-center text-slate-400">No comparison data yet.</td></tr>
    `;
    return;
  }

  el.comparisonTableBody.innerHTML = comparison
    .map((row) => {
      let badge = `<span class="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">Same</span>`;

      if (row.trend === 'down' || row.trend === 'cleared') {
        const pct = row.percentChange !== null ? `${Math.abs(row.percentChange)}%` : '100%';
        badge = `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700">↓ ${pct} (${formatINR(Math.abs(row.diff))} saved)</span>`;
      } else if (row.trend === 'up') {
        badge = `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700">↑ ${row.percentChange}% (+${formatINR(row.diff)})</span>`;
      } else if (row.trend === 'new') {
        badge = `<span class="text-xs font-bold px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-700">New (+${formatINR(row.current)})</span>`;
      }

      const dotColor = CATEGORY_COLORS[row.category] || '#64748B';

      return `
        <tr class="hover:bg-slate-50/80">
          <td class="py-3 font-semibold text-slate-800 flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color:${dotColor}"></span>
            ${escapeHtml(row.category)}
          </td>
          <td class="py-3 text-right text-slate-500 font-medium">${formatINR(row.previous)}</td>
          <td class="py-3 text-right text-slate-900 font-bold">${formatINR(row.current)}</td>
          <td class="py-3 text-right">${badge}</td>
        </tr>
      `;
    })
    .join('');
}

// 2. Load Expenses Ledger
async function loadExpenses() {
  const params = new URLSearchParams({ month: state.selectedMonth });
  if (state.categoryFilter !== 'All') params.append('category', state.categoryFilter);
  if (state.searchTerm.trim()) params.append('search', state.searchTerm.trim());

  const res = await fetch(`/api/expenses?${params.toString()}`);
  const items = await res.json();

  el.ledgerCount.textContent = `${items.length} transaction(s) in ${formatMonthName(state.selectedMonth)}`;

  if (!items.length) {
    el.expensesTableBody.innerHTML = '';
    el.expensesEmpty.classList.remove('hidden');
    return;
  }

  el.expensesEmpty.classList.add('hidden');

  el.expensesTableBody.innerHTML = items
    .map((item) => {
      const dotColor = CATEGORY_COLORS[item.category] || '#64748B';
      return `
        <tr class="hover:bg-slate-50/80 transition">
          <td class="py-3.5 text-xs font-semibold text-slate-500 whitespace-nowrap">
            ${formatDisplayDate(item.expense_date)}
          </td>
          <td class="py-3.5">
            <div class="font-bold text-slate-900">${escapeHtml(item.title)}</div>
            ${item.notes ? `<div class="text-xs text-slate-400 mt-0.5">${escapeHtml(item.notes)}</div>` : ''}
          </td>
          <td class="py-3.5 whitespace-nowrap">
            <span class="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
              <span class="w-2 h-2 rounded-full" style="background-color:${dotColor}"></span>
              ${escapeHtml(item.category)}
            </span>
          </td>
          <td class="py-3.5 text-right font-extrabold text-slate-900 whitespace-nowrap">
            ${formatINR(item.amount)}
          </td>
          <td class="py-3.5 text-right whitespace-nowrap">
            <button type="button" data-delete-id="${item.id}"
              class="text-xs font-bold text-rose-600 hover:text-rose-800 hover:bg-rose-50 px-2.5 py-1 rounded-lg transition">
              Delete
            </button>
          </td>
        </tr>
      `;
    })
    .join('');
}

async function refreshDashboard() {
  await Promise.all([loadAnalytics(), loadExpenses()]);
}

// --- EVENT LISTENERS ---

// Add New Expense
el.addExpenseForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const payload = {
    title: el.expTitle.value.trim(),
    amount: Number(el.expAmount.value),
    category: el.expCategory.value,
    expense_date: el.expDate.value,
    notes: el.expNotes.value.trim()
  };

  el.btnAddExpense.disabled = true;
  el.btnAddExpense.textContent = 'Saving...';

  try {
    const res = await fetch('/api/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not save expense');

    // Automatically jump to the month of the logged expense so user sees it immediately
    state.selectedMonth = payload.expense_date.slice(0, 7);

    el.expTitle.value = '';
    el.expAmount.value = '';
    el.expNotes.value = '';

    showToast(`Logged ${formatINR(data.amount)} under ${data.category}!`);
    await refreshDashboard();
  } catch (err) {
    showToast(err.message, true);
  } finally {
    el.btnAddExpense.disabled = false;
    el.btnAddExpense.textContent = '+ Add Expense';
  }
});

// Delete Expense (Event Delegation)
el.expensesTableBody.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-delete-id]');
  if (!btn) return;

  const id = btn.dataset.deleteId;
  const res = await fetch(`/api/expenses/${id}`, { method: 'DELETE' });
  if (res.ok) {
    showToast('Expense deleted.');
    await refreshDashboard();
  } else {
    showToast('Failed to delete expense', true);
  }
});

// Month Switcher
el.monthSelect.addEventListener('change', async () => {
  state.selectedMonth = el.monthSelect.value;
  await refreshDashboard();
});

// Category Filter & Search
el.filterCategory.addEventListener('change', () => {
  state.categoryFilter = el.filterCategory.value;
  loadExpenses();
});

let searchDebounce;
el.searchInput.addEventListener('input', () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    state.searchTerm = el.searchInput.value;
    loadExpenses();
  }, 200);
});

// Boot App
el.expDate.value = getTodayISO();
refreshDashboard();