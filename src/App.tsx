import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Building2,
  Coffee,
  FileBarChart2,
  FileDown,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Receipt,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EstateSetupModal } from './components/EstateSetupModal';
import { ExpensesView } from './components/ExpensesView';
import { HarvestsView } from './components/HarvestsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OverviewView } from './components/OverviewView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportsView } from './components/ReportsView';
import { ShareholdersView } from './components/ShareholdersView';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signOutUser,
} from './lib/firebase';
import {
  createDistributionBatch,
  createEstate,
  createExpense,
  createHarvest,
  createSampleEstate,
  createShareholder,
  deleteDistributionBatch,
  deleteExpense,
  deleteHarvest,
  deleteShareholder,
  ensureUserProfile,
  fetchDistributionPayouts,
  fetchUserEstates,
  markPayoutPaid,
  saveActiveEstateId,
  settleDistributionBatch,
  updateEstateDetails,
  updateExpense,
  updateHarvest,
  updateShareholder,
} from './services/treasuryService';
import type {
  ActiveTab,
  DistributionBatch,
  Estate,
  ExpenseRecord,
  HarvestRecord,
  Shareholder,
} from './types/treasury';

import { exportFinancialRecapPDF } from './lib/pdfReport';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'harvests', label: 'Panen Kopi', icon: Coffee },
  { id: 'expenses', label: 'Kas & Upah', icon: Receipt },
  { id: 'shareholders', label: 'Pemegang Saham', icon: Users },
  { id: 'reports', label: 'Rekapan & PDF', icon: FileBarChart2 },
];

function TreasuryApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [estates, setEstates] = useState<Estate[]>([]);
  const [estatesLoading, setEstatesLoading] = useState(false);
  const [activeEstateId, setActiveEstateId] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [harvests, setHarvests] = useState<HarvestRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [shareholders, setShareholders] = useState<Shareholder[]>([]);
  const [distributions, setDistributions] = useState<DistributionBatch[]>([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  const [estateModalMode, setEstateModalMode] = useState<'create' | 'edit' | null>(null);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [quickHarvestModal, setQuickHarvestModal] = useState(false);
  const [quickExpenseModal, setQuickExpenseModal] = useState(false);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load user profile & estates when authenticated
  useEffect(() => {
    if (!authReady || !user) {
      setEstates([]);
      setActiveEstateId(null);
      return;
    }
    let cancelled = false;
    const init = async () => {
      setEstatesLoading(true);
      try {
        const preferredId = await ensureUserProfile(user);
        const list = await fetchUserEstates(user.uid, user.email || '');
        if (cancelled) return;
        setEstates(list);
        if (list.length > 0) {
          const match = list.find((e) => e.id === preferredId);
          setActiveEstateId(match ? match.id : list[0].id);
        } else {
          setActiveEstateId(null);
        }
      } finally {
        if (!cancelled) setEstatesLoading(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  // Live subcollection listeners for activeEstateId
  useEffect(() => {
    if (!authReady || !user || !activeEstateId) {
      setHarvests([]);
      setExpenses([]);
      setShareholders([]);
      setDistributions([]);
      return;
    }

    setLedgerLoading(true);
    const harvestsPath = `estates/${activeEstateId}/harvests`;
    const expensesPath = `estates/${activeEstateId}/expenses`;
    const shareholdersPath = `estates/${activeEstateId}/shareholders`;
    const distributionsPath = `estates/${activeEstateId}/distributions`;

    const unsubHarvests = onSnapshot(
      query(collection(db, harvestsPath), orderBy('date', 'desc'), limit(200)),
      (snap) => {
        setHarvests(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HarvestRecord, 'id'>) }))
        );
        setLedgerLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, harvestsPath)
    );

    const unsubExpenses = onSnapshot(
      query(collection(db, expensesPath), orderBy('date', 'desc'), limit(200)),
      (snap) => {
        setExpenses(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExpenseRecord, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, expensesPath)
    );

    const unsubShareholders = onSnapshot(
      query(collection(db, shareholdersPath), orderBy('sharePercent', 'desc'), limit(50)),
      (snap) => {
        setShareholders(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Shareholder, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, shareholdersPath)
    );

    const unsubDistributions = onSnapshot(
      query(collection(db, distributionsPath), orderBy('startDate', 'desc'), limit(50)),
      (snap) => {
        setDistributions(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DistributionBatch, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, distributionsPath)
    );

    return () => {
      unsubHarvests();
      unsubExpenses();
      unsubShareholders();
      unsubDistributions();
    };
  }, [authReady, user, activeEstateId]);

  const activeEstate = useMemo(
    () => estates.find((e) => e.id === activeEstateId) || null,
    [estates, activeEstateId]
  );

  const isOwner = Boolean(activeEstate && user && activeEstate.ownerId === user.uid);

  const refreshEstates = async (selectId?: string) => {
    if (!user) return;
    const list = await fetchUserEstates(user.uid, user.email || '');
    setEstates(list);
    if (selectId) {
      setActiveEstateId(selectId);
      await saveActiveEstateId(user.uid, selectId);
    }
  };

  const handleSelectEstate = async (id: string) => {
    setActiveEstateId(id);
    if (user) {
      await saveActiveEstateId(user.uid, id);
    }
  };

  const handleCreateSample = async () => {
    if (!user) return;
    setSampleLoading(true);
    try {
      const id = await createSampleEstate(user);
      await refreshEstates(id);
    } finally {
      setSampleLoading(false);
    }
  };

  const handleDownloadFullPDF = () => {
    if (!activeEstate) return;
    exportFinancialRecapPDF({
      estate: activeEstate,
      periodLabel: 'Seluruh Periode Tercatat',
      harvests,
      expenses,
      shareholders,
      distributions,
    });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Memuat sistem pembukuan...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  if (estatesLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <p className="text-sm text-slate-500">Memuat data kebun kopi Anda...</p>
      </div>
    );
  }

  // Empty Onboarding Screen when user has no estates yet
  if (!activeEstate) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Kebunku
          </span>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-600 hidden sm:inline">{user.email}</span>
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => signOutUser()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 space-y-6">
            <div>
              <p className="text-xs font-medium text-emerald-800">
                Selamat datang, {user.displayName || user.email}
              </p>
              <h1 className="text-xl font-bold text-slate-900 mt-1">
                Mulai Pembukuan Kebun Kopi
              </h1>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Anda belum memiliki kebun kopi yang terhubung. Buat pembukuan kebun
                baru sebagai bendahara, atau buat contoh kebun kopi siap pakai dengan
                upah petik hitung kaleng dan upah jaga kebun.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => setEstateModalMode('create')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Buat Kebun Baru
              </button>
              <button
                type="button"
                onClick={handleCreateSample}
                disabled={sampleLoading}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
              >
                {sampleLoading ? 'Menyiapkan Data...' : 'Buat Kebun Contoh'}
              </button>
            </div>

            <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
              Catatan untuk Pemegang Saham: Jika Anda ingin memantau laporan kebun
              milik mitra, minta bendahara kebun menambahkan email{' '}
              <span className="font-mono text-slate-700">{user.email}</span> ke daftar
              pemegang saham.
            </p>
          </div>
        </main>

        <EstateSetupModal
          isOpen={estateModalMode === 'create'}
          mode="create"
          onClose={() => setEstateModalMode(null)}
          onSubmit={async (data) => {
            const newId = await createEstate(user, {
              ...data,
              memberEmails: user.email ? [user.email] : [],
            });
            await refreshEstates(newId);
          }}
        />
      </div>
    );
  }

  const activeNavItem = NAV_ITEMS.find((n) => n.id === activeTab)!;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-[260px] lg:shrink-0 bg-white border-r border-slate-200 flex-col justify-between">
        <div className="p-5 space-y-6">
          <div className="flex items-center justify-between">
            <span className="text-lg font-bold tracking-tight text-slate-900">
              Kebunku
            </span>
          </div>

          {/* Estate Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-500">
              Kebun Kopi Aktif
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={activeEstate.id}
                onChange={(e) => handleSelectEstate(e.target.value)}
                className="flex-1 min-w-0 px-2.5 py-2 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg truncate focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
              >
                {estates.map((est) => (
                  <option key={est.id} value={est.id}>
                    {est.name}
                  </option>
                ))}
              </select>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => setEstateModalMode('edit')}
                  aria-label="Pengaturan Kebun"
                  className="p-2 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 shrink-0"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 truncate">
              {activeEstate.location || 'Lokasi belum diisi'} · {activeEstate.areaHa} Ha
            </p>
          </div>

          {/* Navigation */}
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-emerald-50 text-emerald-900'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-emerald-800' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setEstateModalMode('create')}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Tambah Kebun Baru</span>
            </button>
          </div>
        </div>

        {/* User Footer */}
        <div className="p-5 border-t border-slate-200 space-y-3">
          <div>
            <p className="text-xs font-semibold text-slate-900 truncate">
              {user.displayName || 'Pengguna'}
            </p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
            <p className="text-xs font-medium text-emerald-800 mt-1">
              {isOwner ? 'Peran: Bendahara (Akses Kelola)' : 'Peran: Pemegang Saham (Audit)'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => signOutUser()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Akun</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 bg-white h-full flex flex-col justify-between p-5 z-10">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-lg font-bold text-slate-900">Kebunku</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <select
                value={activeEstate.id}
                onChange={(e) => {
                  void handleSelectEstate(e.target.value);
                  setMobileMenuOpen(false);
                }}
                className="w-full px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
              >
                {estates.map((est) => (
                  <option key={est.id} value={est.id}>
                    {est.name}
                  </option>
                ))}
              </select>

              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                        active
                          ? 'bg-emerald-50 text-emerald-900'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setEstateModalMode('create');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Tambah Kebun Baru</span>
              </button>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <p className="text-xs text-slate-600 truncate">{user.email}</p>
              <button
                type="button"
                onClick={() => signOutUser()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar Akun
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka navigasi"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>{activeEstate.name}</span>
              <span className="mx-2" aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900">{activeNavItem.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleDownloadFullPDF}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">PDF</span>
              <span className="hidden sm:inline">Unduh PDF</span>
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('harvests');
                  setQuickHarvestModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="sm:hidden">Panen</span>
                <span className="hidden sm:inline">Catat Panen Kopi</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {!isOwner && (
            <div className="no-print mb-6 bg-slate-100 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-700">
              Anda masuk sebagai <strong>Pemegang Saham (Mode Audit Transparan)</strong>.
              Seluruh data panen kopi, upah petik kaleng, upah jaga kebun bagi 2, dan bagi hasil ditampilkan langsung sesuai catatan bendahara kebun.
            </div>
          )}

          {ledgerLoading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  harvests={harvests}
                  expenses={expenses}
                  shareholders={shareholders}
                  distributions={distributions}
                  isOwner={isOwner}
                  onNavigate={setActiveTab}
                  onQuickAddHarvest={() => {
                    setActiveTab('harvests');
                    setQuickHarvestModal(true);
                  }}
                  onQuickAddExpense={() => {
                    setActiveTab('expenses');
                    setQuickExpenseModal(true);
                  }}
                  onDownloadPDF={handleDownloadFullPDF}
                />
              )}

              {activeTab === 'harvests' && (
                <HarvestsView
                  harvests={harvests}
                  isOwner={isOwner}
                  onAdd={async (data) => {
                    await createHarvest(activeEstate.id, user.uid, data);
                  }}
                  onUpdate={async (id, data) => {
                    await updateHarvest(activeEstate.id, id, data);
                  }}
                  onDelete={async (id) => {
                    await deleteHarvest(activeEstate.id, id);
                  }}
                  externalOpenModal={quickHarvestModal}
                  onExternalModalHandled={() => setQuickHarvestModal(false)}
                />
              )}

              {activeTab === 'expenses' && (
                <ExpensesView
                  expenses={expenses}
                  harvests={harvests}
                  isOwner={isOwner}
                  onAdd={async (data) => {
                    await createExpense(activeEstate.id, user.uid, data);
                  }}
                  onUpdate={async (id, data) => {
                    await updateExpense(activeEstate.id, id, data);
                  }}
                  onDelete={async (id) => {
                    await deleteExpense(activeEstate.id, id);
                  }}
                  externalOpenModal={quickExpenseModal}
                  onExternalModalHandled={() => setQuickExpenseModal(false)}
                />
              )}

              {activeTab === 'shareholders' && (
                <ShareholdersView
                  shareholders={shareholders}
                  harvests={harvests}
                  expenses={expenses}
                  distributions={distributions}
                  isOwner={isOwner}
                  currentUserEmail={user.email || ''}
                  onAddShareholder={async (data) => {
                    await createShareholder(activeEstate.id, user.uid, shareholders, data);
                  }}
                  onUpdateShareholder={async (id, data) => {
                    await updateShareholder(
                      activeEstate.id,
                      id,
                      shareholders,
                      data
                    );
                  }}
                  onDeleteShareholder={async (id) => {
                    await deleteShareholder(activeEstate.id, id, shareholders);
                  }}
                  onCreateDistribution={async (data) => {
                    await createDistributionBatch(activeEstate.id, user.uid, {
                      ...data,
                      shareholders,
                    });
                  }}
                  onLoadPayouts={async (distId) =>
                    fetchDistributionPayouts(activeEstate.id, distId)
                  }
                  onMarkPayoutPaid={async (distId, payoutId, paidDate, transferRef) => {
                    await markPayoutPaid(
                      activeEstate.id,
                      distId,
                      payoutId,
                      paidDate,
                      transferRef
                    );
                  }}
                  onSettleDistribution={async (distId) => {
                    await settleDistributionBatch(activeEstate.id, distId);
                  }}
                  onDeleteDistribution={async (distId) => {
                    await deleteDistributionBatch(activeEstate.id, distId);
                  }}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsView
                  estate={activeEstate}
                  harvests={harvests}
                  expenses={expenses}
                  shareholders={shareholders}
                  distributions={distributions}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Create or Edit Estate Modal */}
      <EstateSetupModal
        isOpen={estateModalMode !== null}
        mode={estateModalMode === 'edit' ? 'edit' : 'create'}
        initialValues={
          estateModalMode === 'edit'
            ? {
                name: activeEstate.name,
                location: activeEstate.location,
                areaHa: activeEstate.areaHa,
              }
            : undefined
        }
        onClose={() => setEstateModalMode(null)}
        onSubmit={async (data) => {
          if (estateModalMode === 'edit') {
            await updateEstateDetails(activeEstate.id, {
              ...data,
              memberEmails: activeEstate.memberEmails,
            });
            await refreshEstates(activeEstate.id);
          } else {
            const newId = await createEstate(user, {
              ...data,
              memberEmails: user.email ? [user.email] : [],
            });
            await refreshEstates(newId);
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TreasuryApp />
      <OfflineIndicator />
    </ErrorBoundary>
  );
}
