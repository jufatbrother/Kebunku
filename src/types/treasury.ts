import type { Timestamp } from 'firebase/firestore';

export type CoffeeType = 'kopi_merah' | 'gabah' | 'ose';

export const COFFEE_TYPE_LABELS: Record<CoffeeType, string> = {
  kopi_merah: 'Kopi Merah (Ceri)',
  gabah: 'Kopi Gabah',
  ose: 'Biji Ose (Green Bean)',
};

export type ExpenseCategory =
  | 'upah_petik'
  | 'upah_jaga_kebun'
  | 'transportasi'
  | 'pupuk_perawatan'
  | 'operasional_kebun'
  | 'administrasi'
  | 'lainnya'
  | 'upah_panen';

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  upah_petik: 'Upah Petik Kopi (Kaleng)',
  upah_jaga_kebun: 'Upah Jaga Kebun (Bagi 2)',
  transportasi: 'Transportasi & Angkutan',
  pupuk_perawatan: 'Pupuk, Pangkas & Perawatan',
  operasional_kebun: 'Operasional & Jemur/Giling',
  administrasi: 'Administrasi & Pajak',
  lainnya: 'Biaya Lainnya',
  upah_panen: 'Upah Panen (Umum)',
};

export const ACTIVE_EXPENSE_CATEGORIES: Exclude<ExpenseCategory, 'upah_panen'>[] = [
  'upah_petik',
  'upah_jaga_kebun',
  'transportasi',
  'pupuk_perawatan',
  'operasional_kebun',
  'administrasi',
  'lainnya',
];

export const FIELD_LIMITS = {
  estateNameMax: 120,
  locationMax: 140,
  blockNameMax: 80,
  millNameMax: 100,
  ticketNumberMax: 60,
  notesMax: 300,
  descriptionMax: 200,
  recipientMax: 100,
  receiptRefMax: 60,
  shareholderNameMax: 100,
  emailMax: 160,
  roleLabelMax: 60,
  bankInfoMax: 120,
  periodLabelMax: 80,
  transferRefMax: 80,
  memberEmailsMax: 20,
} as const;

export const DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  activeEstateId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Estate {
  id: string;
  name: string;
  location: string;
  areaHa: number;
  ownerId: string;
  ownerEmail: string;
  memberEmails: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface HarvestRecord {
  id: string;
  estateId: string;
  date: string;
  blockName: string;
  millName: string;
  ticketNumber: string;
  coffeeType?: CoffeeType;
  canCount?: number;
  wagePerCan?: number;
  grossWeightKg: number;
  deductionKg: number;
  netWeightKg: number;
  pricePerKg: number;
  totalRevenue: number;
  status: 'verified' | 'pending';
  notes: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExpenseRecord {
  id: string;
  estateId: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  recipient: string;
  canCount?: number;
  ratePerCan?: number;
  amount: number;
  receiptRef: string;
  notes: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Shareholder {
  id: string;
  estateId: string;
  name: string;
  email: string;
  roleLabel: string;
  sharePercent: number;
  initialCapital: number;
  bankInfo: string;
  isActive: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface DistributionBatch {
  id: string;
  estateId: string;
  periodLabel: string;
  startDate: string;
  endDate: string;
  totalHarvestKg: number;
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  distributedAmount: number;
  status: 'open' | 'settled';
  notes: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ShareholderPayout {
  id: string;
  estateId: string;
  distributionId: string;
  shareholderId: string;
  shareholderName: string;
  shareholderEmail: string;
  sharePercent: number;
  amount: number;
  status: 'pending' | 'paid';
  paidDate: string;
  transferRef: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type ActiveTab =
  | 'overview'
  | 'harvests'
  | 'expenses'
  | 'shareholders'
  | 'reports';
