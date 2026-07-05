// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt     = n => '₹' + Number(Math.round(n)).toLocaleString('en-IN'); // for summary (keeps ₹)
const fmtNum  = n => Number(Math.round(n)).toLocaleString('en-IN');        // for table cells (no ₹)
const fmtR    = n => n.toFixed(2) + '%';

// Converts a number to an Indian-system words string
// Converts a positive integer to Indian-English words (Indian number system).
// Handles up to 999 Crore 99 Lakh 99 Thousand 999.
// e.g. 2500000 → "Twenty Five Lakhs"  |  60000 → "Sixty Thousand"  |  1 → "One Rupee"
function numToWords(n) {
  n = Math.round(n);
  if (!n || n <= 0) return '';

  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
                'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
                'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  // Convert a number 1–999 to words
  function below1000(num) {
    if (num === 0) return '';
    if (num < 20)  return ones[num];
    if (num < 100) return tens[Math.floor(num / 10)] + (num % 10 ? ' ' + ones[num % 10] : '');
    const h = Math.floor(num / 100);
    const rest = num % 100;
    return ones[h] + ' Hundred' + (rest ? ' ' + below1000(rest) : '');
  }

  const cr  = Math.floor(n / 1e7);
  const lac = Math.floor((n % 1e7) / 1e5);
  const th  = Math.floor((n % 1e5) / 1e3);
  const rem = n % 1e3;

  const parts = [];
  if (cr)  parts.push(below1000(cr)  + (cr  === 1 ? ' Crore'    : ' Crores'));
  if (lac) parts.push(below1000(lac) + (lac === 1 ? ' Lakh'     : ' Lakhs'));
  if (th)  parts.push(below1000(th)  + (th  === 1 ? ' Thousand' : ' Thousand'));
  if (rem) parts.push(below1000(rem) + (rem === 1 ? ' Rupee'    : ' Rupees'));
  return parts.join(' ');
}

function setAmountWords(elId, value) {
  const el = document.getElementById(elId);
  if (el) el.textContent = numToWords(parseFloat(value) || 0);
}

// Returns a "YYYY-MM" string for the month that is `offset` months after the given "YYYY-MM" string
function addMonths(ym, offset) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Converts a "YYYY-MM" string to a 1-based month index relative to disbursement "YYYY-MM"
// Returns null if date is before disbursement
function ymToMonthIndex(ym, disbursementYM) {
  const [dy, dm] = disbursementYM.split('-').map(Number);
  const [y,  m]  = ym.split('-').map(Number);
  const diff = (y - dy) * 12 + (m - dm) + 1; // +1 → disbursement month = month 1
  return diff >= 1 ? diff : null;
}

