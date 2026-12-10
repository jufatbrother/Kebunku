import {
  formatIDR,
  formatKaleng,
  formatShortIDR,
  type CashflowTrendPoint,
} from '../lib/format';
import type { ExpenseCategory, Shareholder } from '../types/treasury';

const DONUT_COLORS = [
  '#065f46', // emerald-800
  '#334155', // slate-700
  '#059669', // emerald-600
  '#d97706', // amber-600
  '#475569', // slate-600
  '#0f766e', // teal-700
];

interface FinancialChartsProps {
  totalRevenue: number;
  nonGuardExpenses: number;
  netHarvestResult: number;
  effectiveGuardCost: number;
  distributableProfit: number;
  trend: CashflowTrendPoint[];
  expenseByCategory: {
    category: ExpenseCategory;
    label: string;
    amount: number;
    sharePct: number;
  }[];
  shareholderEntitlements: {
    shareholder: Shareholder;
    entitledAmount: number;
  }[];
}

export function FinancialCharts({
  totalRevenue,
  nonGuardExpenses,
  netHarvestResult,
  effectiveGuardCost,
  distributableProfit,
  trend,
  expenseByCategory,
  shareholderEntitlements,
}: FinancialChartsProps) {
  const baseTotal = Math.max(
    1,
    totalRevenue,
    nonGuardExpenses + effectiveGuardCost + distributableProfit
  );

  const nonGuardPct = Math.min(100, (nonGuardExpenses / baseTotal) * 100);
  const guardPct = Math.min(100 - nonGuardPct, (effectiveGuardCost / baseTotal) * 100);
  const ownerPct = Math.max(0, 100 - nonGuardPct - guardPct);

  const maxTrendVal = Math.max(
    1,
    ...trend.map((t) => Math.max(t.revenue, t.expenses))
  );

  // Donut SVG geometry
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  const totalSharePct = shareholderEntitlements.reduce(
    (s, item) => s + item.shareholder.sharePercent,
    0
  );

  let cumulativeOffset = 0;
  const donutSegments = shareholderEntitlements.map((item, idx) => {
    const normalizedRatio =
      totalSharePct > 0 ? item.shareholder.sharePercent / totalSharePct : 0;
    const strokeLength = normalizedRatio * circumference;
    const segment = {
      id: item.shareholder.id,
      name: item.shareholder.name,
      percent: item.shareholder.sharePercent,
      amount: item.entitledAmount,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
      dashArray: `${strokeLength} ${circumference - strokeLength}`,
      dashOffset: -cumulativeOffset,
    };
    cumulativeOffset += strokeLength;
    return segment;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <h3 className="text-sm font-semibold text-slate-900">
          00. Visualisasi &amp; Diagram Alur Pembukuan
        </h3>
        <span className="text-xs text-slate-500">
          Diagram ini ikut disertakan dalam unduhan PDF rekapan
        </span>
      </div>

      {/* Diagram 1: Allocation Composition Bar */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              Diagram Alur Pembagian Hasil Panen Kopi
            </p>
            <p className="text-xs text-slate-500">
              Dari pendapatan kotor menjadi biaya petik, bagi 2 penjaga kebun, dan bagian pemegang saham
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums font-semibold text-slate-900">
            Total Pendapatan: {formatIDR(totalRevenue)}
          </span>
        </div>

        <div className="h-7 w-full bg-slate-200 rounded-lg overflow-hidden flex">
          {nonGuardPct > 0 && (
            <div
              title={`Biaya Petik & Operasional: ${formatIDR(nonGuardExpenses)}`}
              className="bg-slate-600 h-full transition-all duration-200"
              style={{ width: `${nonGuardPct}%` }}
            />
          )}
          {guardPct > 0 && (
            <div
              title={`Upah Jaga Kebun (Bagi 2): ${formatIDR(effectiveGuardCost)}`}
              className="bg-amber-600 h-full transition-all duration-200 border-l border-white/60"
              style={{ width: `${guardPct}%` }}
            />
          )}
          {ownerPct > 0 && distributableProfit > 0 && (
            <div
              title={`Bagian Pemegang Saham: ${formatIDR(distributableProfit)}`}
              className="bg-emerald-800 h-full transition-all duration-200 border-l border-white/60"
              style={{ width: `${ownerPct}%` }}
            />
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-white border border-slate-200 rounded-lg p-3">
            <div className="flex items-center gap-2 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-600 shrink-0" />
              <span>Biaya Petik &amp; Operasional</span>
            </div>
            <p className="font-mono tabular-nums font-semibold text-slate-900 mt-1">
              {formatIDR(nonGuardExpenses)}
            </p>
            <p className="font-mono tabular-nums text-[11px] text-slate-500">
              {totalRevenue > 0 ? `${((nonGuardExpenses / totalRevenue) * 100).toFixed(1)}%` : '0%'} dari pendapatan
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3">
            <div className="flex items-center gap-2 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 shrink-0" />
              <span>Upah Jaga Kebun (Bagi 2)</span>
            </div>
            <p className="font-mono tabular-nums font-semibold text-slate-900 mt-1">
              {formatIDR(effectiveGuardCost)}
            </p>
            <p className="font-mono tabular-nums text-[11px] text-slate-500">
              50% dari hasil bersih {formatIDR(netHarvestResult)}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-3">
            <div className="flex items-center gap-2 text-slate-600">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-800 shrink-0" />
              <span>Bagian Pemegang Saham</span>
            </div>
            <p className="font-mono tabular-nums font-semibold text-emerald-800 mt-1">
              {formatIDR(distributableProfit)}
            </p>
            <p className="font-mono tabular-nums text-[11px] text-slate-500">
              {totalRevenue > 0 ? `${((distributableProfit / totalRevenue) * 100).toFixed(1)}%` : '0%'} dari pendapatan
            </p>
          </div>
        </div>
      </div>

      {/* Diagram 2 & 3: Cashflow Trend + Shareholder Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Cashflow Trend Bar Chart */}
        <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <p className="text-xs font-semibold text-slate-900">
                Grafik Tren Panen &amp; Pengeluaran Kas
              </p>
              <p className="text-xs text-slate-500">
                Perbandingan pendapatan panen kopi dan biaya kas tercatat
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-800" />
                Pendapatan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-red-700" />
                Pengeluaran Kas
              </span>
            </div>
          </div>

          {trend.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-500 bg-white border border-slate-200 rounded-lg">
              Belum ada data transaksi pada periode ini.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-3 overflow-x-auto">
              <svg
                viewBox={`0 0 ${Math.max(460, trend.length * 64 + 60)} 210`}
                className="w-full h-52 min-w-[420px]"
                role="img"
                aria-label="Grafik tren pendapatan panen kopi dan pengeluaran kas"
              >
                {/* Y-axis horizontal guides */}
                {[0, 0.25, 0.5, 0.75, 1].map((step) => {
                  const y = 165 - step * 135;
                  return (
                    <g key={step}>
                      <line
                        x1="58"
                        y1={y}
                        x2={Math.max(450, trend.length * 64 + 48)}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeWidth="1"
                      />
                      <text
                        x="52"
                        y={y + 3}
                        textAnchor="end"
                        fontSize="9"
                        fill="#64748b"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {formatShortIDR(maxTrendVal * step)}
                      </text>
                    </g>
                  );
                })}

                {trend.map((pt, idx) => {
                  const slotWidth = Math.max(
                    56,
                    (Math.max(440, trend.length * 64 + 40) - 66) / trend.length
                  );
                  const cx = 66 + idx * slotWidth + slotWidth / 2;
                  const revH = (pt.revenue / maxTrendVal) * 135;
                  const expH = (pt.expenses / maxTrendVal) * 135;
                  const barW = Math.min(18, Math.max(10, slotWidth * 0.26));

                  return (
                    <g key={pt.key}>
                      {pt.revenue > 0 && (
                        <rect
                          x={cx - barW - 2}
                          y={165 - revH}
                          width={barW}
                          height={Math.max(2, revH)}
                          rx="2"
                          fill="#065f46"
                        >
                          <title>{`${pt.label} · Pendapatan: ${formatIDR(pt.revenue)} (${formatKaleng(pt.cans)})`}</title>
                        </rect>
                      )}
                      {pt.expenses > 0 && (
                        <rect
                          x={cx + 2}
                          y={165 - expH}
                          width={barW}
                          height={Math.max(2, expH)}
                          rx="2"
                          fill="#b91c1c"
                        >
                          <title>{`${pt.label} · Pengeluaran Kas: ${formatIDR(pt.expenses)}`}</title>
                        </rect>
                      )}
                      <text
                        x={cx}
                        y="182"
                        textAnchor="middle"
                        fontSize="9"
                        fill="#475569"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pt.label}
                      </text>
                      {pt.cans > 0 && (
                        <text
                          x={cx}
                          y="195"
                          textAnchor="middle"
                          fontSize="8.5"
                          fill="#065f46"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {pt.cans} klg
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Shareholder Donut + Expense Breakdown */}
        <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <p className="text-xs font-semibold text-slate-900">
              Diagram Porsi Bagi Hasil Saham
            </p>
            <p className="text-xs text-slate-500">
              Distribusi 50% bagian pemilik kepada pemegang saham aktif
            </p>
          </div>

          {shareholderEntitlements.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 bg-white border border-slate-200 rounded-lg">
              Belum ada pemegang saham aktif.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-4">
              <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 140 140" className="w-36 h-36 -rotate-90">
                  <circle
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="18"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.id}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-[10px] text-slate-500">Total Porsi</span>
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                    {totalSharePct.toFixed(0)}%
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2 text-xs">
                {donutSegments.map((seg) => (
                  <div key={seg.id} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="truncate text-slate-700 font-medium">{seg.name}</span>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <span className="text-slate-500 mr-1.5">{seg.percent.toFixed(0)}%</span>
                      <span className="font-semibold text-slate-900">{formatShortIDR(seg.amount)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Compact Expense Structure Bars */}
          <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2">
            <p className="text-[11px] font-semibold text-slate-700">
              Komposisi Biaya &amp; Jaga Kebun
            </p>
            {expenseByCategory
              .filter((c) => c.amount > 0)
              .slice(0, 4)
              .map((cat) => (
                <div key={cat.category} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-600 truncate pr-2">{cat.label}</span>
                    <span className="font-mono tabular-nums text-slate-900 shrink-0">
                      {cat.sharePct.toFixed(0)}% · {formatShortIDR(cat.amount)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        cat.category === 'upah_jaga_kebun' ? 'bg-amber-600' : 'bg-slate-700'
                      }`}
                      style={{ width: `${Math.min(100, cat.sharePct)}%` }}
                    />
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
