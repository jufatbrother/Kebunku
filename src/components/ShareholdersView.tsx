import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  formatDateID,
  formatIDR,
  formatKaleng,
  getMonthStartISO,
  getTodayISO,
} from '../lib/format';
import {
  FIELD_LIMITS,
  type DistributionBatch,
  type ExpenseRecord,
  type HarvestRecord,
  type Shareholder,
  type ShareholderPayout,
} from '../types/treasury';

interface ShareholdersViewProps {
  shareholders: Shareholder[];
  harvests: HarvestRecord[];
  expenses: ExpenseRecord[];
  distributions: DistributionBatch[];
  isOwner: boolean;
  currentUserEmail: string;
  onAddShareholder: (data: {
    name: string;
    email: string;
    roleLabel: string;
    sharePercent: number;
    initialCapital: number;
    bankInfo: string;
    isActive: boolean;
  }) => Promise<void>;
  onUpdateShareholder: (
    id: string,
    data: {
      name: string;
      email: string;
      roleLabel: string;
      sharePercent: number;
      initialCapital: number;
      bankInfo: string;
      isActive: boolean;
    }
  ) => Promise<void>;
  onDeleteShareholder: (id: string) => Promise<void>;
  onCreateDistribution: (data: {
    periodLabel: string;
    startDate: string;
    endDate: string;
    totalHarvestKg: number;
    totalRevenue: number;
    totalExpenses: number;
    netProfit: number;
    notes: string;
  }) => Promise<void>;
  onLoadPayouts: (distributionId: string) => Promise<ShareholderPayout[]>;
  onMarkPayoutPaid: (
    distributionId: string,
    payoutId: string,
    paidDate: string,
    transferRef: string
  ) => Promise<void>;
  onSettleDistribution: (distributionId: string) => Promise<void>;
  onDeleteDistribution: (distributionId: string) => Promise<void>;
}

const ALLOCATION_COLORS = [
  'bg-emerald-800',
  'bg-slate-700',
  'bg-emerald-600',
  'bg-slate-500',
  'bg-amber-700',
  'bg-slate-400',
];