// Converts a 0-based row index to a display label like "Jan 2024"
function monthLabel(disbursementYM, monthIndex) {
  // monthIndex is 1-based (month 1 = disbursement month)
  const [y, m] = disbursementYM.split('-').map(Number);
  const d = new Date(y, m - 1 + monthIndex - 1, 1);
  return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

// ── Tenure label ──────────────────────────────────────────────────────────────
function getTenureMonths() {
  const y = Math.max(0, parseInt(document.getElementById('tenureYears').value) || 0);
  const m = Math.max(0, parseInt(document.getElementById('tenureExtraMonths').value) || 0);
  return y * 12 + m;
}

function updateTenureLabel() {
  const total = getTenureMonths();
  const y = Math.floor(total / 12);
  const m = total % 12;
  let label = `${total} month${total !== 1 ? 's' : ''}`;
  if (y > 0 && m > 0)  label += ` (${y} yr ${m} mo)`;
  else if (y > 0)       label += ` (${y} year${y !== 1 ? 's' : ''})`;
  document.getElementById('tenureTotal').innerHTML = `Total: <strong>${label}</strong>`;
  document.getElementById('tenureErr').style.display = total < 1 ? 'block' : 'none';
}

// ── Loan amount words ─────────────────────────────────────────────────────────
document.getElementById('loanAmount').addEventListener('input', function () {
  setAmountWords('loanAmountWords', this.value);
});
// Initialise on load
setAmountWords('loanAmountWords', document.getElementById('loanAmount').value);

document.getElementById('tenureYears').addEventListener('input', updateTenureLabel);
document.getElementById('tenureExtraMonths').addEventListener('input', updateTenureLabel);
document.getElementById('tenureExtraMonths').addEventListener('change', function () {
  this.value = Math.min(11, Math.max(0, parseInt(this.value) || 0));
  updateTenureLabel();
});

// ── Disbursement date → update rate band default dates ─────────────────────
document.getElementById('startDate').addEventListener('change', function () {
  // Push first rate band date to match new disbursement
  if (rateBands.length > 0) {
    rateBands[0].fromYM = this.value;
  }
  renderRateBands();
});

// ── Prepayment mode toggle ────────────────────────────────────────────────────
let prepayMode = 'tenure'; // 'tenure' | 'emi'

document.getElementById('prepayModeGroup').addEventListener('click', e => {
  const btn = e.target.closest('.toggle-btn');
  if (!btn) return;
  prepayMode = btn.dataset.mode;
  document.querySelectorAll('.toggle-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === prepayMode));
});

// ── Rate Bands ────────────────────────────────────────────────────────────────
// Store dates as "YYYY-MM" strings; convert to month index at calc time
let rateBands = [
  { fromYM: '2024-01', rate: 8.5  },
  { fromYM: '2029-01', rate: 9.0  },
  { fromYM: '2034-01', rate: 8.75 },
];

function renderRateBands() {
  document.getElementById('rateBands').innerHTML = rateBands.map((b, i) =>
    `<div class="row-grid">
      <input type="month" value="${b.fromYM}"
             data-rb="${i}" data-f="fromYM" />
      <input type="number" value="${b.rate}" min="0.01" max="100" step="0.05"
             data-rb="${i}" data-f="rate" placeholder="Rate %" />
      <button class="btn-icon" data-del-rb="${i}" title="Remove">&#x2715;</button>
    </div>`
  ).join('');
}

document.getElementById('rateBands').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.rb === undefined) return;
  const i = +t.dataset.rb, f = t.dataset.f;
  if (f === 'rate') {
    const val = parseFloat(t.value);
    t.classList.toggle('invalid', isNaN(val) || val <= 0);
    if (!isNaN(val) && val > 0) rateBands[i][f] = val;
  } else {
    rateBands[i][f] = t.value;
    t.classList.toggle('invalid', !t.value);
  }
});
document.getElementById('rateBands').addEventListener('click', e => {
  const btn = e.target.closest('[data-del-rb]'); if (!btn) return;
  if (rateBands.length === 1) { showAlert('alertRates', 'At least one rate band is required.'); return; }
  rateBands.splice(+btn.dataset.delRb, 1);
  renderRateBands();
  hideAlert('alertRates');
});
document.getElementById('btnAddRate').addEventListener('click', () => {
  const last = rateBands[rateBands.length - 1];
  const nextYM = addMonths(last.fromYM, 12);
  rateBands.push({ fromYM: nextYM, rate: last.rate });
  renderRateBands();
  document.querySelectorAll('#rateBands .row-grid').item(rateBands.length - 1)
    ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

// ── Prepayments ───────────────────────────────────────────────────────────────
let prepayments = [];

function renderPrepayments() {
  const el = document.getElementById('prepayList');
  if (!prepayments.length) {
    el.innerHTML = '<div style="font-size:12px;color:#8b949e;margin-bottom:8px;">No prepayments added yet.</div>';
    return;
  }
  el.innerHTML = prepayments.map((p, i) =>
    `<div class="row-grid">
      <input type="month" value="${p.dateYM}"
             data-pp="${i}" data-f="dateYM" />
      <div style="display:flex;flex-direction:column;gap:2px;min-width:0">
        <input type="number" value="${p.amount}" min="1" step="1000"
               data-pp="${i}" data-f="amount" placeholder="Amount ₹" />
        <span class="amount-words" data-pp-words="${i}">${numToWords(p.amount)}</span>
      </div>
      <button class="btn-icon" data-del-pp="${i}" title="Remove">&#x2715;</button>
    </div>`
  ).join('');
}

document.getElementById('prepayList').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.pp === undefined) return;
  const i = +t.dataset.pp, f = t.dataset.f;
  if (f === 'amount') {
    const val = parseFloat(t.value);
    t.classList.toggle('invalid', isNaN(val) || val <= 0);
    if (!isNaN(val) && val > 0) {
      prepayments[i][f] = val;
      const w = document.querySelector(`[data-pp-words="${i}"]`);
      if (w) w.textContent = numToWords(val);
    }
  } else {
    prepayments[i][f] = t.value;
    t.classList.toggle('invalid', !t.value);
  }
});
document.getElementById('prepayList').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.pp === undefined || t.dataset.f !== 'amount') return;
  const w = document.querySelector(`[data-pp-words="${t.dataset.pp}"]`);
  if (w) w.textContent = numToWords(parseFloat(t.value) || 0);
});
document.getElementById('prepayList').addEventListener('click', e => {
  const btn = e.target.closest('[data-del-pp]'); if (!btn) return;
  prepayments.splice(+btn.dataset.delPp, 1);
  renderPrepayments();
});
document.getElementById('btnAddPrepay').addEventListener('click', () => {
  const disbYM = document.getElementById('startDate').value || '2024-01';
  const last   = prepayments[prepayments.length - 1];
  const baseYM = last ? addMonths(last.dateYM, 12) : addMonths(disbYM, 11);
  prepayments.push({ dateYM: baseYM, amount: 100000 });
  renderPrepayments();
  document.querySelectorAll('#prepayList .row-grid').item(prepayments.length - 1)
    ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

// ── Alert helpers ─────────────────────────────────────────────────────────────
function showAlert(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg; el.classList.add('show');
}
function hideAlert(id) {
  document.getElementById(id).classList.remove('show');
}

// ── Core EMI Formula ──────────────────────────────────────────────────────────
function calcEMI(principal, annualRate, remainingMonths) {
  if (remainingMonths <= 0 || principal <= 0) return 0;
  if (annualRate === 0) return principal / remainingMonths;
  const r = annualRate / 100 / 12;
  return principal * r * Math.pow(1 + r, remainingMonths) / (Math.pow(1 + r, remainingMonths) - 1);
}

// ── Rate lookup ───────────────────────────────────────────────────────────────
function getRateForMonth(month, bands) {
  // bands already sorted by .from (month index) at call site
  let rate = bands[0].rate;
  for (const b of bands) {
    if (b.from <= month) rate = b.rate;
    else break;
  }
  return rate;
}

// ── Validation ────────────────────────────────────────────────────────────────
function validateInputs(loanAmount, tenure, disbYM, rawBands, rawPrepays) {
  const errors = [];
  if (!loanAmount || loanAmount <= 0) errors.push('Loan amount must be positive.');
  if (!tenure || tenure < 1)          errors.push('Tenure must be at least 1 month.');
  if (!disbYM)                        errors.push('Disbursement date is required.');

  // Convert band dates → month indices
  const convertedBands = rawBands.map(b => ({
    fromYM: b.fromYM,
    from:   ymToMonthIndex(b.fromYM, disbYM),
    rate:   b.rate,
  }));

  for (const b of convertedBands) {
    if (!b.fromYM)       { errors.push('A rate band is missing a date.'); continue; }
    if (b.from === null) { errors.push(`Rate band date ${b.fromYM} is before the disbursement date.`); continue; }
    if (b.rate <= 0)     errors.push(`Interest rate must be > 0 (found ${b.rate}).`);
    if (b.from > tenure) errors.push(`Rate band ${b.fromYM} is beyond the loan tenure.`);
  }

  const sortedBands = [...convertedBands].filter(b => b.from !== null).sort((a, b) => a.from - b.from);
  if (sortedBands[0]?.from !== 1)
    errors.push('First rate band must be the disbursement month.');
  const fromVals = convertedBands.map(b => b.fromYM);
  if (new Set(fromVals).size !== fromVals.length)
    errors.push('Rate bands have duplicate dates. Each must be unique.');

  // Convert prepayment dates → month indices
  for (const p of rawPrepays) {
    if (!p.dateYM) { errors.push('A prepayment is missing a date.'); continue; }
    const idx = ymToMonthIndex(p.dateYM, disbYM);
    if (idx === null) { errors.push(`Prepayment date ${p.dateYM} is before the disbursement date.`); continue; }
    if (idx > tenure) errors.push(`Prepayment date ${p.dateYM} is beyond the loan tenure.`);
    if (p.amount <= 0) errors.push(`Prepayment amount must be > 0.`);
  }

  return errors;
}

// ── Amortization Engine ───────────────────────────────────────────────────────
function buildSchedule(loanAmount, tenureMonths, sortedBands, prepayMap, disbYM, mode, currentMonthIdx) {
  // mode: 'tenure' → EMI is fixed for the life of the loan (set once at start);
  //                   rate changes only affect how fast principal reduces;
  //                   prepayments + rate changes both shorten tenure, never EMI
  // mode: 'emi'    → EMI recalcs on every rate change AND after every prepayment;
  //                   tenure stays fixed at original value
  // currentMonthIdx: 1-based index of today's month; rows ≤ this are "past"

  let principal = loanAmount;
  let prevRate  = null;
  // 'tenure': EMI locked at initial value, never changes
  // 'emi':    EMI recalculated whenever rate or principal changes
  let emi = calcEMI(principal, sortedBands[0].rate, tenureMonths);

  const schedule    = [];
  let totalInterest = 0;
  let totalPrepaid  = 0;

  // 'tenure' mode: loan may extend beyond original tenure if rate hikes mean EMI
  // no longer covers principal. Cap at 2× original tenure to prevent infinite loop.
  const maxMonths = mode === 'tenure' ? tenureMonths * 2 : tenureMonths;

  for (let month = 1; month <= maxMonths; month++) {
    if (principal <= 0.01) break;

    // monthsLeft: months after this one on the original schedule (used by 'emi' mode)
    const monthsLeft = tenureMonths - month;

    const rate    = getRateForMonth(month, sortedBands);
    const rateDir = (prevRate !== null && rate !== prevRate)
                      ? (rate > prevRate ? 'up' : 'down')
                      : null;

    // 'emi' mode only: recalculate EMI on a rate change
    if (rateDir && mode === 'emi') {
      emi = calcEMI(principal, rate, monthsLeft + 1);
    }
    prevRate = rate;

    const interest      = principal * (rate / 100 / 12);
    // Guard: final month — emi may be fractionally less than interest due to rounding
    const principalPart = Math.max(0, Math.min(emi - interest, principal));
    principal          -= principalPart;
    totalInterest      += interest;

    // Apply prepayment (only past/present months are in prepayMap)
    const prepaidRaw = prepayMap[month] || 0;
    const prepaid    = Math.min(prepaidRaw, principal);
    principal       -= prepaid;
    totalPrepaid    += prepaid;

    schedule.push({
      month,
      label:       monthLabel(disbYM, month),
      rate,
      rateDir,
      emi,
      interest,
      principal:   principalPart,
      prepaid,
      closing:     principal,
      isPast:      currentMonthIdx > 0 && month <= currentMonthIdx,
    });

    // 'emi' mode only: recalculate EMI after a prepayment to spread balance over remaining months
    if (mode === 'emi' && prepaid > 0 && principal > 0.01 && monthsLeft > 0) {
      emi = calcEMI(principal, rate, monthsLeft);
    }
    // 'tenure' mode: emi never changes — principal just clears sooner
  }

  return { schedule, totalInterest, totalPrepaid };
}

// ── Calculate & Render ────────────────────────────────────────────────────────
document.getElementById('btnCalc').addEventListener('click', calculate);

function calculate() {
  // Flush any unsynced DOM values
  document.querySelectorAll('#rateBands [data-rb]').forEach(inp => {
    const i = +inp.dataset.rb, f = inp.dataset.f;
    rateBands[i][f] = f === 'rate' ? parseFloat(inp.value) : inp.value;
  });
  document.querySelectorAll('#prepayList [data-pp]').forEach(inp => {
    const i = +inp.dataset.pp, f = inp.dataset.f;
    prepayments[i][f] = f === 'amount' ? parseFloat(inp.value) : inp.value;
  });

  const loanAmount = parseFloat(document.getElementById('loanAmount').value);
  const tenure     = getTenureMonths();
  const disbYM     = document.getElementById('startDate').value;

  const errors = validateInputs(loanAmount, tenure, disbYM, rateBands, prepayments);
  if (errors.length) {
    showAlert('alertRates', errors.join(' | '));
    return;
  }
  hideAlert('alertRates');
  hideAlert('alertPrepay');

  // Convert band dates → sorted month-index bands
  const sortedBands = rateBands
    .map(b => ({ from: ymToMonthIndex(b.fromYM, disbYM), rate: b.rate }))
    .sort((a, b) => a.from - b.from);

  // Current month index relative to disbursement (today)
  const now = new Date();
  const todayYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentMonthIdx = ymToMonthIndex(todayYM, disbYM) || 0;

  // Build prepayment map: month index → total amount (all dates, past and future)
  const prepayMap = {};
  for (const p of prepayments) {
    const idx = ymToMonthIndex(p.dateYM, disbYM);
    if (idx && idx >= 1 && idx <= tenure) {
      prepayMap[idx] = (prepayMap[idx] || 0) + p.amount;
    }
  }

  const { schedule, totalInterest, totalPrepaid } =
    buildSchedule(loanAmount, tenure, sortedBands, prepayMap, disbYM, prepayMode, currentMonthIdx);

  // Save for export functions
  lastSchedule  = schedule;
  lastInputSnap = {
    loanAmount, tenure, disbYM, prepayMode,
    rateBands:   rateBands.map(b => ({ fromYM: b.fromYM, rate: b.rate })),
    prepayments: prepayments.map(p => ({ dateYM: p.dateYM, amount: p.amount })),
  };

  const actualMonths = schedule.length;
  const totalPaid    = loanAmount + totalInterest;
  const savedMonths  = tenure - actualMonths;
  const firstEMI     = schedule[0]?.emi || 0;
  const lastEMI      = schedule[schedule.length - 1]?.emi || 0;
  const pPct         = (loanAmount     / totalPaid * 100).toFixed(1);
  const iPct         = (totalInterest  / totalPaid * 100).toFixed(1);
  const prePct       = totalPrepaid > 0 ? (totalPrepaid / loanAmount * 100).toFixed(1) : 0;

  const fmtTenure = t => {
    const y = Math.floor(t / 12), m = t % 12;
    if (y > 0 && m > 0) return `${y} yr ${m} mo`;
    if (y > 0)          return `${y} year${y !== 1 ? 's' : ''}`;
    return `${m} month${m !== 1 ? 's' : ''}`;
  };

  const modeLabel = prepayMode === 'tenure'
    ? (savedMonths > 0 ? `<span style="color:#16a34a">&#x2193; Saved ${savedMonths} month${savedMonths > 1 ? 's' : ''}</span>` : '')
    : (totalPrepaid > 0 && Math.abs(firstEMI - lastEMI) > 1
        ? `<span style="color:#16a34a">EMI reduced to ₹${fmtNum(lastEMI)}</span>`
        : '');

  document.getElementById('resultsArea').innerHTML = `
    <div class="result-card">
      <div class="result-card-title">
        Summary
        <span style="font-size:11px;font-weight:600;color:#64748b;text-transform:none;letter-spacing:0;margin-left:auto">
          Mode: <span style="color:#2563eb">${prepayMode === 'tenure' ? 'Reduce Tenure' : 'Reduce EMI'}</span>
        </span>
      </div>
      <div class="summary-grid">
        <div class="stat">
          <div class="stat-label">Loan Amount</div>
          <div class="stat-value accent">${fmt(loanAmount)}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Total Interest</div>
          <div class="stat-value red">${fmt(totalInterest)}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Total Paid</div>
          <div class="stat-value">${fmt(totalPaid)}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Initial EMI</div>
          <div class="stat-value">${fmt(firstEMI)}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Original Tenure</div>
          <div class="stat-value" style="font-size:17px">${fmtTenure(tenure)} <span style="font-size:12px;color:#94a3b8">(${tenure} months)</span></div>
        </div>
        <div class="stat">
          <div class="stat-label">Actual Tenure</div>
          <div class="stat-value green" style="font-size:17px">
            ${fmtTenure(actualMonths)} <span style="font-size:12px">(${actualMonths} months)</span>
            <div style="font-size:12px;margin-top:3px">${modeLabel}</div>
          </div>
        </div>
      </div>

      <div class="bar-section">
        <div class="bar-section-label">Payment Breakdown</div>
        <div class="bar-wrap">
          <div class="bar-principal" style="width:${pPct}%"></div>
          <div class="bar-interest"  style="width:${iPct}%"></div>
        </div>
        <div class="bar-legend">
          <div class="legend-item"><div class="legend-dot" style="background:#3b82f6"></div>Principal ${pPct}%</div>
          <div class="legend-item"><div class="legend-dot" style="background:#f97316"></div>Interest ${iPct}%</div>
          ${totalPrepaid > 0 ? `<div class="legend-item"><div class="legend-dot" style="background:#16a34a"></div>Prepaid ${prePct}% of principal</div>` : ''}
        </div>
      </div>
    </div>

    <div class="result-card">
      <div class="result-card-title">
        Amortization Schedule <span style="font-size:11px;font-weight:400;color:#94a3b8;text-transform:none;letter-spacing:0;">(₹ in INR)</span>
        <span style="font-size:11px;font-weight:400;color:#94a3b8;text-transform:none;letter-spacing:0;margin-left:auto">
          ${actualMonths} rows &nbsp;|&nbsp;
          <span style="background:#fff1f0;border:1px solid #fca5a5;border-radius:3px;padding:1px 6px;font-size:10px;color:#b91c1c;font-weight:700">&#x25B2; Rate Up</span>
          &nbsp;
          <span style="background:#f0fdf4;border:1px solid #86efac;border-radius:3px;padding:1px 6px;font-size:10px;color:#15803d;font-weight:700">&#x25BC; Rate Down</span>
          &nbsp;
          <span style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:3px;padding:1px 6px;font-size:10px;color:#2563eb;font-weight:700">Prepayment</span>
        </span>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            <th>Month</th><th>Date</th><th>Rate</th>
            <th>EMI</th><th>Principal</th><th>Interest</th>
            <th>Prepayment</th><th>Balance</th>
          </tr></thead>
          <tbody>${(() => {
            // Pre-compute totals for past rows (actuals paid so far)
            const pastRows = schedule.filter(r => r.isPast);
            const hasPast  = pastRows.length > 0;
            const pastEMI       = pastRows.reduce((s, r) => s + r.emi, 0);
            const pastPrincipal = pastRows.reduce((s, r) => s + r.principal, 0);
            const pastInterest  = pastRows.reduce((s, r) => s + r.interest, 0);
            const pastPrepaid   = pastRows.reduce((s, r) => s + r.prepaid, 0);
            const pastBalance   = pastRows.length > 0 ? pastRows[pastRows.length - 1].closing : 0;

            return schedule.map((r, i) => {
            // Insert totals + "Today" separator just before the first future row
            const isTransition = r.isPast === false && (i === 0 || schedule[i - 1].isPast === true);
            const sep = isTransition
              ? (hasPast ? `<tr class="total-row">
                  <td style="text-align:left" colspan="2">Paid to Date</td>
                  <td></td>
                  <td>${fmtNum(pastEMI)}</td>
                  <td>${fmtNum(pastPrincipal)}</td>
                  <td>${fmtNum(pastInterest)}</td>
                  <td class="prepay-badge">${pastPrepaid > 0 ? fmtNum(pastPrepaid) : '&#x2014;'}</td>
                  <td>${fmtNum(Math.max(0, pastBalance))}</td>
                </tr>` : '')
                + `<tr class="today-sep"><td colspan="8"><span>&#x2015; Future Projections &#x2015;</span></td></tr>`
              : '';
            return sep + `
            <tr class="${[r.closing <= 0.01 ? 'loan-closed' : '', r.rateDir ? 'rate-change' : '', r.prepaid > 0 ? 'prepaid' : '', !r.isPast ? 'future-row' : ''].filter(Boolean).join(' ')}">
              <td>${r.month}</td>
              <td>${r.label}${r.rateDir === 'up' ? ' <span class="badge badge-rate badge-rate-up">&#x25B2; Rate Up</span>' : r.rateDir === 'down' ? ' <span class="badge badge-rate badge-rate-down">&#x25BC; Rate Down</span>' : ''}</td>
              <td class="rate-badge">${fmtR(r.rate)}</td>
              <td>${fmtNum(r.emi)}</td>
              <td>${fmtNum(r.principal)}</td>
              <td>${fmtNum(r.interest)}</td>
              <td class="prepay-badge">${r.prepaid > 0 ? fmtNum(r.prepaid) : '&#x2014;'}</td>
              <td><strong>${fmtNum(Math.max(0, r.closing))}</strong></td>
            </tr>`;
            }).join('');
          })()}</tbody>
        </table>
      </div>
    </div>`;
}

// ── Saved schedule & input snapshot (populated by calculate()) ────────────────
let lastSchedule  = null;
let lastInputSnap = null;

// ── Export Excel (SheetJS) ────────────────────────────────────────────────────
// Produces a two-sheet .xlsx:
//   Sheet 1 "Inputs"   — loan config, rate bands, prepayments
//   Sheet 2 "Schedule" — full amortization table
//
// All YYYY-MM date strings are written as explicit string cells ({ t:'s' })
// so Excel never auto-converts them to date serial numbers.
function exportExcel() {
  if (!lastSchedule) { alert('Calculate the schedule first.'); return; }
  if (typeof XLSX === 'undefined') { alert('SheetJS library not loaded. Check your internet connection.'); return; }

  const snap = lastInputSnap || {};
  const wb   = XLSX.utils.book_new();

  // Helper: force a value to be written as a plain string cell
  const str = v => ({ t: 's', v: String(v) });

  // ── Sheet 1: Inputs ──
  const inputsData = [
    ['Loan Amount (Rs)',          Math.round(snap.loanAmount || 0)],
    ['Disbursement Date',         str(snap.disbYM || '')],
    ['Original Tenure (months)',  snap.tenure || 0],
    ['Prepayment Mode',           str(snap.prepayMode || '')],
    [],
    [str('INTEREST RATE BANDS')],
    ['Effective From', 'Annual Rate (%)'],
    ...(snap.rateBands || []).map(b => [str(b.fromYM), b.rate]),
    [],
    [str('PREPAYMENTS')],
    ['Date', 'Amount (Rs)'],
    ...(snap.prepayments && snap.prepayments.length
        ? snap.prepayments.map(p => [str(p.dateYM), Math.round(p.amount)])
        : [[str('(none)'), '']]),
  ];
  const wsInputs = XLSX.utils.aoa_to_sheet(inputsData);
  wsInputs['!cols'] = [{ wch: 28 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsInputs, 'Inputs');

  // ── Sheet 2: Schedule ──
  const schedData = [
    ['Month', 'Date', 'Rate (%)', 'EMI (Rs)', 'Principal (Rs)', 'Interest (Rs)', 'Prepayment (Rs)', 'Balance (Rs)'],
    ...lastSchedule.map(r => [
      r.month, str(r.label), +r.rate.toFixed(2),
      Math.round(r.emi), Math.round(r.principal), Math.round(r.interest),
      r.prepaid > 0 ? Math.round(r.prepaid) : '',
      Math.round(Math.max(0, r.closing)),
    ]),
  ];
  const wsSchedule = XLSX.utils.aoa_to_sheet(schedData);
  wsSchedule['!cols'] = [
    { wch: 7 }, { wch: 12 }, { wch: 10 }, { wch: 13 },
    { wch: 15 }, { wch: 14 }, { wch: 15 }, { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSchedule, 'Schedule');

  XLSX.writeFile(wb, 'EMI_Schedule.xlsx');
}

// ── Import Excel (SheetJS) ────────────────────────────────────────────────────
// Reads both "Inputs" and "Schedule" sheets exported by this app.
function importExcel(file) {
  if (typeof XLSX === 'undefined') { alert('SheetJS library not loaded. Check your internet connection.'); return; }

  const reader = new FileReader();
  reader.onload = e => {
    try {
      const wb = XLSX.read(e.target.result, { type: 'array', cellDates: false });

      // Converts an Excel date serial (e.g. 45292) to "YYYY-MM" string.
      // Used as a safety net in case Excel converted a date cell despite { t:'s' }.
      function serialToYM(v) {
        if (typeof v === 'string' && /^\d{4}-\d{2}/.test(v)) return v.slice(0, 7);
        if (typeof v === 'number') {
          // Excel epoch: Jan 0 1900 = serial 0; JS Date epoch is 1970-01-01
          const d = new Date(Math.round((v - 25569) * 86400 * 1000));
          return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
        }
        return String(v).trim().slice(0, 7);
      }

      // ── 1. Inputs sheet ──────────────────────────────────────────────────────
      const ws = wb.Sheets['Inputs'];
      if (!ws) { alert('Sheet "Inputs" not found in the workbook.\nMake sure you are importing a file exported by this app.'); return; }

      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });

      // Parse key-value header rows (rows 0-3)
      const kv = {};
      rows.slice(0, 4).forEach(r => { if (r[0]) kv[String(r[0]).trim()] = r[1]; });

      if (kv['Loan Amount (Rs)'])          document.getElementById('loanAmount').value = +kv['Loan Amount (Rs)'];
      if (kv['Disbursement Date'])          document.getElementById('startDate').value  = serialToYM(kv['Disbursement Date']);
      if (kv['Original Tenure (months)']) {
        const t = +kv['Original Tenure (months)'];
        document.getElementById('tenureYears').value       = Math.floor(t / 12);
        document.getElementById('tenureExtraMonths').value = t % 12;
      }
      if (kv['Prepayment Mode']) {
        const mode = String(kv['Prepayment Mode']).trim().toLowerCase();
        if (mode === 'emi' || mode === 'tenure') {
          prepayMode = mode;
          document.querySelectorAll('.toggle-btn').forEach(b =>
            b.classList.toggle('active', b.dataset.mode === prepayMode));
        }
      }

      // Rate bands — use serialToYM so date serials are handled
      const rbHeaderIdx = rows.findIndex(r => String(r[0]).trim() === 'Effective From');
      if (rbHeaderIdx !== -1) {
        const newBands = [];
        for (let i = rbHeaderIdx + 1; i < rows.length; i++) {
          const [from, rate] = rows[i];
          if (from === '' || from === undefined) break;
          const fromStr = String(from).trim();
          if (fromStr === 'PREPAYMENTS') break;
          const ym = typeof from === 'number' ? serialToYM(from) : fromStr;
          const r  = parseFloat(rate);
          if (ym && !isNaN(r)) newBands.push({ fromYM: ym, rate: r });
        }
        if (newBands.length) { rateBands = newBands; renderRateBands(); }
      }

      // Prepayments — use serialToYM so date serials are handled
      const ppSectionIdx = rows.findIndex(r => String(r[0]).trim() === 'PREPAYMENTS');
      if (ppSectionIdx !== -1) {
        const ppHeaderIdx = rows.findIndex((r, i) => i > ppSectionIdx && String(r[0]).trim() === 'Date');
        if (ppHeaderIdx !== -1) {
          const newPP = [];
          for (let i = ppHeaderIdx + 1; i < rows.length; i++) {
            const [date, amount] = rows[i];
            if (date === '' || date === undefined) break;
            const dateStr = String(date).trim();
            if (dateStr === '(none)') break;
            const ym = typeof date === 'number' ? serialToYM(date) : dateStr;
            const am = parseFloat(amount);
            if (ym && !isNaN(am) && am > 0) newPP.push({ dateYM: ym, amount: am });
          }
          prepayments = newPP;
          renderPrepayments();
        }
      }

      updateTenureLabel();

      // ── 2. Schedule sheet ────────────────────────────────────────────────────
      const wsS = wb.Sheets['Schedule'];
      if (wsS) {
        // Header: Month | Date | Rate (%) | EMI (Rs) | Principal (Rs) | Interest (Rs) | Prepayment (Rs) | Balance (Rs)
        const sRows = XLSX.utils.sheet_to_json(wsS, { header: 1, defval: '', raw: true });
        // sRows[0] is the header row; data starts at index 1
        const scheduleFromFile = [];
        for (let i = 1; i < sRows.length; i++) {
          const [month, label, rate, emi, principal, interest, prepaid, closing] = sRows[i];
          if (!month || isNaN(+month)) continue;
          scheduleFromFile.push({
            month:       +month,
            label:       String(label),
            rate:        parseFloat(rate),
            rateDir: i > 1 && parseFloat(rate) !== parseFloat(sRows[i - 1][2])
                       ? (parseFloat(rate) > parseFloat(sRows[i - 1][2]) ? 'up' : 'down')
                       : null,
            emi:         +emi,
            principal:   +principal,
            interest:    +interest,
            prepaid:     prepaid !== '' && prepaid !== undefined ? +prepaid : 0,
            closing:     +closing,
          });
        }

        if (scheduleFromFile.length) {
          // Rebuild the saved state so export still works
          lastSchedule  = scheduleFromFile;
          lastInputSnap = {
            loanAmount:  +kv['Loan Amount (Rs)'] || 0,
            disbYM:      serialToYM(kv['Disbursement Date']),
            tenure:      +kv['Original Tenure (months)'] || 0,
            prepayMode,
            rateBands:   rateBands.map(b => ({ fromYM: b.fromYM, rate: b.rate })),
            prepayments: prepayments.map(p => ({ dateYM: p.dateYM, amount: p.amount })),
          };

          // Re-run calculate() so the results panel is fully rendered
          calculate();
          showToast('Inputs & schedule imported from Excel.');
          return;
        }
      }

      // No Schedule sheet or empty — just confirm inputs loaded
      showToast('Inputs imported from Excel. Click Calculate to generate the schedule.');
    } catch (err) {
      alert('Failed to read Excel file: ' + err.message);
    }
  };
  reader.readAsArrayBuffer(file);
}

// ── Toast helper ──────────────────────────────────────────────────────────────
function showToast(msg) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

// ── Wire up buttons ───────────────────────────────────────────────────────────
document.getElementById('btnExportXLSX').addEventListener('click', exportExcel);
document.getElementById('btnImportXLSX').addEventListener('change', e => {
  if (e.target.files[0]) { importExcel(e.target.files[0]); e.target.value = ''; }
});
document.getElementById('btnImportXLSX2').addEventListener('change', e => {
  if (e.target.files[0]) { importExcel(e.target.files[0]); e.target.value = ''; }
});

// ── Init ──────────────────────────────────────────────────────────────────────
renderRateBands();
renderPrepayments();
updateTenureLabel();
