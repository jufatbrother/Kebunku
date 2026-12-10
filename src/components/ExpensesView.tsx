import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import {
  calculateFinancialSummary,
  downloadCSV,
  formatDateID,
  formatIDR,
  formatKaleng,
  getMonthStartISO,
  getTodayISO,
} from '../lib/format';
import type { ExpenseInput } from '../services/treasuryService';
import {
  ACTIVE_EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  FIELD_LIMITS,
  type ExpenseCategory,
  type ExpenseRecord,
  type HarvestRecord,
} from '../types/treasury';

interface ExpensesViewProps {
  expenses: ExpenseRecord[];
  harvests: HarvestRecord[];
  isOwner: boolean;
  onAdd: (data: ExpenseInput) => Promise<void>;
  onUpdate: (id: string, data: ExpenseInput) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  externalOpenModal?: boolean;
  onExternalModalHandled?: () => void;
}

export function ExpensesView({
  expenses,
  harvests,
  isOwner,
  onAdd,
  onUpdate,
  onDelete,
  externalOpenModal,
  onExternalModalHandled,
}: ExpensesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [date, setDate] = useState(getTodayISO());
  const [category, setCategory] = useState<ExpenseCategory>('upah_petik');
  const [description, setDescription] = useState('');
  const [recipient, setRecipient] = useState('');
  const [canCount, setCanCount] = useState('');
  const [ratePerCan, setRatePerCan] = useState('18000');
  const [amount, setAmount] = useState('');
  const [receiptRef, setReceiptRef] = useState('');
  const [notes, setNotes] = useState('');
  const [guardScope, setGuardScope] = useState<'all' | 'range'>('all');
  const [guardFrom, setGuardFrom] = useState(getMonthStartISO());
  const [guardTo, setGuardTo] = useState(getTodayISO());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (externalOpenModal && isOwner) {
      setEditingId(null);
      setDate(getTodayISO());
      setCategory('upah_petik');
      setDescription('');
      setRecipient('');
      setCanCount('');
      setRatePerCan('18000');
      setAmount('');
      setReceiptRef('');
      setNotes('');
      setFormError(null);
      setModalOpen(true);
      onExternalModalHandled?.();
    }
  }, [externalOpenModal, isOwner, onExternalModalHandled]);

  const openCreateModal = () => {
    setEditingId(null);
    setDate(getTodayISO());
    setCategory('upah_petik');
    setDescription('');
    setRecipient('');
    setCanCount('');
    setRatePerCan('18000');
    setAmount('');
    setReceiptRef('');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (e: ExpenseRecord) => {
    setEditingId(e.id);
    setDate(e.date);
    setCategory(e.category);
    setDescription(e.description);
    setRecipient(e.recipient);
    setCanCount(e.canCount ? String(e.canCount) : '');
    setRatePerCan(e.ratePerCan ? String(e.ratePerCan) : '18000');
    setAmount(String(e.amount));
    setReceiptRef(e.receiptRef);
    setNotes(e.notes);
    setFormError(null);
    setModalOpen(true);
  };

  const handleKalengChange = (nextCans: string, nextRate: string) => {
    setCanCount(nextCans);
    setRatePerCan(nextRate);
    const c = Number(nextCans) || 0;
    const r = Number(nextRate) || 0;
    if (c > 0 && r > 0) {
      setAmount(String(Math.round(c * r)));
    }
  };

  const handleCategoryChange = (nextCat: ExpenseCategory) => {
    setCategory(nextCat);
    if (nextCat === 'upah_jaga_kebun' && !description.trim()) {
      setDescription('Upah jaga kebun bagi 2 (50% hasil panen bersih)');
    } else if (nextCat === 'upah_petik') {
      const c = Number(canCount) || 0;
      const r = Number(ratePerCan) || 0;
      if (c > 0 && r > 0) {
        setAmount(String(Math.round(c * r)));
      }
    }
  };

  const overallGuardSummary = useMemo(
    () => calculateFinancialSummary(harvests, expenses, []),
    [harvests, expenses]
  );

  const modalGuardCalc = useMemo(() => {
    const scopedHarvests =
      guardScope === 'all'
        ? harvests
        : harvests.filter(
            (h) => (!guardFrom || h.date >= guardFrom) && (!guardTo || h.date <= guardTo)
          );
    const scopedExpenses =
      guardScope === 'all'
        ? expenses
        : expenses.filter(
            (e) => (!guardFrom || e.date >= guardFrom) && (!guardTo || e.date <= guardTo)
          );

    const revenue = scopedHarvests.reduce((s, h) => s + h.totalRevenue, 0);
    const nonGuard = scopedExpenses
      .filter((e) => e.category !== 'upah_jaga_kebun')
      .reduce((s, e) => s + e.amount, 0);
    const alreadyPaid = scopedExpenses
      .filter((e) => e.category === 'upah_jaga_kebun' && e.id !== editingId)
      .reduce((s, e) => s + e.amount, 0);
    const netHarvest = revenue - nonGuard;
    const guardShare = Math.max(0, Math.round(netHarvest / 2));
    const remaining = Math.max(0, guardShare - alreadyPaid);

    return {
      revenue,
      nonGuard,
      netHarvest,
      guardShare,
      alreadyPaid,
      remaining,
    };
  }, [harvests, expenses, guardScope, guardFrom, guardTo, editingId]);

  const applyGuardAmount = (targetAmount: number, label: string) => {
    if (targetAmount <= 0) return;
    setAmount(String(targetAmount));
    if (!description.trim() || description.startsWith('Upah jaga kebun')) {
      setDescription('Upah jaga kebun bagi 2 (50% hasil panen bersih)');
    }
    setNotes(
      `${label}: (${formatIDR(modalGuardCalc.revenue)} - ${formatIDR(modalGuardCalc.nonGuard)}) ÷ 2 = ${formatIDR(modalGuardCalc.guardShare)}`
    );
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo && e.date > dateTo) return false;
      if (!q) return true;
      return (
        e.description.toLowerCase().includes(q) ||
        e.recipient.toLowerCase().includes(q) ||
        e.receiptRef.toLowerCase().includes(q) ||
        e.notes.toLowerCase().includes(q)
      );
    });
  }, [expenses, searchQuery, categoryFilter, dateFrom, dateTo]);

  const filteredSummary = useMemo(() => {
    const total = filtered.reduce((s, e) => s + e.amount, 0);
    const totalCans = filtered
      .filter((e) => e.category === 'upah_petik')
      .reduce((s, e) => s + (e.canCount || 0), 0);
    const guardTotal = filtered
      .filter((e) => e.category === 'upah_jaga_kebun')
      .reduce((s, e) => s + e.amount, 0);
    return { total, totalCans, guardTotal };
  }, [filtered]);

  const handleSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    const amt = Number(amount) || 0;
    const cansNum = category === 'upah_petik' ? Math.max(0, Number(canCount) || 0) : 0;
    const rateNum = category === 'upah_petik' ? Math.max(0, Math.round(Number(ratePerCan) || 0)) : 0;

    if (description.trim().length < 2) {
      setFormError('Uraian pengeluaran minimal 2 karakter.');
      return;
    }
    if (amt <= 0) {
      setFormError('Nominal pengeluaran harus lebih dari Rp 0.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload: ExpenseInput = {
        date,
        category,
        description: description.trim(),
        recipient: recipient.trim(),
        canCount: cansNum,
        ratePerCan: rateNum,
        amount: Math.round(amt),
        receiptRef: receiptRef.trim(),
        notes: notes.trim(),
      };
      if (editingId) {
        await onUpdate(editingId, payload);
      } else {
        await onAdd(payload);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCSV = () => {
    downloadCSV(
      `kas-pengeluaran-kopi-${getTodayISO()}.csv`,
      [
        'Tanggal',
        'Kategori',
        'Uraian Pengeluaran',
        'Penerima / Pekerja',
        'Jumlah Kaleng',
        'Tarif/Kaleng (Rp)',
        'No Nota / Bukti',
        'Nominal (Rp)',
        'Catatan',
      ],
      filtered.map((e) => [
        e.date,
        EXPENSE_CATEGORY_LABELS[e.category],
        e.description,
        e.recipient,
        e.canCount || 0,
        e.ratePerCan || 0,
        e.receiptRef,
        e.amount,
        e.notes,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari uraian, pemetik, penjaga, nota..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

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
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh CSV
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Catat Pengeluaran
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              categoryFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Semua Pos
          </button>
          {ACTIVE_EXPENSE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {EXPENSE_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-slate-600">
          <span>
            Menampilkan <strong className="text-slate-900 tabular-nums">{filtered.length}</strong> transaksi
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Upah Petik: <strong className="text-slate-900 font-mono tabular-nums">{formatKaleng(filteredSummary.totalCans)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Hak Jaga Kebun (Bagi 2): <strong className="text-slate-900 font-mono tabular-nums">{formatIDR(overallGuardSummary.guardShareAmount)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Terbayar: <strong className="text-slate-900 font-mono tabular-nums">{formatIDR(overallGuardSummary.guardPaidExpenses)}</strong>
          </span>
          {overallGuardSummary.guardRemainingPayable > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Sisa Hak: <strong className="text-amber-700 font-mono tabular-nums">{formatIDR(overallGuardSummary.guardRemainingPayable)}</strong>
              </span>
            </>
          )}
        </div>
        <span className="text-sm font-semibold text-red-700 font-mono tabular-nums">
          Total Biaya Tercatat: {formatIDR(filteredSummary.total)}
        </span>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm font-medium text-slate-900">
              Belum ada catatan pengeluaran operasional kebun kopi
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Catat upah petik hitung kaleng, upah jaga kebun, pupuk, dan transportasi untuk laporan laba bersih yang akurat.
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Catat Pengeluaran Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 text-left font-medium">Tanggal &amp; Bukti</th>
                  <th className="py-3 px-4 text-left font-medium">Kategori</th>
                  <th className="py-3 px-4 text-left font-medium">Uraian, Hitungan Kaleng &amp; Penerima</th>
                  <th className="py-3 px-4 text-right font-medium">Nominal</th>
                  {isOwner && <th className="py-3 px-4 text-right font-medium">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono tabular-nums text-xs font-medium text-slate-900">
                        {formatDateID(e.date)}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {e.receiptRef || '-'}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-700 font-medium">
                      {EXPENSE_CATEGORY_LABELS[e.category]}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{e.description}</p>
                      <p className="text-xs text-slate-500">
                        {e.recipient || 'Umum'}
                        {e.canCount && e.ratePerCan
                          ? ` · ${e.canCount} kaleng × ${formatIDR(e.ratePerCan)}`
                          : ''}
                        {e.notes ? ` · ${e.notes}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-red-700 whitespace-nowrap">
                      {formatIDR(e.amount)}
                    </td>
                    {isOwner && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === e.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDelete(e.id);
                                setConfirmDeleteId(null);
                              }}
                              className="text-xs font-semibold text-red-700 hover:underline"
                            >
                              Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-xs text-slate-500 hover:text-slate-900"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(e)}
                              aria-label="Edit pengeluaran"
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(e.id)}
                              aria-label="Hapus pengeluaran"
                              className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-red-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? 'Ubah Catatan Pengeluaran' : 'Catat Pengeluaran Kas Kebun Kopi'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {formError && (
                <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Tanggal Pengeluaran
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kategori Biaya
                  </label>
                  <select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  >
                    {ACTIVE_EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {EXPENSE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Kaleng Calculator when Upah Petik Kopi is selected */}
              {category === 'upah_petik' && (
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-4 space-y-3">
                  <p className="text-xs font-semibold text-emerald-900">
                    Kalkulator Upah Petik Metode Kaleng
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Jumlah Kaleng
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={canCount}
                        onChange={(e) => handleKalengChange(e.target.value, ratePerCan)}
                        placeholder="Contoh: 45"
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Tarif Upah / Kaleng (Rp)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="500"
                        value={ratePerCan}
                        onChange={(e) => handleKalengChange(canCount, e.target.value)}
                        placeholder="18000"
                        className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                  {Number(canCount) > 0 && Number(ratePerCan) > 0 && (
                    <p className="text-xs text-emerald-900 font-mono tabular-nums">
                      Otomatis: {canCount} kaleng × {formatIDR(Number(ratePerCan))} ={' '}
                      <strong>{formatIDR(Number(canCount) * Number(ratePerCan))}</strong>
                    </p>
                  )}
                </div>
              )}

              {/* Bagi 2 Calculator when Upah Jaga Kebun is selected */}
              {category === 'upah_jaga_kebun' && (
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-emerald-900">
                      Kalkulator Upah Jaga Kebun (Bagi 2 Hasil Panen Bersih)
                    </p>
                    <div className="flex items-center gap-1 p-0.5 bg-white border border-emerald-200 rounded-md text-[11px]">
                      <button
                        type="button"
                        onClick={() => setGuardScope('all')}
                        className={`px-2 py-0.5 rounded font-medium ${
                          guardScope === 'all' ? 'bg-emerald-800 text-white' : 'text-slate-600'
                        }`}
                      >
                        Semua
                      </button>
                      <button
                        type="button"
                        onClick={() => setGuardScope('range')}
                        className={`px-2 py-0.5 rounded font-medium ${
                          guardScope === 'range' ? 'bg-emerald-800 text-white' : 'text-slate-600'
                        }`}
                      >
                        Rentang Tanggal
                      </button>
                    </div>
                  </div>

                  {guardScope === 'range' && (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        aria-label="Dari tanggal perhitungan"
                        value={guardFrom}
                        onChange={(e) => setGuardFrom(e.target.value)}
                        className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                      <input
                        type="date"
                        aria-label="Sampai tanggal perhitungan"
                        value={guardTo}
                        onChange={(e) => setGuardTo(e.target.value)}
                        className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  )}

                  <div className="space-y-1 text-xs text-slate-700 bg-white border border-emerald-100 rounded-lg p-3">
                    <div className="flex justify-between">
                      <span>Pendapatan Panen Kopi</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {formatIDR(modalGuardCalc.revenue)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Biaya Petik &amp; Operasional</span>
                      <span className="font-mono tabular-nums text-red-700">
                        -{formatIDR(modalGuardCalc.nonGuard)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-100 font-medium">
                      <span>Hasil Panen Bersih</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {formatIDR(modalGuardCalc.netHarvest)}
                      </span>
                    </div>
                    <div className="flex justify-between font-semibold text-emerald-900">
                      <span>Hak Jaga Kebun (Bagi 2 / 50%)</span>
                      <span className="font-mono tabular-nums">
                        {formatIDR(modalGuardCalc.guardShare)}
                      </span>
                    </div>
                    {modalGuardCalc.alreadyPaid > 0 && (
                      <>
                        <div className="flex justify-between text-slate-500">
                          <span>Sudah Dicairkan di Kas</span>
                          <span className="font-mono tabular-nums">
                            -{formatIDR(modalGuardCalc.alreadyPaid)}
                          </span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-slate-100 font-semibold text-slate-900">
                          <span>Sisa Hak Belum Dibayar</span>
                          <span className="font-mono tabular-nums">
                            {formatIDR(modalGuardCalc.remaining)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {modalGuardCalc.remaining > 0 && modalGuardCalc.alreadyPaid > 0 && (
                      <button
                        type="button"
                        onClick={() => applyGuardAmount(modalGuardCalc.remaining, 'Pelunasan bagi 2')}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-md whitespace-nowrap"
                      >
                        Isi Sisa Hak ({formatIDR(modalGuardCalc.remaining)})
                      </button>
                    )}
                    {modalGuardCalc.guardShare > 0 && (
                      <button
                        type="button"
                        onClick={() => applyGuardAmount(modalGuardCalc.guardShare, 'Bagi 2 hasil panen bersih')}
                        className="px-3 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                      >
                        Isi Nilai Bagi 2 ({formatIDR(modalGuardCalc.guardShare)})
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Uraian Pengeluaran
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.descriptionMax}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    category === 'upah_petik'
                      ? 'Contoh: Upah petik kopi 45 kaleng Blok A1'
                      : category === 'upah_jaga_kebun'
                      ? 'Contoh: Upah jaga kebun bulan Desember'
                      : 'Uraian biaya operasional kebun'
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {category === 'upah_jaga_kebun'
                      ? 'Nama Penjaga Kebun'
                      : category === 'upah_petik'
                      ? 'Nama Pemetik / Regu'
                      : 'Penerima / Vendor'}
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.recipientMax}
                    value={recipient}
                    onChange={(e) => setRecipient(e.target.value)}
                    placeholder={
                      category === 'upah_jaga_kebun'
                        ? 'Contoh: Pak Darmawan'
                        : category === 'upah_petik'
                        ? 'Contoh: Regu Ibu Aminah'
                        : 'Nama penerima / toko'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    No. Nota / Kwitansi
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.receiptRefMax}
                    value={receiptRef}
                    onChange={(e) => setReceiptRef(e.target.value)}
                    placeholder="KW-2026-041"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nominal Total (Rp)
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="810000"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Catatan Tambahan
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notesMax}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Keterangan shift jaga, blok, atau bukti bayar"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Pengeluaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
