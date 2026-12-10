import {
  ACTIVE_EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  type ExpenseCategory,
  type ExpenseRecord,
  type HarvestRecord,
  type Shareholder,
} from '../types/treasury';

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 2,
});

export function formatIDR(value: number): string {
  if (!Number.isFinite(value)) return 'Rp 0';
  return idrFormatter.format(Math.round(value));
}

export function formatKaleng(cans: number): string {
  if (!Number.isFinite(cans)) return '0 kaleng';
  return `${numberFormatter.format(cans)} kaleng`;
}

export function formatDateID(isoDate: string): string {
  if (!isoDate || isoDate.length < 10) return isoDate || '-';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const dateObj = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(dateObj);
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthStartISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function calculateFinancialSummary(
  harvests: HarvestRecord[],
  expenses: ExpenseRecord[],
  shareholders: Shareholder[]
) {
  const totalCans = harvests.reduce((sum, h) => sum + (h.canCount || 0), 0);
  const totalRevenue = harvests.reduce((sum, h) => sum + h.totalRevenue, 0);
  const verifiedRevenue = harvests
    .filter((h) => h.status === 'verified')
    .reduce((sum, h) => sum + h.totalRevenue, 0);

  const nonGuardExpenses = expenses
    .filter((e) => e.category !== 'upah_jaga_kebun')
    .reduce((sum, e) => sum + e.amount, 0);
  const guardPaidExpenses = expenses
    .filter((e) => e.category === 'upah_jaga_kebun')
    .reduce((sum, e) => sum + e.amount, 0);

  const netHarvestResult = totalRevenue - nonGuardExpenses;
  const guardShareAmount = Math.max(0, Math.round(netHarvestResult / 2));
  const guardRemainingPayable = Math.max(0, guardShareAmount - guardPaidExpenses);
  const effectiveGuardCost = Math.max(guardShareAmount, guardPaidExpenses);

  const totalExpenses = nonGuardExpenses + effectiveGuardCost;
  const totalPickingExpenseCans = expenses
    .filter((e) => e.category === 'upah_petik')
    .reduce((sum, e) => sum + (e.canCount || 0), 0);
  const netProfit = netHarvestResult - effectiveGuardCost;
  const avgPricePerCan = totalCans > 0 ? totalRevenue / totalCans : 0;
  const profitMarginPct = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

  const categoriesToShow: ExpenseCategory[] = [...ACTIVE_EXPENSE_CATEGORIES];
  if (expenses.some((e) => e.category === 'upah_panen')) {
    categoriesToShow.push('upah_panen');
  }

  const expenseByCategory = categoriesToShow.map((cat) => {
    const amount =
      cat === 'upah_jaga_kebun'
        ? effectiveGuardCost
        : expenses
            .filter((e) => e.category === cat)
            .reduce((sum, e) => sum + e.amount, 0);
    return {
      category: cat,
      label: EXPENSE_CATEGORY_LABELS[cat],
      amount,
      sharePct: totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0,
    };
  });

  const activeShareholders = shareholders.filter((s) => s.isActive);
  const totalAllocatedPct = activeShareholders.reduce((sum, s) => sum + s.sharePercent, 0);
  const distributableProfit = Math.max(0, netProfit);

  const shareholderEntitlements = activeShareholders.map((s) => ({
    shareholder: s,
    entitledAmount: Math.round((distributableProfit * s.sharePercent) / 100),
  }));

  return {
    totalCans,
    totalPickingExpenseCans,
    totalRevenue,
    verifiedRevenue,
    nonGuardExpenses,
    netHarvestResult,
    guardShareAmount,
    guardPaidExpenses,
    guardRemainingPayable,
    effectiveGuardCost,
    totalExpenses,
    netProfit,
    distributableProfit,
    avgPricePerCan,
    profitMarginPct,
    expenseByCategory,
    totalAllocatedPct,
    shareholderEntitlements,
  };
}

export interface CashflowTrendPoint {
  key: string;
  label: string;
  revenue: number;
  expenses: number;
  cans: number;
}

export function formatShortIDR(value: number): string {
  if (!Number.isFinite(value) || value === 0) return 'Rp 0';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)} rb`;
  }
  return `${sign}Rp ${Math.round(abs)}`;
}

export function buildCashflowTrend(
  harvests: HarvestRecord[],
  expenses: ExpenseRecord[]
): CashflowTrendPoint[] {
  const dateSet = new Set<string>();
  for (const h of harvests) if (h.date) dateSet.add(h.date);
  for (const e of expenses) if (e.date) dateSet.add(e.date);

  const useMonthly = dateSet.size > 14;
  const buckets = new Map<string, CashflowTrendPoint>();

  const getKey = (iso: string) => (useMonthly ? iso.slice(0, 7) : iso.slice(0, 10));
  const getLabel = (key: string) => {
    if (useMonthly) {
      const [y, m] = key.split('-').map(Number);
      if (!y || !m) return key;
      return new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit' }).format(
        new Date(y, m - 1, 1)
      );
    }
    const [y, m, d] = key.split('-').map(Number);
    if (!y || !m || !d) return key;
    return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(
      new Date(y, m - 1, d)
    );
  };

  for (const h of harvests) {
    if (!h.date) continue;
    const key = getKey(h.date);
    const cur = buckets.get(key) || {
      key,
      label: getLabel(key),
      revenue: 0,
      expenses: 0,
      cans: 0,
    };
    cur.revenue += h.totalRevenue;
    cur.cans += h.canCount || 0;
    buckets.set(key, cur);
  }

  for (const e of expenses) {
    if (!e.date) continue;
    const key = getKey(e.date);
    const cur = buckets.get(key) || {
      key,
      label: getLabel(key),
      revenue: 0,
      expenses: 0,
      cans: 0,
    };
    cur.expenses += e.amount;
    buckets.set(key, cur);
  }

  return Array.from(buckets.values()).sort((a, b) => a.key.localeCompare(b.key));
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