export function ShareholdersView({
  shareholders,
  harvests,
  expenses,
  distributions,
  isOwner,
  currentUserEmail,
  onAddShareholder,
  onUpdateShareholder,
  onDeleteShareholder,
  onCreateDistribution,
  onLoadPayouts,
  onMarkPayoutPaid,
  onSettleDistribution,
  onDeleteDistribution,
}: ShareholdersViewProps) {
  // Shareholder form modal state
  const [shModalOpen, setShModalOpen] = useState(false);
  const [editingShId, setEditingShId] = useState<string | null>(null);
  const [confirmDeleteShId, setConfirmDeleteShId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roleLabel, setRoleLabel] = useState('Pemegang Saham');
  const [sharePercent, setSharePercent] = useState('');
  const [initialCapital, setInitialCapital] = useState('0');
  const [bankInfo, setBankInfo] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [shSaving, setShSaving] = useState(false);
  const [shError, setShError] = useState<string | null>(null);

  // Distribution creation modal state
  const [distModalOpen, setDistModalOpen] = useState(false);
  const [periodLabel, setPeriodLabel] = useState('');
  const [startDate, setStartDate] = useState(getMonthStartISO());
  const [endDate, setEndDate] = useState(getTodayISO());
  const [distNotes, setDistNotes] = useState('');
  const [distSaving, setDistSaving] = useState(false);
  const [distError, setDistError] = useState<string | null>(null);

  // Expanded distribution & payouts cache
  const [expandedDistId, setExpandedDistId] = useState<string | null>(null);
  const [payoutsByDist, setPayoutsByDist] = useState<Record<string, ShareholderPayout[]>>({});
  const [loadingPayoutsFor, setLoadingPayoutsFor] = useState<string | null>(null);

  // Pay modal state
  const [payingPayout, setPayingPayout] = useState<{
    distId: string;
    payout: ShareholderPayout;
  } | null>(null);
  const [paidDate, setPaidDate] = useState(getTodayISO());
  const [transferRef, setTransferRef] = useState('');
  const [paySaving, setPaySaving] = useState(false);

  const activeShareholders = useMemo(
    () => shareholders.filter((s) => s.isActive),
    [shareholders]
  );

  const totalAllocatedPct = useMemo(
    () => activeShareholders.reduce((sum, s) => sum + s.sharePercent, 0),
    [activeShareholders]
  );

  const totalInitialCapital = useMemo(
    () => shareholders.reduce((sum, s) => sum + s.initialCapital, 0),
    [shareholders]
  );

  const isBalanced100 = Math.abs(totalAllocatedPct - 100) < 0.01;

  // Period computation preview for Distribution modal
  const periodCalculation = useMemo(() => {
    const pHarvests = harvests.filter(
      (h) => (!startDate || h.date >= startDate) && (!endDate || h.date <= endDate)
    );
    const pExpenses = expenses.filter(
      (e) => (!startDate || e.date >= startDate) && (!endDate || e.date <= endDate)
    );
    const totalHarvestCans = pHarvests.reduce((s, h) => s + (h.canCount || 0), 0);
    const totalRevenue = pHarvests.reduce((s, h) => s + h.totalRevenue, 0);
    const nonGuardExpenses = pExpenses
      .filter((e) => e.category !== 'upah_jaga_kebun')
      .reduce((s, e) => s + e.amount, 0);
    const guardPaidExpenses = pExpenses
      .filter((e) => e.category === 'upah_jaga_kebun')
      .reduce((s, e) => s + e.amount, 0);
    const netHarvestResult = totalRevenue - nonGuardExpenses;
    const guardShareAmount = Math.max(0, Math.round(netHarvestResult / 2));
    const effectiveGuardCost = Math.max(guardShareAmount, guardPaidExpenses);
    const totalExpenses = nonGuardExpenses + effectiveGuardCost;
    const netProfit = netHarvestResult - effectiveGuardCost;
    const distributable = Math.max(0, netProfit);

    return {
      harvestCount: pHarvests.length,
      expenseCount: pExpenses.length,
      totalHarvestCans,
      totalRevenue,
      nonGuardExpenses,
      netHarvestResult,
      guardShareAmount,
      effectiveGuardCost,
      totalExpenses,
      netProfit,
      distributable,
    };
  }, [harvests, expenses, startDate, endDate]);

  const openAddShareholder = () => {
    const remaining = Math.max(0, Number((100 - totalAllocatedPct).toFixed(2)));
    setEditingShId(null);
    setName('');
    setEmail('');
    setRoleLabel('Pemegang Saham');
    setSharePercent(remaining > 0 ? String(remaining) : '');
    setInitialCapital('0');
    setBankInfo('');
    setIsActive(true);
    setShError(null);
    setShModalOpen(true);
  };

  const openEditShareholder = (s: Shareholder) => {
    setEditingShId(s.id);
    setName(s.name);
    setEmail(s.email);
    setRoleLabel(s.roleLabel);
    setSharePercent(String(s.sharePercent));
    setInitialCapital(String(s.initialCapital));
    setBankInfo(s.bankInfo);
    setIsActive(s.isActive);
    setShError(null);
    setShModalOpen(true);
  };

  const handleSaveShareholder = async (e: FormEvent) => {
    e.preventDefault();
    const pct = Number(sharePercent) || 0;
    if (name.trim().length < 2) {
      setShError('Nama pemegang saham minimal 2 karakter.');
      return;
    }
    if (pct <= 0 || pct > 100) {
      setShError('Porsi saham harus di antara 0.01% hingga 100%.');
      return;
    }

    const otherPct = shareholders
      .filter((s) => s.isActive && s.id !== editingShId)
      .reduce((sum, s) => sum + s.sharePercent, 0);

    if (isActive && otherPct + pct > 100.01) {
      setShError(
        `Total porsi saham aktif akan melebihi 100% (sisa tersedia: ${Math.max(0, 100 - otherPct).toFixed(2)}%).`
      );
      return;
    }

    setShSaving(true);
    setShError(null);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        roleLabel: roleLabel.trim() || 'Pemegang Saham',
        sharePercent: pct,
        initialCapital: Math.max(0, Number(initialCapital) || 0),
        bankInfo: bankInfo.trim(),
        isActive,
      };
      if (editingShId) {
        await onUpdateShareholder(editingShId, payload);
      } else {
        await onAddShareholder(payload);
      }
      setShModalOpen(false);
    } catch (err) {
      setShError(err instanceof Error ? err.message : 'Gagal menyimpan pemegang saham.');
    } finally {
      setShSaving(false);
    }
  };

  const openDistributionModal = () => {
    const now = new Date();
    const monthLabel = new Intl.DateTimeFormat('id-ID', {
      month: 'long',
      year: 'numeric',
    }).format(now);
    setPeriodLabel(`Bagi Hasil ${monthLabel}`);
    setStartDate(getMonthStartISO());
    setEndDate(getTodayISO());
    setDistNotes('');
    setDistError(null);
    setDistModalOpen(true);
  };

  const handleCreateDistribution = async (e: FormEvent) => {
    e.preventDefault();
    if (!isBalanced100) {
      setDistError('Total porsi pemegang saham aktif harus tepat 100% sebelum tutup buku.');
      return;
    }
    if (periodLabel.trim().length < 2) {
      setDistError('Nama periode tutup buku harus diisi.');
      return;
    }
    if (periodCalculation.netProfit <= 0) {
      setDistError('Laba bersih pada rentang tanggal ini harus positif untuk dibagikan.');
      return;
    }

    setDistSaving(true);
    setDistError(null);
    try {
      await onCreateDistribution({
        periodLabel: periodLabel.trim(),
        startDate,
        endDate,
        totalHarvestKg: periodCalculation.totalHarvestCans,
        totalRevenue: periodCalculation.totalRevenue,
        totalExpenses: periodCalculation.totalExpenses,
        netProfit: periodCalculation.netProfit,
        notes: distNotes.trim(),
      });
      setDistModalOpen(false);
    } catch (err) {
      setDistError(err instanceof Error ? err.message : 'Gagal menerbitkan bagi hasil.');
    } finally {
      setDistSaving(false);
    }
  };

  const handleToggleDistribution = async (distId: string) => {
    if (expandedDistId === distId) {
      setExpandedDistId(null);
      return;
    }
    setExpandedDistId(distId);
    setLoadingPayoutsFor(distId);
    try {
      const list = await onLoadPayouts(distId);
      setPayoutsByDist((prev) => ({ ...prev, [distId]: list }));
    } finally {
      setLoadingPayoutsFor(null);
    }
  };

  const handleConfirmPayout = async (e: FormEvent) => {
    e.preventDefault();
    if (!payingPayout) return;
    setPaySaving(true);
    try {
      await onMarkPayoutPaid(
        payingPayout.distId,
        payingPayout.payout.id,
        paidDate,
        transferRef.trim() || 'TRF-TERVERIFIKASI'
      );
      const updated = await onLoadPayouts(payingPayout.distId);
      setPayoutsByDist((prev) => ({ ...prev, [payingPayout.distId]: updated }));
      setPayingPayout(null);
    } finally {
      setPaySaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Shareholder Registry & Equity Allocation */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Struktur Pemegang Saham &amp; Porsi Bagi Hasil
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Email pemegang saham yang terdaftar otomatis mendapat akses baca transparan ke seluruh pembukuan kebun.
            </p>
          </div>
          {isOwner && (
            <button
              type="button"
              onClick={openAddShareholder}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              Tambah Pemegang Saham
            </button>
          )}
        </div>

        {/* Visual Share Allocation Bar */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600">
              Total Modal Disetor: <strong className="font-mono tabular-nums text-slate-900">{formatIDR(totalInitialCapital)}</strong>
            </span>
            <span
              className={`font-mono tabular-nums font-semibold ${
                isBalanced100 ? 'text-emerald-800' : 'text-amber-700'
              }`}
            >
              Alokasi Aktif: {totalAllocatedPct.toFixed(1)}% / 100%
            </span>
          </div>
          <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden flex">
            {activeShareholders.map((s, idx) => (
              <div
                key={s.id}
                title={`${s.name}: ${s.sharePercent}%`}
                className={`${ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length]} h-full transition-all duration-200 border-r border-white last:border-r-0`}
                style={{ width: `${Math.min(100, s.sharePercent)}%` }}
              />
            ))}
          </div>
        </div>

        {shareholders.length === 0 ? (
          <div className="py-10 text-center border-t border-slate-100">
            <p className="text-sm text-slate-600">
              Belum ada pemegang saham terdaftar.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-slate-100 pt-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 text-left font-medium">Nama &amp; Peran</th>
                  <th className="py-2.5 text-left font-medium">Email Akses Audit</th>
                  <th className="py-2.5 text-left font-medium">Rekening Tujuan</th>
                  <th className="py-2.5 text-right font-medium">Modal Awal</th>
                  <th className="py-2.5 text-right font-medium">Porsi Saham</th>
                  <th className="py-2.5 text-left font-medium pl-4">Status</th>
                  {isOwner && <th className="py-2.5 text-right font-medium">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shareholders.map((s) => {
                  const isCurrentUser =
                    s.email &&
                    currentUserEmail &&
                    s.email.toLowerCase() === currentUserEmail.toLowerCase();
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">
                          {s.name}
                          {isCurrentUser ? ' (Anda)' : ''}
                        </p>
                        <p className="text-xs text-slate-500">{s.roleLabel}</p>
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                        {s.email || '-'}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-600">
                        {s.bankInfo || '-'}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatIDR(s.initialCapital)}
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                        {s.sharePercent.toFixed(1)}%
                      </td>
                      <td className="py-3 pl-4 whitespace-nowrap text-xs">
                        {s.isActive ? (
                          <span className="text-emerald-800 font-medium">Aktif</span>
                        ) : (
                          <span className="text-slate-400">Nonaktif</span>
                        )}
                      </td>
                      {isOwner && (
                        <td className="py-3 text-right whitespace-nowrap">
                          {confirmDeleteShId === s.id ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteShareholder(s.id);
                                  setConfirmDeleteShId(null);
                                }}
                                className="text-xs font-semibold text-red-700 hover:underline"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteShId(null)}
                                className="text-xs text-slate-500 hover:text-slate-900"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditShareholder(s)}
                                aria-label="Edit pemegang saham"
                                className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteShId(s.id)}
                                aria-label="Hapus pemegang saham"
                                className="p-1.5 text-slate-500 hover:text-red-700 rounded hover:bg-red-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 2: Tutup Buku & Profit-Sharing Distribution Batches */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Riwayat Tutup Buku &amp; Pencairan Bagi Hasil
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Setiap periode tutup buku mengunci nominal pembagian dividen sesuai transaksi panen dan biaya di rentang tanggal tersebut.
            </p>
          </div>
          {isOwner && (
            <button
              type="button"
              onClick={openDistributionModal}
              disabled={!isBalanced100 || activeShareholders.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Tutup Buku &amp; Bagi Hasil
            </button>
          )}
        </div>

        {distributions.length === 0 ? (
          <div className="py-10 text-center border-t border-slate-100">
            <p className="text-sm text-slate-600">
              Belum ada periode tutup buku bagi hasil yang diterbitkan.
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Pastikan total porsi pemegang saham aktif mencapai 100%, lalu buat periode tutup buku untuk mencatat pencairan.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {distributions.map((dist) => {
              const isExpanded = expandedDistId === dist.id;
              const payouts = payoutsByDist[dist.id] || [];
              const allPaid =
                payouts.length > 0 && payouts.every((p) => p.status === 'paid');

              return (
                <div key={dist.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-3">
                        <h3 className="text-sm font-semibold text-slate-900">
                          {dist.periodLabel}
                        </h3>
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          {formatDateID(dist.startDate)} – {formatDateID(dist.endDate)}
                        </span>
                        {dist.status === 'settled' ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800">
                            <Lock className="w-3.5 h-3.5" />
                            Selesai &amp; Terkunci
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            Proses Pencairan
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums">
                          Kopi: {formatKaleng(dist.totalHarvestKg)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Pendapatan: {formatIDR(dist.totalRevenue)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Biaya: {formatIDR(dist.totalExpenses)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums font-semibold text-emerald-800">
                          Dibagikan: {formatIDR(dist.distributedAmount)}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleDistribution(dist.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <span>{isExpanded ? 'Tutup Rincian' : 'Rincian Pencairan'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {isOwner && dist.status !== 'settled' && (
                        <button
                          type="button"
                          onClick={() => onDeleteDistribution(dist.id)}
                          aria-label="Batalkan periode tutup buku"
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-slate-100">
                      {loadingPayoutsFor === dist.id ? (
                        <p className="text-xs text-slate-500 py-4">
                          Memuat rincian transfer pemegang saham...
                        </p>
                      ) : payouts.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4">
                          Tidak ada daftar pencairan pada periode ini.
                        </p>
                      ) : (
                        <div className="space-y-4">
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                              <thead>
                                <tr className="border-b border-slate-200 text-slate-500">
                                  <th className="py-2 text-left font-medium">Pemegang Saham</th>
                                  <th className="py-2 text-right font-medium">Porsi</th>
                                  <th className="py-2 text-right font-medium">Hak Bagi Hasil</th>
                                  <th className="py-2 text-left font-medium pl-4">Status Transfer</th>
                                  <th className="py-2 text-left font-medium">Bukti / Tanggal</th>
                                  {isOwner && dist.status !== 'settled' && (
                                    <th className="py-2 text-right font-medium">Aksi</th>
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {payouts.map((p) => (
                                  <tr key={p.id}>
                                    <td className="py-2.5 pr-3">
                                      <p className="font-medium text-slate-900">
                                        {p.shareholderName}
                                      </p>
                                      <p className="text-slate-500 font-mono">
                                        {p.shareholderEmail || '-'}
                                      </p>
                                    </td>
                                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-700">
                                      {p.sharePercent.toFixed(1)}%
                                    </td>
                                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                                      {formatIDR(p.amount)}
                                    </td>
                                    <td className="py-2.5 pl-4">
                                      {p.status === 'paid' ? (
                                        <span className="inline-flex items-center gap-1 text-emerald-800 font-medium">
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          Sudah Ditransfer
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                          <Clock className="w-3.5 h-3.5" />
                                          Belum Dicairkan
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 font-mono text-slate-600">
                                      {p.status === 'paid'
                                        ? `${formatDateID(p.paidDate)} · ${p.transferRef}`
                                        : '-'}
                                    </td>
                                    {isOwner && dist.status !== 'settled' && (
                                      <td className="py-2.5 text-right">
                                        {p.status === 'pending' ? (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setPaidDate(getTodayISO());
                                              setTransferRef('');
                                              setPayingPayout({ distId: dist.id, payout: p });
                                            }}
                                            className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md whitespace-nowrap"
                                          >
                                            Catat Transfer
                                          </button>
                                        ) : (
                                          <span className="text-slate-400">Lunas</span>
                                        )}
                                      </td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {isOwner && dist.status !== 'settled' && allPaid && (
                            <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
                              <p className="text-xs text-emerald-900">
                                Seluruh hak pemegang saham pada periode ini telah ditransfer. Kunci periode untuk arsip audit permanen.
                              </p>
                              <button
                                type="button"
                                onClick={() => onSettleDistribution(dist.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg whitespace-nowrap"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                Selesaikan &amp; Kunci
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Add/Edit Shareholder */}
      {shModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                {editingShId ? 'Ubah Data Pemegang Saham' : 'Tambah Pemegang Saham'}
              </h2>
              <button
                type="button"
                onClick={() => setShModalOpen(false)}
                aria-label="Tutup"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveShareholder} className="mt-5 space-y-4">
              {shError && (
                <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                  {shError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.shareholderNameMax}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: H. Rahmat Hidayat"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Peran / Keterangan
                  </label>
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.roleLabelMax}
                    value={roleLabel}
                    onChange={(e) => setRoleLabel(e.target.value)}
                    placeholder="Pemodal Mitra / Pengelola"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email Google (Untuk Akses Laporan Transparan)
                </label>
                <input
                  type="email"
                  maxLength={FIELD_LIMITS.emailMax}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="investor@gmail.com"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Porsi Bagi Hasil (%)
                  </label>
                  <input
                    type="number"
                    required
                    min="0.1"
                    max="100"
                    step="0.1"
                    value={sharePercent}
                    onChange={(e) => setSharePercent(e.target.value)}
                    placeholder="30"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Modal Awal Disetor (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={initialCapital}
                    onChange={(e) => setInitialCapital(e.target.value)}
                    placeholder="500000000"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Informasi Rekening Transfer
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.bankInfoMax}
                  value={bankInfo}
                  onChange={(e) => setBankInfo(e.target.value)}
                  placeholder="BCA · 8012-4491-22 a.n. Rahmat"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
                />
                <span>Pemegang saham aktif dalam pembagian hasil</span>
              </label>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={shSaving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg disabled:opacity-60"
                >
                  {shSaving ? 'Menyimpan...' : 'Simpan Pemegang Saham'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Distribution Batch */}
      {distModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl p-6 my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                Tutup Buku &amp; Terbitkan Bagi Hasil
              </h2>
              <button
                type="button"
                onClick={() => setDistModalOpen(false)}
                aria-label="Tutup"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDistribution} className="mt-5 space-y-4">
              {distError && (
                <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
                  {distError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nama Periode Tutup Buku
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.periodLabelMax}
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                  placeholder="Bagi Hasil Desember 2026"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Calculated Audit Preview */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Panen Kopi ({periodCalculation.harvestCount} transaksi)</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatKaleng(periodCalculation.totalHarvestCans)} · {formatIDR(periodCalculation.totalRevenue)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Biaya Petik &amp; Operasional</span>
                  <span className="font-mono tabular-nums text-red-700">
                    -{formatIDR(periodCalculation.nonGuardExpenses)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-medium text-slate-800">
                  <span>Hasil Panen Bersih</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {formatIDR(periodCalculation.netHarvestResult)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Upah Jaga Kebun (Bagi 2 / 50%)</span>
                  <span className="font-mono tabular-nums text-red-700">
                    -{formatIDR(periodCalculation.effectiveGuardCost)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-semibold text-sm">
                  <span className="text-slate-900">Laba Bersih Pemegang Saham</span>
                  <span
                    className={`font-mono tabular-nums ${
                      periodCalculation.netProfit > 0 ? 'text-emerald-800' : 'text-red-700'
                    }`}
                  >
                    {formatIDR(periodCalculation.netProfit)}
                  </span>
                </div>

                {periodCalculation.distributable > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-1">
                    <p className="font-medium text-slate-700 mb-1">Rincian Jatah Saham:</p>
                    {activeShareholders.map((s) => (
                      <div key={s.id} className="flex justify-between text-slate-600">
                        <span>
                          {s.name} ({s.sharePercent.toFixed(1)}%)
                        </span>
                        <span className="font-mono tabular-nums text-slate-900 font-medium">
                          {formatIDR((periodCalculation.distributable * s.sharePercent) / 100)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Catatan Tutup Buku
                </label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.notesMax}
                  value={distNotes}
                  onChange={(e) => setDistNotes(e.target.value)}
                  placeholder="Disetujui bersama seluruh pemegang saham"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDistModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={distSaving || periodCalculation.netProfit <= 0}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg disabled:opacity-60"
                >
                  {distSaving ? 'Memproses...' : 'Terbitkan Bagi Hasil'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Mark Payout as Paid */}
      {payingPayout && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h2 className="text-base font-semibold text-slate-900">
                Konfirmasi Transfer Bagi Hasil
              </h2>
              <button
                type="button"
                onClick={() => setPayingPayout(null)}
                aria-label="Tutup"
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmPayout} className="mt-5 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1">
                <p className="font-semibold text-slate-900">
                  {payingPayout.payout.shareholderName} ({payingPayout.payout.sharePercent.toFixed(1)}%)
                </p>
                <p className="text-emerald-800 font-mono tabular-nums text-sm font-bold">
                  {formatIDR(payingPayout.payout.amount)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Tanggal Transfer
                </label>
                <input
                  type="date"
                  required
                  value={paidDate}
                  onChange={(e) => setPaidDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nomor Referensi / Bukti Transfer
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.transferRefMax}
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                  placeholder="Contoh: TRF-BCA-20261210"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPayingPayout(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={paySaving}
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg disabled:opacity-60"
                >
                  {paySaving ? 'Menyimpan...' : 'Tandai Sudah Ditransfer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
