import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  downloadCSV,
  formatDateID,
  formatIDR,
  formatKaleng,
  getTodayISO,
} from '../lib/format';
import type { HarvestInput } from '../services/treasuryService';
import {
  COFFEE_TYPE_LABELS,
  FIELD_LIMITS,
  type CoffeeType,
  type HarvestRecord,
} from '../types/treasury';

interface HarvestsViewProps {
  harvests: HarvestRecord[];
  isOwner: boolean;
  onAdd: (data: HarvestInput) => Promise<void>;
  onUpdate: (
    id: string,
    data: Omit<HarvestInput, 'autoRecordPickingWage' | 'pickerName'>
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  externalOpenModal?: boolean;
  onExternalModalHandled?: () => void;
}

export function HarvestsView({
  harvests,
  isOwner,
  onAdd,
  onUpdate,
  onDelete,
  externalOpenModal,
  onExternalModalHandled,
}: HarvestsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'verified' | 'pending'>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [date, setDate] = useState(getTodayISO());
  const [millName, setMillName] = useState('');
  const [ticketNumber, setTicketNumber] = useState('');
  const [coffeeType, setCoffeeType] = useState<CoffeeType>('kopi_merah');
  const [canCount, setCanCount] = useState('');
  const [wagePerCan, setWagePerCan] = useState('18000');
  const [pricePerCan, setPricePerCan] = useState('');
  const [totalRevenueInput, setTotalRevenueInput] = useState('');
  const [status, setStatus] = useState<'verified' | 'pending'>('verified');
  const [notes, setNotes] = useState('');
  const [autoRecordPickingWage, setAutoRecordPickingWage] = useState(true);
  const [pickerName, setPickerName] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (externalOpenModal && isOwner) {
      setEditingId(null);
      setDate(getTodayISO());
      setMillName('');
      setTicketNumber('');
      setCoffeeType('kopi_merah');
      setCanCount('');
      setWagePerCan('18000');
      setPricePerCan('');
      setTotalRevenueInput('');
      setStatus('verified');
      setNotes('');
      setAutoRecordPickingWage(true);
      setPickerName('');
      setFormError(null);
      setModalOpen(true);
      onExternalModalHandled?.();
    }
  }, [externalOpenModal, isOwner, onExternalModalHandled]);

  const openCreateModal = () => {
    setEditingId(null);
    setDate(getTodayISO());
    setMillName('');
    setTicketNumber('');
    setCoffeeType('kopi_merah');
    setCanCount('');
    setWagePerCan('18000');
    setPricePerCan('');
    setTotalRevenueInput('');
    setStatus('verified');
    setNotes('');
    setAutoRecordPickingWage(true);
    setPickerName('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (h: HarvestRecord) => {
    setEditingId(h.id);
    setDate(h.date);
    setMillName(h.millName);
    setTicketNumber(h.ticketNumber);
    setCoffeeType(h.coffeeType || 'kopi_merah');
    setCanCount(h.canCount ? String(h.canCount) : '');
    setWagePerCan(h.wagePerCan ? String(h.wagePerCan) : '0');
    setPricePerCan(h.pricePerKg ? String(h.pricePerKg) : '');
    setTotalRevenueInput(String(h.totalRevenue));
    setStatus(h.status);
    setNotes(h.notes);
    setAutoRecordPickingWage(false);
    setPickerName('');
    setFormError(null);
    setModalOpen(true);
  };

  const handleCanOrPriceChange = (nextCans: string, nextPricePerCan: string) => {
    setCanCount(nextCans);
    setPricePerCan(nextPricePerCan);
    const c = Number(nextCans) || 0;
    const p = Number(nextPricePerCan) || 0;
    if (c > 0 && p > 0) {
      setTotalRevenueInput(String(Math.round(c * p)));
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return harvests.filter((h) => {
      if (statusFilter !== 'all' && h.status !== statusFilter) return false;
      if (dateFrom && h.date < dateFrom) return false;
      if (dateTo && h.date > dateTo) return false;
      if (!q) return true;
      return (
        h.millName.toLowerCase().includes(q) ||
        h.ticketNumber.toLowerCase().includes(q) ||
        COFFEE_TYPE_LABELS[h.coffeeType || 'kopi_merah'].toLowerCase().includes(q) ||
        h.notes.toLowerCase().includes(q)
      );
    });
  }, [harvests, searchQuery, statusFilter, dateFrom, dateTo]);

  const filteredTotals = useMemo(() => {
    const cans = filtered.reduce((s, h) => s + (h.canCount || 0), 0);
    const revenue = filtered.reduce((s, h) => s + h.totalRevenue, 0);
    const avgPricePerCan = cans > 0 ? revenue / cans : 0;
    return { cans, revenue, avgPricePerCan };
  }, [filtered]);

  const canNum = Math.max(0, Number(canCount) || 0);
  const pricePerCanNum = Math.max(0, Math.round(Number(pricePerCan) || 0));
  const totalRevenueNum = Math.round(
    Number(totalRevenueInput) || (canNum > 0 && pricePerCanNum > 0 ? canNum * pricePerCanNum : 0)
  );

  const wagePerCanNum = Math.max(0, Number(wagePerCan) || 0);
  const totalPickingWagePreview = Math.round(canNum * wagePerCanNum);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!millName.trim()) {
      setFormError('Nama pengepul atau gudang kopi tujuan harus diisi.');
      return;
    }
    if (canNum <= 0) {
      setFormError('Jumlah kaleng kopi harus lebih dari 0.');
      return;
    }
    if (totalRevenueNum <= 0) {
      setFormError('Total pendapatan penjualan harus lebih dari Rp 0.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const basePayload = {
        date,
        blockName: '',
        millName: millName.trim(),
        ticketNumber: ticketNumber.trim(),
        coffeeType,
        canCount: canNum,
        wagePerCan: wagePerCanNum,
        pricePerCan: pricePerCanNum,
        totalRevenue: totalRevenueNum,
        status,
        notes: notes.trim(),
      };
      if (editingId) {
        await onUpdate(editingId, basePayload);
      } else {
        await onAdd({
          ...basePayload,
          autoRecordPickingWage,
          pickerName: pickerName.trim(),
        });
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data panen kopi.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCSV = () => {
    downloadCSV(
      `catatan-panen-kopi-${getTodayISO()}.csv`,
      [
        'Tanggal',
        'Jenis Kopi',
        'Pembeli / Gudang Kopi',
        'No Nota',
        'Jumlah Kaleng',
        'Harga Jual/Kaleng (Rp)',
        'Tarif Petik/Kaleng (Rp)',
        'Total Pendapatan (Rp)',
        'Status',
        'Catatan',
      ],
      filtered.map((h) => [
        h.date,
        COFFEE_TYPE_LABELS[h.coffeeType || 'kopi_merah'],
        h.millName,
        h.ticketNumber,
        h.canCount || 0,
        h.pricePerKg || 0,
        h.wagePerCan || 0,
        h.totalRevenue,
        h.status === 'verified' ? 'Terverifikasi' : 'Menunggu',
        h.notes,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari jenis kopi, pengepul, nomor nota..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'verified', 'pending'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'Semua' : st === 'verified' ? 'Terverifikasi' : 'Menunggu'}
              </button>
            ))}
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
              Catat Panen Kopi
            </button>
          )}
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-slate-600">
          <span>
            Menampilkan <strong className="text-slate-900 tabular-nums">{filtered.length}</strong> transaksi
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Total Volume: <strong className="text-slate-900 font-mono tabular-nums">{formatKaleng(filteredTotals.cans)}</strong>
          </span>
          {filteredTotals.avgPricePerCan > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Harga Rata-rata: <strong className="text-slate-900 font-mono tabular-nums">{formatIDR(filteredTotals.avgPricePerCan)}/kaleng</strong>
              </span>
            </>
          )}
        </div>
        <div className="text-sm font-semibold text-emerald-800 font-mono tabular-nums">
          Total: {formatIDR(filteredTotals.revenue)}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <p className="text-sm font-medium text-slate-900">
              Belum ada catatan panen kopi yang sesuai
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {isOwner
                ? 'Catat hasil panen per kaleng dan harga jual per kaleng ke pengepul/gudang untuk memulai pembukuan.'
                : 'Belum ada transaksi panen kopi yang dicatat oleh bendahara.'}
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Catat Panen Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <th className="py-3 px-4 text-left font-medium">Tanggal &amp; Nota</th>
                  <th className="py-3 px-4 text-left font-medium">Jenis Kopi &amp; Pembeli</th>
                  <th className="py-3 px-4 text-right font-medium">Jumlah Kaleng</th>
                  <th className="py-3 px-4 text-right font-medium">Harga / Kaleng</th>
                  <th className="py-3 px-4 text-right font-medium">Upah Petik</th>
                  <th className="py-3 px-4 text-right font-medium">Pendapatan</th>
                  <th className="py-3 px-4 text-left font-medium">Status</th>
                  {isOwner && <th className="py-3 px-4 text-right font-medium">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-mono tabular-nums text-slate-900 text-xs font-medium">
                        {formatDateID(h.date)}
                      </p>
                      <p className="font-mono text-xs text-slate-500">
                        {h.ticketNumber || '-'}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">
                        {COFFEE_TYPE_LABELS[h.coffeeType || 'kopi_merah']}
                      </p>
                      <p className="text-xs text-slate-500">
                        {h.millName}
                        {h.notes ? ` · ${h.notes}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                      {h.canCount ? formatKaleng(h.canCount) : '-'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {h.pricePerKg > 0 ? `${formatIDR(h.pricePerKg)}/klg` : '-'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {h.canCount && h.wagePerCan ? (
                        <div>
                          <p className="font-mono tabular-nums text-slate-900 text-xs">
                            {formatIDR(h.canCount * h.wagePerCan)}
                          </p>
                          <p className="font-mono tabular-nums text-[11px] text-slate-500">
                            @{formatIDR(h.wagePerCan)}/klg
                          </p>
                        </div>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-800 whitespace-nowrap">
                      {formatIDR(h.totalRevenue)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs">
                      {h.status === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Terverifikasi
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <Clock className="w-3.5 h-3.5" />
                          Menunggu
                        </span>
                      )}
                    </td>
                    {isOwner && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === h.id ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDelete(h.id);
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
                              onClick={() => openEditModal(h)}
                              aria-label="Edit catatan panen"
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(h.id)}
                              aria-label="Hapus catatan panen"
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

      {/* Add / Edit Modal (100% Kaleng unit & Price per Kaleng) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                {editingId ? 'Ubah Catatan Panen Kopi' : 'Catat Panen Kopi'}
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Tanggal Panen / Jual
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
                    Bentuk / Jenis Kopi
                  </label>
                  <select
                    value={coffeeType}
                    onChange={(e) => setCoffeeType(e.target.value as CoffeeType)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  >
                    {(Object.keys(COFFEE_TYPE_LABELS) as CoffeeType[]).map((ct) => (
                      <option key={ct} value={ct}>
                        {COFFEE_TYPE_LABELS[ct]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Nomor Nota / Surat Jalan
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.ticketNumberMax}
                    value={ticketNumber}
                    onChange={(e) => setTicketNumber(e.target.value)}
                    placeholder="KP-2026-081"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Pengepul / Gudang Kopi Tujuan
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.millNameMax}
                  value={millName}
                  onChange={(e) => setMillName(e.target.value)}
                  placeholder="Koperasi Kopi Gayo Mandiri / UD Pengepul Jaya"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
              </div>

              {/* Volume & Price per Kaleng Section */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Jumlah Kaleng
                  </label>
                  <input
                    type="number"
                    required
                    min="0.5"
                    step="0.5"
                    value={canCount}
                    onChange={(e) => handleCanOrPriceChange(e.target.value, pricePerCan)}
                    placeholder="Contoh: 85"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Harga Jual / Kaleng (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={pricePerCan}
                    onChange={(e) => handleCanOrPriceChange(canCount, e.target.value)}
                    placeholder="Contoh: 205000"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Total Pendapatan (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={totalRevenueInput}
                    onChange={(e) => setTotalRevenueInput(e.target.value)}
                    placeholder="17425000"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums font-semibold text-emerald-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
              </div>

              {/* Kaleng Picking Wage Method Section */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-800">
                    Upah Petik Metode Kaleng
                  </p>
                  {totalPickingWagePreview > 0 && (
                    <span className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                      Total Upah: {formatIDR(totalPickingWagePreview)}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tarif Upah Petik / Kaleng (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={wagePerCan}
                    onChange={(e) => setWagePerCan(e.target.value)}
                    placeholder="18000"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>

                {!editingId && totalPickingWagePreview > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-2.5">
                    <label className="flex items-center gap-2 text-xs text-slate-800 font-medium">
                      <input
                        type="checkbox"
                        checked={autoRecordPickingWage}
                        onChange={(e) => setAutoRecordPickingWage(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
                      />
                      <span>
                        Sekaligus catat Upah Petik ({canNum} kaleng = {formatIDR(totalPickingWagePreview)}) ke Kas Pengeluaran
                      </span>
                    </label>
                    {autoRecordPickingWage && (
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.recipientMax}
                        value={pickerName}
                        onChange={(e) => setPickerName(e.target.value)}
                        placeholder="Nama regu / pekerja petik (mis. Regu Ibu Aminah)"
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Status Pembayaran Pembeli
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'verified' | 'pending')}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  >
                    <option value="verified">Terverifikasi (Dana Masuk Kas)</option>
                    <option value="pending">Menunggu Pembayaran Pengepul</option>
                  </select>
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
                    placeholder="Keterangan mutu buah / pembayaran"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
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
                  {saving ? 'Menyimpan...' : editingId ? 'Simpan Perubahan' : 'Simpan Catatan Panen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
