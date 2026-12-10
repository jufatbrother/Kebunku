import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  DATE_REGEX,
  FIELD_LIMITS,
  type CoffeeType,
  type DistributionBatch,
  type Estate,
  type ExpenseCategory,
  type ExpenseRecord,
  type HarvestRecord,
  type Shareholder,
  type ShareholderPayout,
} from '../types/treasury';

function clampStr(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function sanitizeDate(dateStr: string): string {
  const trimmed = dateStr.trim().slice(0, 10);
  if (DATE_REGEX.test(trimmed)) return trimmed;
  const now = new Date();
  return now.toISOString().slice(0, 10);
}

function normalizeEmailList(emails: string[]): string[] {
  const unique = new Set<string>();
  for (const raw of emails) {
    const clean = raw.trim().toLowerCase().slice(0, FIELD_LIMITS.emailMax);
    if (clean.length >= 3 && clean.includes('@')) {
      unique.add(clean);
    }
    if (unique.size >= FIELD_LIMITS.memberEmailsMax) break;
  }
  return Array.from(unique);
}

export async function ensureUserProfile(user: User): Promise<string | undefined> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: clampStr(user.displayName || user.email || 'Pengguna', 120),
        email: clampStr((user.email || '').toLowerCase(), FIELD_LIMITS.emailMax),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return undefined;
    }
    const data = snap.data();
    return typeof data.activeEstateId === 'string' ? data.activeEstateId : undefined;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveActiveEstateId(uid: string, estateId: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeEstateId: clampStr(estateId, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserEstates(uid: string, email: string): Promise<Estate[]> {
  const path = 'estates';
  const normalizedEmail = email.trim().toLowerCase();
  try {
    const ownedQuery = query(
      collection(db, 'estates'),
      where('ownerId', '==', uid),
      limit(20)
    );
    const memberQuery = query(
      collection(db, 'estates'),
      where('memberEmails', 'array-contains', normalizedEmail),
      limit(20)
    );

    const [ownedSnap, memberSnap] = await Promise.all([
      getDocs(ownedQuery),
      getDocs(memberQuery),
    ]);

    const estateMap = new Map<string, Estate>();
    for (const d of ownedSnap.docs) {
      estateMap.set(d.id, { id: d.id, ...(d.data() as Omit<Estate, 'id'>) });
    }
    for (const d of memberSnap.docs) {
      if (!estateMap.has(d.id)) {
        estateMap.set(d.id, { id: d.id, ...(d.data() as Omit<Estate, 'id'>) });
      }
    }

    return Array.from(estateMap.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createEstate(
  user: User,
  input: { name: string; location: string; areaHa: number; memberEmails?: string[] }
): Promise<string> {
  const estateRef = doc(collection(db, 'estates'));
  const path = `estates/${estateRef.id}`;
  try {
    await setDoc(estateRef, {
      name: clampStr(input.name, FIELD_LIMITS.estateNameMax),
      location: clampStr(input.location, FIELD_LIMITS.locationMax),
      areaHa: Math.max(0, Math.min(1000000, Number(input.areaHa) || 0)),
      ownerId: user.uid,
      ownerEmail: clampStr(user.email || '', FIELD_LIMITS.emailMax),
      memberEmails: normalizeEmailList(input.memberEmails || []),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return estateRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEstateDetails(
  estateId: string,
  input: { name: string; location: string; areaHa: number; memberEmails: string[] }
): Promise<void> {
  const path = `estates/${estateId}`;
  try {
    await updateDoc(doc(db, 'estates', estateId), {
      name: clampStr(input.name, FIELD_LIMITS.estateNameMax),
      location: clampStr(input.location, FIELD_LIMITS.locationMax),
      areaHa: Math.max(0, Math.min(1000000, Number(input.areaHa) || 0)),
      memberEmails: normalizeEmailList(input.memberEmails),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface HarvestInput {
  date: string;
  blockName?: string;
  millName: string;
  ticketNumber: string;
  coffeeType: CoffeeType;
  canCount: number;
  wagePerCan: number;
  pricePerCan: number;
  totalRevenue: number;
  status: 'verified' | 'pending';
  notes: string;
  autoRecordPickingWage?: boolean;
  pickerName?: string;
}

export async function createHarvest(
  estateId: string,
  uid: string,
  input: HarvestInput
): Promise<string> {
  const ref = doc(collection(db, 'estates', estateId, 'harvests'));
  const path = `estates/${estateId}/harvests/${ref.id}`;
  const cans = Math.max(0, Number(input.canCount) || 0);
  const pricePerCan = Math.max(0, Math.round(Number(input.pricePerCan) || 0));
  const computedRevenue = cans > 0 && pricePerCan > 0 ? Math.round(cans * pricePerCan) : 0;
  const totalRevenue = Math.max(1, Math.round(Number(input.totalRevenue) || computedRevenue));
  const wagePerCan = Math.max(0, Math.round(Number(input.wagePerCan) || 0));
  const pickingTotal = Math.round(cans * wagePerCan);

  const shouldRecordExpense = Boolean(input.autoRecordPickingWage && cans > 0 && wagePerCan > 0 && pickingTotal > 0);

  const harvestDoc = {
    estateId,
    date: sanitizeDate(input.date),
    blockName: clampStr(input.blockName || '', FIELD_LIMITS.blockNameMax),
    millName: clampStr(input.millName, FIELD_LIMITS.millNameMax) || 'Gudang Kopi Mitra',
    ticketNumber: clampStr(input.ticketNumber, FIELD_LIMITS.ticketNumberMax),
    coffeeType: input.coffeeType,
    canCount: cans,
    wagePerCan,
    grossWeightKg: 0,
    deductionKg: 0,
    netWeightKg: 0,
    pricePerKg: pricePerCan,
    totalRevenue,
    status: input.status === 'pending' ? 'pending' : 'verified',
    notes: clampStr(input.notes, FIELD_LIMITS.notesMax),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (shouldRecordExpense) {
      const batch = writeBatch(db);
      batch.set(ref, harvestDoc);

      const expRef = doc(collection(db, 'estates', estateId, 'expenses'));
      batch.set(expRef, {
        estateId,
        date: sanitizeDate(input.date),
        category: 'upah_petik',
        description: clampStr(
          `Upah petik kopi ${cans} kaleng`,
          FIELD_LIMITS.descriptionMax
        ),
        recipient: clampStr(input.pickerName || 'Tim Pemetik Kopi', FIELD_LIMITS.recipientMax),
        canCount: cans,
        ratePerCan: wagePerCan,
        amount: pickingTotal,
        receiptRef: clampStr(input.ticketNumber || 'UPH-PETIK', FIELD_LIMITS.receiptRefMax),
        notes: clampStr(
          `Perhitungan otomatis: ${cans} kaleng × Rp ${wagePerCan.toLocaleString('id-ID')}/kaleng`,
          FIELD_LIMITS.notesMax
        ),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      return ref.id;
    }

    await setDoc(ref, harvestDoc);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateHarvest(
  estateId: string,
  harvestId: string,
  input: Omit<HarvestInput, 'autoRecordPickingWage' | 'pickerName'>
): Promise<void> {
  const path = `estates/${estateId}/harvests/${harvestId}`;
  const cans = Math.max(0, Number(input.canCount) || 0);
  const pricePerCan = Math.max(0, Math.round(Number(input.pricePerCan) || 0));
  const computedRevenue = cans > 0 && pricePerCan > 0 ? Math.round(cans * pricePerCan) : 0;
  const totalRevenue = Math.max(1, Math.round(Number(input.totalRevenue) || computedRevenue));
  const wagePerCan = Math.max(0, Math.round(Number(input.wagePerCan) || 0));

  try {
    await updateDoc(doc(db, 'estates', estateId, 'harvests', harvestId), {
      date: sanitizeDate(input.date),
      blockName: clampStr(input.blockName || '', FIELD_LIMITS.blockNameMax),
      millName: clampStr(input.millName, FIELD_LIMITS.millNameMax) || 'Gudang Kopi Mitra',
      ticketNumber: clampStr(input.ticketNumber, FIELD_LIMITS.ticketNumberMax),
      coffeeType: input.coffeeType,
      canCount: cans,
      wagePerCan,
      grossWeightKg: 0,
      deductionKg: 0,
      netWeightKg: 0,
      pricePerKg: pricePerCan,
      totalRevenue,
      status: input.status === 'pending' ? 'pending' : 'verified',
      notes: clampStr(input.notes, FIELD_LIMITS.notesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteHarvest(estateId: string, harvestId: string): Promise<void> {
  const path = `estates/${estateId}/harvests/${harvestId}`;
  try {
    await deleteDoc(doc(db, 'estates', estateId, 'harvests', harvestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface ExpenseInput {
  date: string;
  category: ExpenseCategory;
  description: string;
  recipient: string;
  canCount: number;
  ratePerCan: number;
  amount: number;
  receiptRef: string;
  notes: string;
}

export async function createExpense(
  estateId: string,
  uid: string,
  input: ExpenseInput
): Promise<string> {
  const ref = doc(collection(db, 'estates', estateId, 'expenses'));
  const path = `estates/${estateId}/expenses/${ref.id}`;
  try {
    await setDoc(ref, {
      estateId,
      date: sanitizeDate(input.date),
      category: input.category,
      description: clampStr(input.description, FIELD_LIMITS.descriptionMax) || 'Pengeluaran Kebun Kopi',
      recipient: clampStr(input.recipient, FIELD_LIMITS.recipientMax),
      canCount: Math.max(0, Number(input.canCount) || 0),
      ratePerCan: Math.max(0, Math.round(Number(input.ratePerCan) || 0)),
      amount: Math.max(1, Math.round(Number(input.amount) || 1)),
      receiptRef: clampStr(input.receiptRef, FIELD_LIMITS.receiptRefMax),
      notes: clampStr(input.notes, FIELD_LIMITS.notesMax),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpense(
  estateId: string,
  expenseId: string,
  input: ExpenseInput
): Promise<void> {
  const path = `estates/${estateId}/expenses/${expenseId}`;
  try {
    await updateDoc(doc(db, 'estates', estateId, 'expenses', expenseId), {
      date: sanitizeDate(input.date),
      category: input.category,
      description: clampStr(input.description, FIELD_LIMITS.descriptionMax) || 'Pengeluaran Kebun Kopi',
      recipient: clampStr(input.recipient, FIELD_LIMITS.recipientMax),
      canCount: Math.max(0, Number(input.canCount) || 0),
      ratePerCan: Math.max(0, Math.round(Number(input.ratePerCan) || 0)),
      amount: Math.max(1, Math.round(Number(input.amount) || 1)),
      receiptRef: clampStr(input.receiptRef, FIELD_LIMITS.receiptRefMax),
      notes: clampStr(input.notes, FIELD_LIMITS.notesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpense(estateId: string, expenseId: string): Promise<void> {
  const path = `estates/${estateId}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'estates', estateId, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createShareholder(
  estateId: string,
  uid: string,
  currentShareholders: Shareholder[],
  input: {
    name: string;
    email: string;
    roleLabel: string;
    sharePercent: number;
    initialCapital: number;
    bankInfo: string;
    isActive: boolean;
  }
): Promise<string> {
  const ref = doc(collection(db, 'estates', estateId, 'shareholders'));
  const path = `estates/${estateId}/shareholders/${ref.id}`;
  const cleanEmail = clampStr(input.email.toLowerCase(), FIELD_LIMITS.emailMax);

  try {
    await setDoc(ref, {
      estateId,
      name: clampStr(input.name, FIELD_LIMITS.shareholderNameMax),
      email: cleanEmail,
      roleLabel: clampStr(input.roleLabel, FIELD_LIMITS.roleLabelMax),
      sharePercent: Math.max(0.01, Math.min(100, Number(input.sharePercent) || 1)),
      initialCapital: Math.max(0, Math.round(Number(input.initialCapital) || 0)),
      bankInfo: clampStr(input.bankInfo, FIELD_LIMITS.bankInfoMax),
      isActive: Boolean(input.isActive),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const nextEmails = [
      ...currentShareholders.map((s) => s.email),
      cleanEmail,
    ];
    await updateDoc(doc(db, 'estates', estateId), {
      memberEmails: normalizeEmailList(nextEmails),
      updatedAt: serverTimestamp(),
    });

    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateShareholder(
  estateId: string,
  shareholderId: string,
  currentShareholders: Shareholder[],
  input: {
    name: string;
    email: string;
    roleLabel: string;
    sharePercent: number;
    initialCapital: number;
    bankInfo: string;
    isActive: boolean;
  }
): Promise<void> {
  const path = `estates/${estateId}/shareholders/${shareholderId}`;
  const cleanEmail = clampStr(input.email.toLowerCase(), FIELD_LIMITS.emailMax);

  try {
    await updateDoc(doc(db, 'estates', estateId, 'shareholders', shareholderId), {
      name: clampStr(input.name, FIELD_LIMITS.shareholderNameMax),
      email: cleanEmail,
      roleLabel: clampStr(input.roleLabel, FIELD_LIMITS.roleLabelMax),
      sharePercent: Math.max(0.01, Math.min(100, Number(input.sharePercent) || 1)),
      initialCapital: Math.max(0, Math.round(Number(input.initialCapital) || 0)),
      bankInfo: clampStr(input.bankInfo, FIELD_LIMITS.bankInfoMax),
      isActive: Boolean(input.isActive),
      updatedAt: serverTimestamp(),
    });

    const nextEmails = currentShareholders.map((s) =>
      s.id === shareholderId ? cleanEmail : s.email
    );
    await updateDoc(doc(db, 'estates', estateId), {
      memberEmails: normalizeEmailList(nextEmails),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteShareholder(
  estateId: string,
  shareholderId: string,
  currentShareholders: Shareholder[]
): Promise<void> {
  const path = `estates/${estateId}/shareholders/${shareholderId}`;
  try {
    await deleteDoc(doc(db, 'estates', estateId, 'shareholders', shareholderId));
    const nextEmails = currentShareholders
      .filter((s) => s.id !== shareholderId)
      .map((s) => s.email);
    await updateDoc(doc(db, 'estates', estateId), {
      memberEmails: normalizeEmailList(nextEmails),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createDistributionBatch(
  estateId: string,
  uid: string,
  input: {
    periodLabel: string;
    startDate: string;
    endDate: string;
    totalHarvestKg: number;
    totalRevenue: number;
    totalExpenses: number;
    netProfit: number;
    notes: string;
    shareholders: Shareholder[];
  }
): Promise<string> {
  const distRef = doc(collection(db, 'estates', estateId, 'distributions'));
  const path = `estates/${estateId}/distributions/${distRef.id}`;
  const activeShareholders = input.shareholders.filter((s) => s.isActive);
  const distributable = Math.max(0, Math.round(input.netProfit));

  const batch = writeBatch(db);
  batch.set(distRef, {
    estateId,
    periodLabel: clampStr(input.periodLabel, FIELD_LIMITS.periodLabelMax),
    startDate: sanitizeDate(input.startDate),
    endDate: sanitizeDate(input.endDate),
    totalHarvestKg: Math.max(0, Math.round(input.totalHarvestKg)),
    totalRevenue: Math.max(0, Math.round(input.totalRevenue)),
    totalExpenses: Math.max(0, Math.round(input.totalExpenses)),
    netProfit: Math.round(input.netProfit),
    distributedAmount: distributable,
    status: 'open',
    notes: clampStr(input.notes, FIELD_LIMITS.notesMax),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const sh of activeShareholders) {
    const payoutRef = doc(collection(db, 'estates', estateId, 'distributions', distRef.id, 'payouts'));
    const amount = Math.round((distributable * sh.sharePercent) / 100);
    batch.set(payoutRef, {
      estateId,
      distributionId: distRef.id,
      shareholderId: sh.id,
      shareholderName: clampStr(sh.name, FIELD_LIMITS.shareholderNameMax),
      shareholderEmail: clampStr(sh.email.toLowerCase(), FIELD_LIMITS.emailMax),
      sharePercent: sh.sharePercent,
      amount,
      status: 'pending',
      paidDate: '',
      transferRef: '',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return distRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchDistributionPayouts(
  estateId: string,
  distributionId: string
): Promise<ShareholderPayout[]> {
  const path = `estates/${estateId}/distributions/${distributionId}/payouts`;
  try {
    const q = query(
      collection(db, 'estates', estateId, 'distributions', distributionId, 'payouts'),
      orderBy('sharePercent', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ShareholderPayout, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markPayoutPaid(
  estateId: string,
  distributionId: string,
  payoutId: string,
  paidDate: string,
  transferRef: string
): Promise<void> {
  const path = `estates/${estateId}/distributions/${distributionId}/payouts/${payoutId}`;
  try {
    await updateDoc(
      doc(db, 'estates', estateId, 'distributions', distributionId, 'payouts', payoutId),
      {
        status: 'paid',
        paidDate: sanitizeDate(paidDate),
        transferRef: clampStr(transferRef, FIELD_LIMITS.transferRefMax) || 'TRF-TERVERIFIKASI',
        updatedAt: serverTimestamp(),
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function settleDistributionBatch(
  estateId: string,
  distributionId: string
): Promise<void> {
  const path = `estates/${estateId}/distributions/${distributionId}`;
  try {
    await updateDoc(doc(db, 'estates', estateId, 'distributions', distributionId), {
      status: 'settled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDistributionBatch(
  estateId: string,
  distributionId: string
): Promise<void> {
  const path = `estates/${estateId}/distributions/${distributionId}`;
  try {
    const payouts = await fetchDistributionPayouts(estateId, distributionId);
    const batch = writeBatch(db);
    for (const p of payouts) {
      if (p.status !== 'paid') {
        batch.delete(
          doc(db, 'estates', estateId, 'distributions', distributionId, 'payouts', p.id)
        );
      }
    }
    batch.delete(doc(db, 'estates', estateId, 'distributions', distributionId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicit user-triggered sample coffee estate generator (<= 10 total docs).
 * Never invoked automatically on mount.
 */
export async function createSampleEstate(user: User): Promise<string> {
  const ownerEmail = (user.email || '').toLowerCase();
  const estateId = await createEstate(user, {
    name: 'Kebunku',
    location: 'Takengon, Aceh Tengah',
    areaHa: 14.5,
    memberEmails: ownerEmail ? [ownerEmail] : [],
  });

  const batch = writeBatch(db);
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');

  const sampleHarvests = [
    {
      date: `${y}-${m}-04`,
      blockName: '',
      millName: 'Koperasi Kopi Gayo Mandiri',
      ticketNumber: 'KP-2026-041',
      coffeeType: 'kopi_merah' as CoffeeType,
      canCount: 85,
      wagePerCan: 18000,
      pricePerCan: 205000,
      status: 'verified',
      notes: 'Petik merah selektif putaran pertama, 85 kaleng ceri.',
    },
    {
      date: `${y}-${m}-10`,
      blockName: '',
      millName: 'UD Pengepul Kopi Jaya',
      ticketNumber: 'KP-2026-058',
      coffeeType: 'kopi_merah' as CoffeeType,
      canCount: 64,
      wagePerCan: 16000,
      pricePerCan: 195000,
      status: 'verified',
      notes: 'Panen putaran kedua, 64 kaleng buah merah merata.',
    },
    {
      date: `${y}-${m}-16`,
      blockName: '',
      millName: 'CV Eksportir Kopi Nusantara',
      ticketNumber: 'KP-2026-073',
      coffeeType: 'gabah' as CoffeeType,
      canCount: 72,
      wagePerCan: 18000,
      pricePerCan: 315000,
      status: 'verified',
      notes: 'Penjualan gabah kering hasil panen 72 kaleng.',
    },
  ] as const;

  for (const h of sampleHarvests) {
    const ref = doc(collection(db, 'estates', estateId, 'harvests'));
    batch.set(ref, {
      estateId,
      date: h.date,
      blockName: h.blockName,
      millName: h.millName,
      ticketNumber: h.ticketNumber,
      coffeeType: h.coffeeType,
      canCount: h.canCount,
      wagePerCan: h.wagePerCan,
      grossWeightKg: 0,
      deductionKg: 0,
      netWeightKg: 0,
      pricePerKg: h.pricePerCan,
      totalRevenue: Math.round(h.canCount * h.pricePerCan),
      status: h.status,
      notes: h.notes,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sampleExpenses = [
    {
      date: `${y}-${m}-04`,
      category: 'upah_petik' as ExpenseCategory,
      description: 'Upah petik kopi 85 kaleng (Blok A1)',
      recipient: 'Regu Pemetik Ibu Aminah (6 orang)',
      canCount: 85,
      ratePerCan: 18000,
      amount: 1530000,
      receiptRef: 'KW-PTK-041',
      notes: 'Metode hitung kaleng: 85 kaleng × Rp 18.000/kaleng.',
    },
    {
      date: `${y}-${m}-10`,
      category: 'upah_petik' as ExpenseCategory,
      description: 'Upah petik kopi 64 kaleng (Blok B2)',
      recipient: 'Regu Pemetik Pak Hendra',
      canCount: 64,
      ratePerCan: 16000,
      amount: 1024000,
      receiptRef: 'KW-PTK-058',
      notes: 'Metode hitung kaleng: 64 kaleng × Rp 16.000/kaleng.',
    },
    {
      date: `${y}-${m}-15`,
      category: 'upah_jaga_kebun' as ExpenseCategory,
      description: 'Upah jaga kebun bagi 2 (50% hasil panen bersih)',
      recipient: 'Pak Darmawan (Penjaga Kebun)',
      canCount: 0,
      ratePerCan: 0,
      amount: 25015500,
      receiptRef: 'KW-JAGA-012',
      notes: 'Bagi 2 dari hasil panen bersih (Rp 52.585.000 - Rp 2.554.000) ÷ 2.',
    },
  ];

  for (const e of sampleExpenses) {
    const ref = doc(collection(db, 'estates', estateId, 'expenses'));
    batch.set(ref, {
      estateId,
      date: e.date,
      category: e.category,
      description: e.description,
      recipient: e.recipient,
      canCount: e.canCount,
      ratePerCan: e.ratePerCan,
      amount: e.amount,
      receiptRef: e.receiptRef,
      notes: e.notes,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const sampleShareholders = [
    {
      name: user.displayName || 'Bendahara & Pemilik Utama',
      email: ownerEmail,
      roleLabel: 'Bendahara & Pemodal Utama',
      sharePercent: 50,
      initialCapital: 450000000,
      bankInfo: 'BCA · 8012-4491-22',
    },
    {
      name: 'H. Rahmat Hidayat',
      email: 'rahmat.investor@contoh.id',
      roleLabel: 'Pemegang Saham Mitra',
      sharePercent: 30,
      initialCapital: 270000000,
      bankInfo: 'Mandiri · 108-0019283-4',
    },
    {
      name: 'Siti Aminah Nasution',
      email: 'siti.mitra@contoh.id',
      roleLabel: 'Pemegang Saham Pengelola',
      sharePercent: 20,
      initialCapital: 180000000,
      bankInfo: 'BRI · 0334-01-009281',
    },
  ];

  for (const s of sampleShareholders) {
    const ref = doc(collection(db, 'estates', estateId, 'shareholders'));
    batch.set(ref, {
      estateId,
      name: s.name,
      email: s.email,
      roleLabel: s.roleLabel,
      sharePercent: s.sharePercent,
      initialCapital: s.initialCapital,
      bankInfo: s.bankInfo,
      isActive: true,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return estateId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `estates/${estateId}`);
  }
}

export type { DistributionBatch };
