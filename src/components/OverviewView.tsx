import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileDown,
  Plus,
} from 'lucide-react';
import {
  buildCashflowTrend,
  calculateFinancialSummary,
  formatDateID,
  formatIDR,
  formatKaleng,
} from '../lib/format';
import {
  COFFEE_TYPE_LABELS,
  EXPENSE_CATEGORY_LABELS,
  type ActiveTab,
  type DistributionBatch,
  type ExpenseRecord,
  type HarvestRecord,
  type Shareholder,
} from '../types/treasury';
import { FinancialCharts } from './FinancialCharts';

interface OverviewViewProps {
  harvests: HarvestRecord[];
  expenses: ExpenseRecord[];
  shareholders: Shareholder[];
  distributions: DistributionBatch[];
  isOwner: boolean;
  onNavigate: (tab: ActiveTab) => void;
  onQuickAddHarvest: () => void;
  onQuickAddExpense: () => void;
  onDownloadPDF: () => void;
}

export function OverviewView({
  harvests,
  expenses,
  shareholders,
  distributions,
  isOwner,
  onNavigate,
  onQuickAddHarvest,
  onQuickAddExpense,
  onDownloadPDF,
}: OverviewViewProps) {
  const summary = calculateFinancialSummary(harvests, expenses, shareholders);
  const cashflowTrend = buildCashflowTrend(harvests, expenses);
  const recentHarvests = harvests.slice(0, 5);
  const recentExpenses = expenses.slice(0, 5);
  const settledDistributions = distributions.filter((d) => d.status === 'settled').length;

  return (
    <div className="space-y-8">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Pendapatan Panen Kopi</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            {formatIDR(summary.totalRevenue)}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <span className="tabular-nums">{formatKaleng(summary.totalCans)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Rata-rata {formatIDR(summary.avgPricePerCan)}/klg
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Hasil Panen Bersih</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
              summary.netHarvestResult >= 0 ? 'text-slate-900' : 'text-red-700'
            }`}
          >
            {formatIDR(summary.netHarvestResult)}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <span className="tabular-nums">
              Potong biaya petik &amp; kebun {formatIDR(summary.nonGuardExpenses)}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Upah Jaga Kebun (Bagi 2)</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-2">
            {formatIDR(summary.guardShareAmount)}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <span>50% hasil bersih</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              Terbayar {formatIDR(summary.guardPaidExpenses)}
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Laba Pemegang Saham</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
              summary.netProfit >= 0 ? 'text-emerald-800' : 'text-red-700'
            }`}
          >
            {formatIDR(summary.netProfit)}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            <span className="tabular-nums">
              Margin {summary.profitMarginPct.toFixed(1)}%
            </span>
            <span aria-hidden="true">·</span>
            <span>{settledDistributions} periode lunas</span>
          </div>
        </div>
      </div>

      {/* Main Middle Section: Shareholder Profit Sharing Projection + Expense Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Simulasi Bagi Hasil Laba Bersih Berjalan
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Bagian pemegang saham setelah Upah Jaga Kebun bagi 2 ({formatIDR(summary.distributableProfit)})
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shareholders')}
              className="text-xs font-medium text-emerald-800 hover:text-emerald-900 hover:underline whitespace-nowrap"
            >
              Kelola &amp; Tutup Buku
            </button>
          </div>

          {summary.shareholderEntitlements.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-600">
                Belum ada pemegang saham aktif yang terdaftar pada kebun ini.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('shareholders')}
                className="mt-3 px-4 py-2 text-xs font-medium text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap"
              >
                Daftarkan Pemegang Saham
              </button>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 text-left font-medium">Pemegang Saham</th>
                    <th className="py-2.5 text-right font-medium">Porsi (%)</th>
                    <th className="py-2.5 text-right font-medium">Hak Bagi Hasil</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.shareholderEntitlements.map(({ shareholder, entitledAmount }) => (
                    <tr key={shareholder.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">{shareholder.name}</p>
                        <p className="text-xs text-slate-500">
                          {shareholder.roleLabel || 'Pemegang Saham'}
                          {shareholder.bankInfo ? ` · ${shareholder.bankInfo}` : ''}
                        </p>
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-700">
                        {shareholder.sharePercent.toFixed(1)}%
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-emerald-800">
                        {formatIDR(entitledAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/60 font-semibold text-slate-900">
                    <td className="py-3 px-1 text-xs">
                      Total Alokasi Saham Aktif
                    </td>
                    <td
                      className={`py-3 text-right font-mono tabular-nums text-xs ${
                        Math.abs(summary.totalAllocatedPct - 100) < 0.01
                          ? 'text-emerald-800'
                          : 'text-amber-700'
                      }`}
                    >
                      {summary.totalAllocatedPct.toFixed(1)}%
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums">
                      {formatIDR(
                        summary.shareholderEntitlements.reduce(
                          (s, item) => s + item.entitledAmount,
                          0
                        )
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
              {Math.abs(summary.totalAllocatedPct - 100) >= 0.01 && (
                <p className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  Perhatian: Total porsi saham aktif saat ini {summary.totalAllocatedPct.toFixed(1)}%.
                  Sesuaikan porsi pemegang saham hingga tepat 100% sebelum melakukan tutup buku.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Struktur Biaya &amp; Upah Jaga Kebun
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Termasuk upah petik kaleng &amp; porsi bagi 2 penjaga kebun (50%)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-emerald-800 hover:text-emerald-900 hover:underline whitespace-nowrap"
            >
              Rincian Kas
            </button>
          </div>

          <div className="mt-5 space-y-4">
            {summary.expenseByCategory.map((cat) => (
              <div key={cat.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{cat.label}</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatIDR(cat.amount)}{' '}
                    <span className="text-slate-500">({cat.sharePct.toFixed(0)}%)</span>
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-slate-700 rounded-full transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.max(0, cat.sharePct))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Latest Harvests and Expenses Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <ArrowUpRight className="w-4 h-4 text-emerald-700" />
              <h2 className="text-base font-semibold text-slate-900">Panen Kopi Terbaru</h2>
            </div>
            <div className="flex items-center gap-3">
              {isOwner && (
                <button
                  type="button"
                  onClick={onQuickAddHarvest}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-900 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('harvests')}
                className="text-xs text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
              >
                Semua
              </button>
            </div>
          </div>

          {recentHarvests.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Belum ada catatan panen kopi.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {recentHarvests.map((h) => (
                <div key={h.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {COFFEE_TYPE_LABELS[h.coffeeType || 'kopi_merah']} · {h.millName}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono tabular-nums">{formatDateID(h.date)}</span>
                      {h.canCount ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatKaleng(h.canCount)}</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      {h.status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3" /> Terverifikasi
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <Clock className="w-3 h-3" /> Menunggu
                        </span>
                      )}
                    </p>
                  </div>
                  <p className="text-sm font-semibold font-mono tabular-nums text-emerald-800 shrink-0">
                    +{formatIDR(h.totalRevenue)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <ArrowDownRight className="w-4 h-4 text-red-700" />
              <h2 className="text-base font-semibold text-slate-900">Pengeluaran Kas Terbaru</h2>
            </div>
            <div className="flex items-center gap-3">
              {isOwner && (
                <button
                  type="button"
                  onClick={onQuickAddExpense}
                  className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 hover:text-emerald-900 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="text-xs text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
              >
                Semua
              </button>
            </div>
          </div>

          {recentExpenses.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Belum ada catatan pengeluaran operasional.
            </p>
          ) : (
            <div className="mt-2 divide-y divide-slate-100">
              {recentExpenses.map((e) => (
                <div key={e.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {e.description}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono tabular-nums">{formatDateID(e.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{EXPENSE_CATEGORY_LABELS[e.category]}</span>
                      {e.canCount && e.ratePerCan ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {e.canCount} kaleng × {formatIDR(e.ratePerCan)}
                          </span>
                        </>
                      ) : null}
                    </p>
                  </div>
                  <p className="text-sm font-semibold font-mono tabular-nums text-red-700 shrink-0">
                    -{formatIDR(e.amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Embedded Visual Diagrams & Direct PDF Recap */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Diagram &amp; Rekapan Keuangan Kebunku
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ringkasan visual pembagian hasil, tren panen kaleng, dan porsi pemegang saham siap unduh PDF
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              Buka Rekapan Lengkap
            </button>
            <button
              type="button"
              onClick={onDownloadPDF}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5" />
              Unduh Rekapan PDF
            </button>
          </div>
        </div>

        <FinancialCharts
          totalRevenue={summary.totalRevenue}
          nonGuardExpenses={summary.nonGuardExpenses}
          netHarvestResult={summary.netHarvestResult}
          effectiveGuardCost={summary.effectiveGuardCost}
          distributableProfit={summary.distributableProfit}
          trend={cashflowTrend}
          expenseByCategory={summary.expenseByCategory}
          shareholderEntitlements={summary.shareholderEntitlements}
        />
      </div>
    </div>
  );
}
