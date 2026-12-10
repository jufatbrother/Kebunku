import { useMemo, useState } from 'react';
import { Download, FileDown, Printer } from 'lucide-react';
import {
  buildCashflowTrend,
  calculateFinancialSummary,
  downloadCSV,
  formatDateID,
  formatIDR,
  formatKaleng,
  getMonthStartISO,
  getTodayISO,
} from '../lib/format';
import { exportFinancialRecapPDF } from '../lib/pdfReport';
import {
  COFFEE_TYPE_LABELS,
  EXPENSE_CATEGORY_LABELS,
  type DistributionBatch,
  type Estate,
  type ExpenseRecord,
  type HarvestRecord,
  type Shareholder,
} from '../types/treasury';
import { FinancialCharts } from './FinancialCharts';

interface ReportsViewProps {
  estate: Estate;
  harvests: HarvestRecord[];
  expenses: ExpenseRecord[];
  shareholders: Shareholder[];
  distributions: DistributionBatch[];
}

export function ReportsView({
  estate,
  harvests,
  expenses,
  shareholders,
  distributions,
}: ReportsViewProps) {
  const [preset, setPreset] = useState<'all' | 'month' | 'custom'>('all');
  const [dateFrom, setDateFrom] = useState(getMonthStartISO());
  const [dateTo, setDateTo] = useState(getTodayISO());
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const activeRange = useMemo(() => {
    if (preset === 'all') return { from: '', to: '', label: 'Seluruh Periode Tercatat' };
    if (preset === 'month') {
      const from = getMonthStartISO();
      const to = getTodayISO();
      return { from, to, label: `${formatDateID(from)} – ${formatDateID(to)}` };
    }
    return {
      from: dateFrom,
      to: dateTo,
      label: `${dateFrom ? formatDateID(dateFrom) : 'Awal'} – ${dateTo ? formatDateID(dateTo) : 'Sekarang'}`,
    };
  }, [preset, dateFrom, dateTo]);

  const scopedHarvests = useMemo(
    () =>
      harvests.filter(
        (h) =>
          (!activeRange.from || h.date >= activeRange.from) &&
          (!activeRange.to || h.date <= activeRange.to)
      ),
    [harvests, activeRange]
  );

  const scopedExpenses = useMemo(
    () =>
      expenses.filter(
        (e) =>
          (!activeRange.from || e.date >= activeRange.from) &&
          (!activeRange.to || e.date <= activeRange.to)
      ),
    [expenses, activeRange]
  );

  const summary = useMemo(
    () => calculateFinancialSummary(scopedHarvests, scopedExpenses, shareholders),
    [scopedHarvests, scopedExpenses, shareholders]
  );

  const cashflowTrend = useMemo(
    () => buildCashflowTrend(scopedHarvests, scopedExpenses),
    [scopedHarvests, scopedExpenses]
  );

  const pendingHarvestRevenue = summary.totalRevenue - summary.verifiedRevenue;
  const totalDistributedHistory = distributions.reduce(
    (s, d) => s + d.distributedAmount,
    0
  );

  const handleExportPDF = () => {
    setPdfLoading(true);
    setPdfError(null);
    try {
      exportFinancialRecapPDF({
        estate,
        periodLabel: activeRange.label,
        harvests: scopedHarvests,
        expenses: scopedExpenses,
        shareholders,
        distributions,
      });
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : 'Gagal membuat file PDF rekapan.'
      );
    } finally {
      setPdfLoading(false);
    }
  };

  const handleExportReportCSV = () => {
    const rows: (string | number)[][] = [
      ['LAPORAN KEUANGAN TRANSPARAN KEBUN KOPI', estate.name],
      ['Lokasi', estate.location || '-'],
      ['Periode Laporan', activeRange.label],
      ['', ''],
      ['A. PENDAPATAN PANEN KOPI', ''],
      ['Jumlah Transaksi Panen', scopedHarvests.length],
      ['Total Volume Panen (Kaleng)', summary.totalCans],
      ['Harga Rata-rata (Rp/kaleng)', Math.round(summary.avgPricePerCan)],
      ['Total Pendapatan Kotor (Rp)', summary.totalRevenue],
      ['', ''],
      ['B. BIAYA PETIK, OPERASIONAL & UPAH JAGA KEBUN (BAGI 2)', ''],
      ...summary.expenseByCategory
        .filter((c) => c.category !== 'upah_jaga_kebun')
        .map((c) => [c.label, c.amount]),
      ['Subtotal Biaya Petik & Operasional (Rp)', summary.nonGuardExpenses],
      ['Hasil Panen Bersih (Rp)', summary.netHarvestResult],
      ['Upah Jaga Kebun Bagi 2 / 50% (Rp)', summary.effectiveGuardCost],
      ['Upah Jaga Kebun Sudah Dibayar di Kas (Rp)', summary.guardPaidExpenses],
      ['Sisa Upah Jaga Kebun Belum Dibayar (Rp)', summary.guardRemainingPayable],
      ['', ''],
      ['C. LABA BERSIH BAGIAN PEMEGANG SAHAM & HAK BAGI HASIL', ''],
      ['Laba Bersih Bagian Pemegang Saham (Rp)', summary.netProfit],
      ...summary.shareholderEntitlements.map(({ shareholder, entitledAmount }) => [
        `${shareholder.name} (${shareholder.sharePercent}%)`,
        entitledAmount,
      ]),
    ];

    downloadCSV(
      `laporan-keuangan-kopi-${estate.name.toLowerCase().replace(/\s+/g, '-')}-${getTodayISO()}.csv`,
      ['Keterangan / Pos Keuangan', 'Nilai'],
      rows
    );
  };

  return (
    <div className="space-y-6">
      {/* Filter & Export Controls (hidden on print) */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setPreset('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                preset === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Seluruh Periode
            </button>
            <button
              type="button"
              onClick={() => setPreset('month')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                preset === 'month'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bulan Berjalan
            </button>
            <button
              type="button"
              onClick={() => setPreset('custom')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                preset === 'custom'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rentang Tanggal
            </button>
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="date"
                aria-label="Dari tanggal"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
              />
              <span>s/d</span>
              <input
                type="date"
                aria-label="Sampai tanggal"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg font-mono text-xs"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportReportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={pdfLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <FileDown className="w-3.5 h-3.5" />
            {pdfLoading ? 'Menyiapkan PDF...' : 'Unduh Rekapan PDF'}
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="no-print p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {pdfError}
        </div>
      )}

      {/* Audit-Ready Financial Statement Document */}
      <div className="print-container bg-white border border-slate-200 rounded-xl p-8 space-y-8">
        {/* Statement Header */}
        <div className="pb-6 border-b border-slate-200 flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-emerald-800">
              Laporan Pembendahaan Kebun Kopi &amp; Bagi Hasil Pemegang Saham
            </p>
            <h2 className="text-2xl font-bold text-slate-900 mt-1">{estate.name}</h2>
            <p className="text-xs text-slate-500 mt-1">
              {estate.location || 'Indonesia'} · Luas {estate.areaHa} Ha · Bendahara: {estate.ownerEmail}
            </p>
          </div>
          <div className="text-left sm:text-right text-xs text-slate-600 space-y-1">
            <p>
              Periode: <strong className="text-slate-900">{activeRange.label}</strong>
            </p>
            <p>
              Tanggal Cetak: <span className="font-mono">{formatDateID(getTodayISO())}</span>
            </p>
          </div>
        </div>

        {/* Visual Charts & Diagrams */}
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

        {/* Section A & B: Income Statement (Laba Rugi) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-200">
              01. Laporan Laba Rugi (Income Statement)
            </h3>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 text-slate-700">
                    Pendapatan Penjualan Kopi ({scopedHarvests.length} pengiriman)
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatIDR(summary.totalRevenue)}
                  </td>
                </tr>
                {summary.expenseByCategory
                  .filter((c) => c.category !== 'upah_jaga_kebun')
                  .map((c) => (
                    <tr key={c.category}>
                      <td className="py-2 pl-4 text-xs text-slate-600">{c.label}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-xs text-red-700">
                        ({formatIDR(c.amount)})
                      </td>
                    </tr>
                  ))}
                <tr className="border-t border-slate-200">
                  <td className="py-2.5 font-medium text-slate-800">
                    Subtotal Biaya Petik &amp; Operasional Kebun
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-red-700">
                    ({formatIDR(summary.nonGuardExpenses)})
                  </td>
                </tr>
                <tr className="border-t border-slate-200 bg-slate-50/70">
                  <td className="py-2.5 px-2 font-semibold text-slate-900">
                    Hasil Panen Bersih (Sebelum Bagi 2)
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatIDR(summary.netHarvestResult)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">
                    Upah Jaga Kebun (Bagi 2 / 50% Hasil Panen Bersih)
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-red-700">
                    ({formatIDR(summary.effectiveGuardCost)})
                  </td>
                </tr>
                <tr className="border-t-2 border-slate-900 bg-slate-50">
                  <td className="py-3 px-2 font-bold text-slate-900">
                    Laba / (Rugi) Bersih Bagian Pemegang Saham
                  </td>
                  <td
                    className={`py-3 px-2 text-right font-mono tabular-nums font-bold ${
                      summary.netProfit >= 0 ? 'text-emerald-800' : 'text-red-700'
                    }`}
                  >
                    {formatIDR(summary.netProfit)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-200">
              02. Ringkasan Produksi Kopi &amp; Arus Kas
            </h3>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-2.5 text-slate-700">Total Kaleng Dipetik (Catatan Panen)</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatKaleng(summary.totalCans)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Total Kaleng Dibayar (Upah Petik Kas)</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                    {formatKaleng(summary.totalPickingExpenseCans)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Harga Jual Rata-rata / Kaleng</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {formatIDR(summary.avgPricePerCan)}/kaleng
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Kas Masuk Terverifikasi</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-emerald-800">
                    {formatIDR(summary.verifiedRevenue)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Piutang Pengepul (Status Menunggu)</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-amber-700">
                    {formatIDR(pendingHarvestRevenue)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Margin Keuntungan Bersih</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                    {summary.profitMarginPct.toFixed(1)}%
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Upah Jaga Kebun Sudah Dibayar (Kas)</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {formatIDR(summary.guardPaidExpenses)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Sisa Upah Jaga Kebun Belum Dibayar</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-amber-700">
                    {formatIDR(summary.guardRemainingPayable)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 text-slate-700">Total Dividen Sudah Diterbitkan</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                    {formatIDR(totalDistributedHistory)} ({distributions.length} periode)
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Section C: Transparent Shareholder Entitlement Table */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              03. Transparansi Hak Bagi Hasil Pemegang Saham (Periode Dipilih)
            </h3>
            <span className="text-xs text-slate-500">
              Rumus: Bagian Pemegang Saham ({formatIDR(summary.distributableProfit)}) × Porsi Saham (%)
            </span>
          </div>

          {summary.shareholderEntitlements.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              Belum ada pemegang saham aktif terdaftar.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                    <th className="py-2.5 px-3 text-left font-medium">Pemegang Saham</th>
                    <th className="py-2.5 px-3 text-left font-medium">Peran &amp; Rekening</th>
                    <th className="py-2.5 px-3 text-right font-medium">Modal Disetor</th>
                    <th className="py-2.5 px-3 text-right font-medium">Porsi (%)</th>
                    <th className="py-2.5 px-3 text-right font-medium">Hak Bagi Hasil Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.shareholderEntitlements.map(({ shareholder, entitledAmount }) => (
                    <tr key={shareholder.id}>
                      <td className="py-3 px-3 font-medium text-slate-900">
                        {shareholder.name}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {shareholder.roleLabel}
                        {shareholder.bankInfo ? ` · ${shareholder.bankInfo}` : ''}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatIDR(shareholder.initialCapital)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900">
                        {shareholder.sharePercent.toFixed(1)}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-800">
                        {formatIDR(entitledAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-900 bg-slate-50 font-bold text-slate-900">
                    <td className="py-3 px-3" colSpan={3}>
                      Total Alokasi Pemegang Saham Aktif
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {summary.totalAllocatedPct.toFixed(1)}%
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-800">
                      {formatIDR(
                        summary.shareholderEntitlements.reduce(
                          (s, i) => s + i.entitledAmount,
                          0
                        )
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>

        {/* Section D: Detailed Recap of Harvests & Expenses */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-200">
              04. Rekapan Transaksi Panen Kopi ({scopedHarvests.length})
            </h3>
            {scopedHarvests.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Belum ada catatan panen pada periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2 px-2 text-left font-medium">Tanggal</th>
                      <th className="py-2 px-2 text-left font-medium">Jenis &amp; Pembeli</th>
                      <th className="py-2 px-2 text-right font-medium">Kaleng</th>
                      <th className="py-2 px-2 text-right font-medium">Pendapatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scopedHarvests.map((h) => (
                      <tr key={h.id}>
                        <td className="py-2 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatDateID(h.date)}
                        </td>
                        <td className="py-2 px-2">
                          <span className="font-medium text-slate-900">
                            {COFFEE_TYPE_LABELS[h.coffeeType || 'kopi_merah']}
                          </span>
                          <span className="text-slate-500 block">{h.millName}</span>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                          {formatKaleng(h.canCount || 0)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-emerald-800 whitespace-nowrap">
                          {formatIDR(h.totalRevenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 pb-2 border-b border-slate-200">
              05. Rekapan Pengeluaran Kas &amp; Upah ({scopedExpenses.length})
            </h3>
            {scopedExpenses.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Belum ada catatan pengeluaran pada periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2 px-2 text-left font-medium">Tanggal</th>
                      <th className="py-2 px-2 text-left font-medium">Kategori &amp; Uraian</th>
                      <th className="py-2 px-2 text-right font-medium">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {scopedExpenses.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2 px-2 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {formatDateID(e.date)}
                        </td>
                        <td className="py-2 px-2">
                          <span className="font-medium text-slate-900">
                            {EXPENSE_CATEGORY_LABELS[e.category]}
                          </span>
                          <span className="text-slate-500 block">{e.description}</span>
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-red-700 whitespace-nowrap">
                          {formatIDR(e.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Audit Transparency Footnote */}
        <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4">
          <p>
            Seluruh angka dan diagram pada laporan ini dihitung langsung dari buku besar panen kopi, upah petik kaleng, upah jaga kebun bagi 2, dan biaya operasional yang tercatat di sistem.
          </p>
          <p className="font-mono">ID Kebun: {estate.id}</p>
        </div>
      </div>
    </div>
  );
}
