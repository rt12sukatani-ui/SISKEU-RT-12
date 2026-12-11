import type {
  ActivityRecord,
  CoordinatorAccountId,
  CustomTariffRule,
  FamilyStatus,
  FinancialAccountId,
  FinancialAccountKind,
  FinancialAccountRecord,
  KasTransaction,
  ResidentPublic,
  TransactionCategory,
  TransactionCategoryRecord,
  TransferAccountId,
} from '../types';

export const TARIFF_BY_FAMILY_STATUS: Record<FamilyStatus, number> = {
  umum: 120000,
  khusus: 60000,
  non_partisipan: 0,
};

export const FAMILY_STATUS_LABELS: Record<FamilyStatus, string> = {
  umum: 'Umum (Suami Istri)',
  khusus: 'Khusus (Ortu Tunggal)',
  non_partisipan: 'Non-Partisipan (Bebas Iuran)',
};

export function getRequiredTariff(familyStatus?: FamilyStatus): number {
  if (familyStatus === 'non_partisipan') return 0;
  return familyStatus === 'khusus' ? 60000 : 120000;
}

export function normalizeCustomTariffRule(
  rule?: CustomTariffRule | null
): CustomTariffRule | undefined {
  if (!rule || typeof rule !== 'object') return undefined;
  const rawAmt = Number(rule.amount);
  if (!Number.isFinite(rawAmt) || rawAmt < 0) return undefined;
  const amount = Math.round(rawAmt);
  const effectiveFrom = typeof rule.effectiveFrom === 'string' ? rule.effectiveFrom.trim() : '';
  if (!/^\d{4}-\d{2}$/.test(effectiveFrom)) return undefined;
  const rawTo = typeof rule.effectiveTo === 'string' ? rule.effectiveTo.trim() : '';
  const effectiveTo = /^\d{4}-\d{2}$/.test(rawTo) && rawTo >= effectiveFrom ? rawTo : undefined;
  const reason = typeof rule.reason === 'string' ? rule.reason.trim().slice(0, 120) : '';
  return {
    amount,
    effectiveFrom,
    ...(effectiveTo ? { effectiveTo } : {}),
    ...(reason ? { reason } : {}),
  };
}

export function isCustomTariffActiveForMonth(
  rule: CustomTariffRule | null | undefined,
  yearMonth: string
): boolean {
  const normalized = normalizeCustomTariffRule(rule);
  if (!normalized) return false;
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return false;
  if (yearMonth < normalized.effectiveFrom) return false;
  if (normalized.effectiveTo && yearMonth > normalized.effectiveTo) return false;
  return true;
}

export function getResidentEffectiveTariffForMonth(
  resident: Pick<
    ResidentPublic,
    'uid' | 'registryId' | 'familyStatus' | 'familyStatusLog' | 'customTariff'
  >,
  yearMonth: string,
  residentTransactions?: KasTransaction[]
): {
  familyStatus: FamilyStatus;
  tariff: number;
  isCustomTariff: boolean;
  customTariff?: CustomTariffRule;
} {
  const familyStatus = getResidentFamilyStatusForMonth(
    resident as ResidentPublic,
    yearMonth,
    residentTransactions
  );
  const normalizedCustom = normalizeCustomTariffRule(resident.customTariff);
  if (normalizedCustom && isCustomTariffActiveForMonth(normalizedCustom, yearMonth)) {
    return {
      familyStatus,
      tariff: normalizedCustom.amount,
      isCustomTariff: true,
      customTariff: normalizedCustom,
    };
  }
  return {
    familyStatus,
    tariff: getRequiredTariff(familyStatus),
    isCustomTariff: false,
  };
}

export function isResidentDuesCategory(category: string): boolean {
  return category === 'iuran_bulanan' || category === 'iuran_rt';
}

export function isTransactionForResident(
  tx: Pick<KasTransaction, 'residentUid'>,
  resident: Pick<ResidentPublic, 'uid' | 'registryId'>
): boolean {
  if (!tx.residentUid) return false;
  if (tx.residentUid === resident.uid) return true;
  if (resident.registryId && tx.residentUid === resident.registryId) return true;
  return false;
}

export function isTransactionCancelledOrRejected(tx: Pick<KasTransaction, 'status'>): boolean {
  return tx.status === 'rejected' || tx.status === 'cancelled';
}

export function isTransactionResubmitted(
  tx: Pick<KasTransaction, 'revisionTag' | 'resubmittedFromId'>
): boolean {
  return tx.revisionTag === 'resubmitted' || Boolean(tx.resubmittedFromId);
}

export function isTransactionUpdated(
  tx: Pick<KasTransaction, 'revisionTag' | 'resubmittedFromId' | 'status'>
): boolean {
  return Boolean(tx.revisionTag) || Boolean(tx.resubmittedFromId) || tx.status === 'cancelled';
}

export function isTransactionOwnedByUser(
  tx: KasTransaction,
  user: Pick<ResidentPublic, 'uid' | 'registryId'> | null | undefined
): boolean {
  if (!user || tx.isOfflinePending) return false;
  if (tx.category === 'saldo_awal') return false;
  const userKeys = new Set<string>();
  if (user.uid) userKeys.add(user.uid);
  if (user.registryId) userKeys.add(user.registryId);
  if (userKeys.size === 0) return false;

  if (tx.createdByUid) {
    return userKeys.has(tx.createdByUid);
  }
  // Legacy fallback for historical rows created before createdByUid tracking:
  // If recorded directly by Bendahara/Admin on behalf of a resident (verifiedBy !== residentUid and no resident proof),
  // treat verifiedBy as the creator; otherwise treat residentUid as the creator.
  if (
    tx.verifiedBy &&
    tx.verifiedBy !== tx.residentUid &&
    !tx.proofImageData &&
    isResidentDuesCategory(tx.category)
  ) {
    return userKeys.has(tx.verifiedBy);
  }
  return Boolean(tx.residentUid) && userKeys.has(tx.residentUid);
}

export function isTransactionUnderpaid(
  tx: KasTransaction,
  residentFamilyStatus?: FamilyStatus
): boolean {
  if (tx.status === 'kurang_bayar') return true;
  if (
    tx.type !== 'income' ||
    !isResidentDuesCategory(tx.category) ||
    isTransactionCancelledOrRejected(tx)
  ) {
    return false;
  }
  const effectiveStatus = tx.familyStatus || residentFamilyStatus || 'umum';
  return Number(tx.amount || 0) < getRequiredTariff(effectiveStatus);
}

export function getResidentMonthDuesSummary(
  resident: ResidentPublic,
  transactions: KasTransaction[],
  yearMonth: string
): {
  familyStatus: FamilyStatus;
  tariff: number;
  isCustomTariff: boolean;
  customTariffReason?: string;
  verifiedPaid: number;
  paidThisMonth: number;
  carryOverFromPrev: number;
  pendingPaid: number;
  shortfall: number;
  surplus: number;
  status: 'lunas' | 'kurang_bayar' | 'menunggu' | 'belum_bayar';
} {
  const ledger = calculateResidentLedger(resident, transactions, yearMonth);
  return {
    familyStatus: ledger.familyStatus,
    tariff: ledger.requiredTariff,
    isCustomTariff: Boolean(ledger.isCustomTariff),
    ...(ledger.customTariffReason ? { customTariffReason: ledger.customTariffReason } : {}),
    verifiedPaid: ledger.totalEffective,
    paidThisMonth: ledger.paidThisMonth,
    carryOverFromPrev: ledger.carryOverFromPrev,
    pendingPaid: ledger.pendingPaid,
    shortfall: ledger.shortfall,
    surplus: ledger.surplus,
    status: ledger.status,
  };
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatNominalInput(value: string | number): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function parseNominalInput(value: string | number): number {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) return 0;
  return Number(digits) || 0;
}

export function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthLabel(yearMonth: string): string {
  if (!yearMonth || !/^\d{4}-\d{2}$/.test(yearMonth)) return yearMonth;
  const [y, m] = yearMonth.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(date);
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return 'Baru saja';
  let date: Date;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'string' || typeof ts === 'number') {
    date = new Date(ts);
  } else if (ts instanceof Date) {
    date = ts;
  } else {
    return 'Baru saja';
  }
  if (Number.isNaN(date.getTime())) return 'Baru saja';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export interface TransactionCategoryOption {
  id: TransactionCategory;
  label: string;
  description?: string;
}

export interface TransactionCategoryGroup {
  groupLabel: string;
  items: TransactionCategoryOption[];
}

export const TRANSACTION_CATEGORY_GROUPS: Record<'income' | 'expense', TransactionCategoryGroup[]> = {
  income: [
    {
      groupLabel: 'Penerimaan',
      items: [
        { id: 'iuran_rt', label: 'Iuran RT' },
        { id: 'bunga_bank_terima', label: 'Bunga Bank, Terima' },
        { id: 'pinjaman_ke_pihak_lain', label: 'Pinjaman ke Pihak Lain' },
        { id: 'pengembalian_pinjaman_terima', label: 'Pengembalian Pinjaman, Terima' },
        {
          id: 'pendapatan_lainnya',
          label: 'Pendapatan Lainnya',
          description: 'Bantuan pemerintah, sumbangan, urunan, dll.',
        },
      ],
    },
  ],
  expense: [
    {
      groupLabel: 'Rutin',
      items: [
        {
          id: 'biaya_operasional',
          label: 'Biaya Operasional',
          description: 'Transport, ekspedisi, perbaikan, konsumsi, dll.',
        },
        {
          id: 'biaya_bank_pajak_denda',
          label: 'Biaya Bank & Pajak',
          description: 'Biaya administrasi bank, pajak, bunga bank, denda',
        },
        { id: 'gaji_thr', label: 'Gaji / THR' },
        { id: 'sampah', label: 'Sampah' },
        {
          id: 'konsumsi',
          label: 'Konsumsi',
          description: 'Air minum, gula, kopi, dll.',
        },
        { id: 'listrik_pdam_internet', label: 'Listrik / PDAM / Internet' },
        { id: 'alat_tulis_fotocopy', label: 'Alat Tulis / Fotokopi' },
        { id: 'iuran_rw', label: 'Iuran RW 20' },
        { id: 'fogging', label: 'Fogging' },
        { id: 'inventaris', label: 'Inventaris' },
        { id: 'pengeluaran_hutang', label: 'Hutang' },
        { id: 'bayar_hutang', label: 'Bayar Hutang' },
      ],
    },
    {
      groupLabel: 'Kegiatan / Insidentil',
      items: [
        { id: 'kegiatan_biaya_pelaksanaan', label: 'Biaya Pelaksanaan' },
        { id: 'kegiatan_biaya_bahan', label: 'Biaya Bahan' },
        { id: 'kegiatan_biaya_alat', label: 'Biaya Alat' },
        { id: 'kegiatan_transport', label: 'Transport Kegiatan' },
        { id: 'kegiatan_upah_honor', label: 'Upah / Honor' },
        { id: 'kegiatan_administrasi', label: 'Administrasi' },
        { id: 'kegiatan_atk_laporan', label: 'ATK / Laporan' },
      ],
    },
  ],
};

export const CATEGORY_LABELS: Record<string, string> = {
  // Penerimaan
  iuran_rt: 'Iuran RT',
  bunga_bank_terima: 'Bunga Bank, Terima',
  pinjaman_ke_pihak_lain: 'Pinjaman ke Pihak Lain',
  pengembalian_pinjaman_terima: 'Pengembalian Pinjaman, Terima',
  pendapatan_lainnya: 'Pendapatan Lainnya',
  // Pengeluaran Rutin
  biaya_operasional: 'Biaya Operasional',
  biaya_bank_pajak_denda: 'Biaya Bank & Pajak',
  gaji_thr: 'Gaji / THR',
  sampah: 'Sampah',
  konsumsi: 'Konsumsi',
  listrik_pdam_internet: 'Listrik / PDAM / Internet',
  alat_tulis_fotocopy: 'Alat Tulis / Fotokopi',
  iuran_rw: 'Iuran RW 20',
  fogging: 'Fogging',
  inventaris: 'Inventaris',
  pengeluaran_hutang: 'Hutang',
  bayar_hutang: 'Bayar Hutang',
  // Pengeluaran Kegiatan / Insidentil
  kegiatan_biaya_pelaksanaan: 'Biaya Pelaksanaan',
  kegiatan_biaya_bahan: 'Biaya Bahan',
  kegiatan_biaya_alat: 'Biaya Alat',
  kegiatan_transport: 'Transport Kegiatan',
  kegiatan_upah_honor: 'Upah / Honor',
  kegiatan_administrasi: 'Administrasi',
  kegiatan_atk_laporan: 'ATK / Laporan',
  // Internal / Akun Keuangan
  pindah_buku: 'Pindah Buku',
  pindah_buku_masuk: 'Penerimaan Pindah Buku',
  pindah_buku_keluar: 'Pindah Buku (Keluar)',
  saldo_awal: 'Saldo Awal',
  // Legacy / riwayat transaksi lama
  iuran_17an_rt: 'Iuran 17an RT',
  iuran_17an_rw: 'Iuran 17an RW',
  iuran_pkk: 'Iuran PKK',
  arisan: 'Arisan',
  lain_lain: 'Lain-lain',
  bantuan_pemerintah: 'Bantuan Pemerintah',
  sumbangan_donasi: 'Sumbangan/Donasi',
  hasil_usaha_kemitraan: 'Hasil Usaha/Kemitraan',
  pdl_bunga_bank: 'Penerimaan Lainnya (Pdl): Bunga Bank',
  kebersihan_lingkungan: 'Kebersihan dan Lingkungan',
  keamanan_ketertiban: 'Keamanan dan Ketertiban',
  pdam: 'PDAM',
  listrik: 'Listrik',
  internet: 'Internet',
  pengeluaran_iuran_17an_rw: 'Iuran 17an RW',
  perbaikan_joglo: 'Perbaikan Joglo',
  pemeliharaan_taman: 'Pemeliharaan Taman',
  pemeliharaan_taman_toga: 'Pemeliharaan Taman Toga',
  perbaikan_balai_rt: 'Perbaikan Balai RT',
  panitia_dasolin: 'Dasolin',
  panitia_17an_rt: '17an RT',
  panitia_17an_rw: '17an RW',
  panitia_pkk: 'PKK',
  panitia_arisan: 'Arisan',
  pelunasan_piutang: 'Pelunasan / Cicilan Piutang',
  penerimaan_hutang: 'Penerimaan Pinjaman / Hutang',
  pembayaran_kartu_kredit: 'Pembayaran / Refund Kartu Kredit',
  setoran_kas_akun: 'Setoran / Penyesuaian Saldo Akun',
  pemberian_pinjaman: 'Pemberian Pinjaman / Piutang',
  pembayaran_hutang: 'Cicilan / Pelunasan Hutang',
  belanja_kartu_kredit: 'Pemakaian / Belanja Kartu Kredit',
  tarik_transfer_akun: 'Penarikan / Penyesuaian Saldo Akun',
  iuran_bulanan: 'Iuran Bulanan',
  donasi: 'Donasi Warga',
  kebersihan: 'Kebersihan & Sampah',
  keamanan: 'Keamanan & Ronda',
  sosial: 'Dana Sosial',
  perbaikan: 'Perbaikan Fasilitas',
  lainnya: 'Lain-lain',
};

export const RESIDENT_DEFAULT_CATEGORY_IDS = new Set<string>([
  'iuran_rt',
  'pengembalian_pinjaman_terima',
  'pendapatan_lainnya',
]);

export const CORE_LOCKED_CATEGORY_IDS = new Set<string>(['iuran_rt']);

export const LEGACY_DROPDOWN_EXCLUDED_CATEGORY_IDS = new Set<string>([
  // Kategori lama yang sudah digantikan struktur baru
  'iuran_17an_rt',
  'iuran_17an_rw',
  'iuran_pkk',
  'arisan',
  'lain_lain',
  'bantuan_pemerintah',
  'sumbangan_donasi',
  'hasil_usaha_kemitraan',
  'pdl_bunga_bank',
  'kebersihan_lingkungan',
  'keamanan_ketertiban',
  'pdam',
  'listrik',
  'internet',
  'pengeluaran_iuran_17an_rw',
  'perbaikan_joglo',
  'pemeliharaan_taman',
  'pemeliharaan_taman_toga',
  'perbaikan_balai_rt',
  'panitia_dasolin',
  'panitia_17an_rt',
  'panitia_17an_rw',
  'panitia_pkk',
  'panitia_arisan',
  // Internal & legacy lama
  'pelunasan_piutang',
  'penerimaan_hutang',
  'pembayaran_kartu_kredit',
  'setoran_kas_akun',
  'pemberian_pinjaman',
  'pembayaran_hutang',
  'belanja_kartu_kredit',
  'tarik_transfer_akun',
  'pindah_buku',
  'pindah_buku_masuk',
  'pindah_buku_keluar',
  'saldo_awal',
  'iuran_bulanan',
  'donasi',
  'kebersihan',
  'keamanan',
  'sosial',
  'perbaikan',
  'lainnya',
]);

export const CANONICAL_CATEGORY_IDS = new Set<string>(
  [...TRANSACTION_CATEGORY_GROUPS.income, ...TRANSACTION_CATEGORY_GROUPS.expense].flatMap((g) =>
    g.items.map((item) => String(item.id))
  )
);

const DEFAULT_CATEGORY_META_BY_ID = new Map<
  string,
  { type: 'income' | 'expense'; groupLabel: string; label: string; description?: string; sortOrder: number }
>();

(() => {
  let order = 1;
  for (const type of ['income', 'expense'] as const) {
    for (const grp of TRANSACTION_CATEGORY_GROUPS[type]) {
      for (const item of grp.items) {
        DEFAULT_CATEGORY_META_BY_ID.set(String(item.id), {
          type,
          groupLabel: grp.groupLabel,
          label: item.label,
          description: item.description,
          sortOrder: order++,
        });
      }
    }
  }
})();

// Peta label bawaan versi lama (ALL CAPS / lowercase / deskripsi menyatu di label) untuk upgrade otomatis ke Title Case + description terpisah
const LEGACY_CANONICAL_EXACT_LABELS: Record<string, string> = {
  iuran_rt: 'IURAN RT',
  bunga_bank_terima: 'BUNGA BANK, TERIMA',
  pinjaman_ke_pihak_lain: 'PINJAMAN KE PIHAK LAIN',
  pengembalian_pinjaman_terima: 'PENGEMBALIAN PINJAMAN, TERIMA',
  pendapatan_lainnya: 'PENDAPATAN LAINNYA (bantuan pemerintah, sumbangan, urunan, dll)',
  biaya_operasional: 'B. OPERASIONAL (transport, expedisi, perbaikan, konsumsi dll)',
  biaya_bank_pajak_denda: 'BIAYA BANK/PAJAK/BUNGA BANK/DENDA, BAYAR',
  gaji_thr: 'GAJI/THR',
  sampah: 'SAMPAH',
  konsumsi: 'KONSUMSI (air minum, gula, kopi)',
  listrik_pdam_internet: 'LISTRIK/PDAM/INTERNET',
  alat_tulis_fotocopy: 'ALAT TULIS/FOTO COPY',
  iuran_rw: 'IURAN RW 20',
  fogging: 'FOGGING',
  inventaris: 'INVENTARIS',
  pengeluaran_hutang: 'HUTANG',
  bayar_hutang: 'BAYAR HUTANG',
  kegiatan_biaya_pelaksanaan: 'biaya pelaksanaan',
  kegiatan_biaya_bahan: 'biaya bahan',
  kegiatan_biaya_alat: 'biaya alat',
  kegiatan_transport: 'transport',
  kegiatan_upah_honor: 'upah/honor',
  kegiatan_administrasi: 'administrasi',
  kegiatan_atk_laporan: 'atk/laporan',
};

const LEGACY_GROUP_LABEL_UPGRADE: Record<string, string> = {
  PENERIMAAN: 'Penerimaan',
  RUTIN: 'Rutin',
  'KEGIATAN/INSIDENTIL': 'Kegiatan / Insidentil',
  LAINNYA: 'Lainnya',
};

export function normalizeCategoryGroupLabel(groupLabel: string): string {
  const trimmed = (groupLabel || '').trim();
  if (!trimmed) return 'Lainnya';
  return LEGACY_GROUP_LABEL_UPGRADE[trimmed] || trimmed;
}

export function normalizeTransactionCategoryRecord(
  rec: TransactionCategoryRecord
): TransactionCategoryRecord {
  const id = (rec.id || '').trim();
  const def = DEFAULT_CATEGORY_META_BY_ID.get(id);
  const rawLabel = (rec.label || '').trim();
  const legacyExact = LEGACY_CANONICAL_EXACT_LABELS[id];
  const isUntouchedLegacyLabel = Boolean(def && (!rawLabel || rawLabel === legacyExact));
  const nextLabel = isUntouchedLegacyLabel && def ? def.label : rawLabel || def?.label || id;
  const rawDesc = (rec.description || '').trim();
  const shouldBackfillDesc =
    !rawDesc && Boolean(def?.description) && (isUntouchedLegacyLabel || nextLabel === def?.label);
  const nextDesc = rawDesc || (shouldBackfillDesc ? def?.description : undefined);
  const nextGroupLabel = normalizeCategoryGroupLabel(rec.groupLabel || def?.groupLabel || 'Lainnya');

  return {
    ...rec,
    id,
    groupLabel: nextGroupLabel,
    label: nextLabel,
    description: nextDesc || undefined,
  };
}

const syncedCategoryLabelMap = new Map<string, string>();
const syncedCategoryDescriptionMap = new Map<string, string>();

export function syncCategoryLabelRegistry(records: TransactionCategoryRecord[]): void {
  syncedCategoryLabelMap.clear();
  syncedCategoryDescriptionMap.clear();
  for (const rawRec of records) {
    const rec = normalizeTransactionCategoryRecord(rawRec);
    const id = rec.id;
    const label = (rec.label || '').trim();
    if (id && label) {
      syncedCategoryLabelMap.set(id, label);
    }
    if (id && rec.description) {
      syncedCategoryDescriptionMap.set(id, rec.description);
    }
  }
}

export function getDefaultTransactionCategoryRecords(
  updatedAtIso = new Date().toISOString()
): TransactionCategoryRecord[] {
  const out: TransactionCategoryRecord[] = [];
  let sortOrder = 1;

  for (const type of ['income', 'expense'] as const) {
    for (const group of TRANSACTION_CATEGORY_GROUPS[type]) {
      for (const item of group.items) {
        out.push({
          id: String(item.id),
          type,
          groupLabel: group.groupLabel,
          label: item.label,
          description: item.description,
          showInResidentForm: type === 'income' && RESIDENT_DEFAULT_CATEGORY_IDS.has(String(item.id)),
          active: true,
          sortOrder: sortOrder++,
          updatedAt: updatedAtIso,
        });
      }
    }
  }

  return out;
}

export function buildCategoryGroupsFromRecords(
  records: TransactionCategoryRecord[],
  type: 'income' | 'expense',
  options?: { residentOnly?: boolean }
): TransactionCategoryGroup[] {
  const residentOnly = Boolean(options?.residentOnly);

  if (!records || records.length === 0) {
    return TRANSACTION_CATEGORY_GROUPS[type]
      .map((grp) => ({
        groupLabel: grp.groupLabel,
        items: grp.items.filter(
          (item) => !residentOnly || RESIDENT_DEFAULT_CATEGORY_IDS.has(String(item.id))
        ),
      }))
      .filter((grp) => grp.items.length > 0);
  }

  const normalizedById = new Map<string, TransactionCategoryRecord>();
  for (const rawRec of records) {
    const norm = normalizeTransactionCategoryRecord(rawRec);
    if (norm.id) {
      normalizedById.set(norm.id, norm);
    }
  }

  // Pastikan kategori kanonik yang belum tercatat tetap tersedia sebagai fallback
  let maxOrder = records.reduce((max, r) => Math.max(max, Number(r.sortOrder) || 0), 0);
  for (const [defId, defMeta] of DEFAULT_CATEGORY_META_BY_ID.entries()) {
    if (defMeta.type === type && !normalizedById.has(defId)) {
      normalizedById.set(defId, {
        id: defId,
        type,
        groupLabel: defMeta.groupLabel,
        label: defMeta.label,
        description: defMeta.description,
        showInResidentForm: type === 'income' && RESIDENT_DEFAULT_CATEGORY_IDS.has(defId),
        active: true,
        sortOrder: ++maxOrder,
      });
    }
  }

  const eligibleRecords = Array.from(normalizedById.values())
    .filter((rec) => {
      if (!rec.id) return false;
      if (LEGACY_DROPDOWN_EXCLUDED_CATEGORY_IDS.has(rec.id)) return false;
      if (rec.type !== type) return false;
      if (rec.active === false) return false;
      if (residentOnly && !rec.showInResidentForm) return false;
      return true;
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, 'id'));

  const groupMap = new Map<string, TransactionCategoryOption[]>();
  for (const rec of eligibleRecords) {
    const key = normalizeCategoryGroupLabel(rec.groupLabel);
    const list = groupMap.get(key) || [];
    list.push({
      id: rec.id as TransactionCategory,
      label: rec.label || rec.id,
      description: rec.description,
    });
    groupMap.set(key, list);
  }

  return Array.from(groupMap.entries()).map(([groupLabel, items]) => ({
    groupLabel,
    items,
  }));
}

export function getCategoryLabel(category: string): string {
  const synced = syncedCategoryLabelMap.get(category);
  if (category === 'pindah_buku_masuk') {
    if (
      !synced ||
      synced.toLowerCase() === 'pindah buku (masuk antar akun)' ||
      synced.toLowerCase() === 'pindah buku (masuk)'
    ) {
      return CATEGORY_LABELS.pindah_buku_masuk;
    }
  }
  if (synced) return synced;
  return CATEGORY_LABELS[category] || category;
}

export function getCategoryDescription(category: string): string | undefined {
  const synced = syncedCategoryDescriptionMap.get(category);
  if (synced) return synced;
  return DEFAULT_CATEGORY_META_BY_ID.get(category)?.description;
}

export function getTransactionDisplayTitle(tx: KasTransaction): string {
  const rawTitle = (tx.title || '').trim();
  if (
    rawTitle.toLowerCase() ===
    'pendapatan lainnya (bantuan pemerintah, sumbangan, patungan/urunan, titipan (17an, pkk, arisan), dll)'
  ) {
    return getCategoryLabel('pendapatan_lainnya');
  }
  if (tx.category === 'pindah_buku_masuk' && tx.type === 'income') {
    if (/^penerimaan\b/i.test(rawTitle)) {
      return rawTitle;
    }
    const accLabel = getPaymentMethodLabel(tx.paymentMethod);
    return rawTitle ? `Penerimaan ${accLabel} · ${rawTitle}` : `Penerimaan ${accLabel} (Pindah Buku)`;
  }
  return rawTitle;
}

export function downloadMonthlyReportCSV(
  yearMonth: string,
  transactions: KasTransaction[],
  rtName: string
): void {
  const headers = [
    'ID Transaksi',
    'Tanggal',
    'Bulan Tagihan',
    'Jenis',
    'Kategori',
    'Keterangan',
    'Nama Warga',
    'Blok Rumah',
    'Akun / Metode',
    'Nominal (IDR)',
    'Status',
  ];

  const rows = transactions.map((tx) => [
    tx.id,
    formatTimestamp(tx.createdAt),
    tx.billingMonth,
    tx.category === 'pindah_buku'
      ? 'Pindah Buku'
      : tx.type === 'income'
      ? 'Penerimaan'
      : 'Pengeluaran',
    getCategoryLabel(tx.category),
    `"${getTransactionDisplayTitle(tx).replace(/"/g, '""')}"`,
    `"${(tx.residentName || '').replace(/"/g, '""')}"`,
    `"${(tx.houseBlock || '').replace(/"/g, '""')}"`,
    `"${
      tx.category === 'pindah_buku'
        ? getTransactionMethodDisplayLabel(tx)
        : getPaymentMethodLabel(tx.paymentMethod)
    }"`,
    String(tx.amount),
    (() => {
      const baseStatus =
        tx.status === 'approved'
          ? 'Disetujui'
          : tx.status === 'kurang_bayar'
          ? 'Kurang Bayar'
          : tx.status === 'cancelled'
          ? 'Batal'
          : tx.status === 'rejected'
          ? 'Ditolak'
          : 'Menunggu';
      return isTransactionResubmitted(tx) ? `${baseStatus} (Pembaruan)` : baseStatus;
    })(),
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Laporan-Kas-${rtName.replace(/\s+/g, '-')}-${yearMonth}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const PUSH_ENABLED_STORAGE_KEY = 'kaswarga_push_enabled';

export function isBrowserPushEnabled(): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  return window.localStorage.getItem(PUSH_ENABLED_STORAGE_KEY) !== 'false';
}

export function setBrowserPushEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PUSH_ENABLED_STORAGE_KEY, enabled ? 'true' : 'false');
}

export async function requestBrowserPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    setBrowserPushEnabled(true);
    return 'granted';
  }
  const result = await Notification.requestPermission();
  if (result === 'granted') {
    setBrowserPushEnabled(true);
  }
  return result;
}

export function sendBrowserPush(title: string, body: string): void {
  if (!isBrowserPushEnabled()) return;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
    });
  } catch {
    // Fallback silently if browser blocks Notification constructor inside iframe
  }
}

export interface MonthlyDuesLedger {
  billingMonth: string;
  familyStatus: FamilyStatus;
  requiredTariff: number;
  isCustomTariff?: boolean;
  customTariffReason?: string;
  carryOverFromPrev: number; // Saldo lebih dari bulan sebelumnya
  paidThisMonth: number;     // Pembayaran terverifikasi di bulan ini
  pendingPaid: number;       // Pembayaran menunggu verifikasi di bulan ini
  totalEffective: number;    // carryOverFromPrev + paidThisMonth
  shortfall: number;         // Kekurangan (0 jika lunas/lebih)
  surplus: number;           // Kelebihan bayar untuk bulan berikutnya
  status: 'lunas' | 'kurang_bayar' | 'menunggu' | 'belum_bayar';
}

export function advanceYearMonth(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  let y = Number(yStr);
  let m = Number(mStr) + 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function parseFamilyStatusLog(
  log?: string[]
): Array<{ effectiveMonth: string; status: FamilyStatus }> {
  if (!Array.isArray(log)) return [];
  const parsed: Array<{ effectiveMonth: string; status: FamilyStatus }> = [];
  for (const item of log) {
    if (typeof item !== 'string') continue;
    const match = /^(\d{4}-\d{2}):(umum|khusus|non_partisipan)$/.exec(item.trim());
    if (match) {
      parsed.push({
        effectiveMonth: match[1],
        status: match[2] as FamilyStatus,
      });
    }
  }
  return parsed.sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth));
}

export function getResidentFamilyStatusForMonth(
  resident: ResidentPublic,
  yearMonth: string,
  residentTransactions?: KasTransaction[]
): FamilyStatus {
  const entries = parseFamilyStatusLog(resident.familyStatusLog);
  if (entries.length > 0 && /^\d{4}-\d{2}$/.test(yearMonth)) {
    let matched: FamilyStatus | null = null;
    for (const entry of entries) {
      if (entry.effectiveMonth <= yearMonth) {
        matched = entry.status;
      }
    }
    if (matched) return matched;
  }

  // Fallback untuk riwayat lama: kunci berdasarkan snapshot transaksi pada bulan tersebut
  // atau snapshot transaksi terbaru sebelum bulan tersebut jika belum ada familyStatusLog
  if (residentTransactions && residentTransactions.length > 0) {
    const validTxs = residentTransactions.filter(
      (t) =>
        isTransactionForResident(t, resident) &&
        t.type === 'income' &&
        isResidentDuesCategory(t.category) &&
        !isTransactionCancelledOrRejected(t) &&
        /^\d{4}-\d{2}$/.test(t.billingMonth || '') &&
        (t.familyStatus === 'umum' ||
          t.familyStatus === 'khusus' ||
          t.familyStatus === 'non_partisipan')
    );
    const monthTxWithStatus = validTxs.find((t) => t.billingMonth === yearMonth);
    if (monthTxWithStatus?.familyStatus) {
      return monthTxWithStatus.familyStatus;
    }
    if (/^\d{4}-\d{2}$/.test(yearMonth)) {
      let latestPriorTx: KasTransaction | null = null;
      for (const t of validTxs) {
        if (
          t.billingMonth <= yearMonth &&
          (!latestPriorTx || t.billingMonth > latestPriorTx.billingMonth)
        ) {
          latestPriorTx = t;
        }
      }
      if (latestPriorTx?.familyStatus) {
        return latestPriorTx.familyStatus;
      }
    }
  }

  return resident.familyStatus || 'umum';
}

export function getEffectiveFamilyStatusChangeMonth(
  allTransactions: KasTransaction[],
  residentUid: string,
  currentYm: string = getCurrentYearMonth()
): string {
  const hasCurrentMonthPayment = allTransactions.some(
    (t) =>
      t.residentUid === residentUid &&
      t.type === 'income' &&
      isResidentDuesCategory(t.category) &&
      t.billingMonth === currentYm &&
      !isTransactionCancelledOrRejected(t)
  );
  return hasCurrentMonthPayment ? advanceYearMonth(currentYm) : currentYm;
}

export function buildUpdatedFamilyStatusLog(
  resident: ResidentPublic,
  nextStatus: FamilyStatus,
  effectiveMonth: string
): string[] {
  const currentEntries = parseFamilyStatusLog(resident.familyStatusLog);
  const previousStatus: FamilyStatus = resident.familyStatus || 'umum';

  const map = new Map<string, FamilyStatus>();
  if (currentEntries.length === 0) {
    map.set('1970-01', previousStatus);
  } else {
    for (const e of currentEntries) {
      map.set(e.effectiveMonth, e.status);
    }
  }
  map.set(effectiveMonth, nextStatus);

  const sorted = Array.from(map.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([ym, st]) => `${ym}:${st}`);

  if (sorted.length <= 20) return sorted;
  return [sorted[0], ...sorted.slice(-(20 - 1))];
}

export function calculateResidentLedger(
  resident: ResidentPublic,
  allTransactions: KasTransaction[],
  targetMonth: string // format 'YYYY-MM'
): MonthlyDuesLedger {
  const isValidYm = /^\d{4}-\d{2}$/.test(targetMonth);

  // Filter semua transaksi iuran milik warga ini (kecuali yang ditolak)
  const userTxs = allTransactions.filter(
    (t) =>
      isTransactionForResident(t, resident) &&
      t.type === 'income' &&
      isResidentDuesCategory(t.category) &&
      !isTransactionCancelledOrRejected(t) &&
      /^\d{4}-\d{2}$/.test(t.billingMonth || '')
  );

  const targetEffective = getResidentEffectiveTariffForMonth(resident, targetMonth, userTxs);
  const targetFamilyStatus = targetEffective.familyStatus;
  const targetTariff = targetEffective.tariff;

  const defaultLedger: MonthlyDuesLedger = {
    billingMonth: targetMonth,
    familyStatus: targetFamilyStatus,
    requiredTariff: targetTariff,
    isCustomTariff: targetEffective.isCustomTariff,
    ...(targetEffective.customTariff?.reason
      ? { customTariffReason: targetEffective.customTariff.reason }
      : {}),
    carryOverFromPrev: 0,
    paidThisMonth: 0,
    pendingPaid: 0,
    totalEffective: 0,
    shortfall: targetTariff,
    surplus: 0,
    status: targetTariff === 0 ? 'lunas' : 'belum_bayar',
  };

  if (!isValidYm) return defaultLedger;

  let earliestMonth = targetMonth;
  for (const t of userTxs) {
    if (t.billingMonth < earliestMonth) {
      earliestMonth = t.billingMonth;
    }
  }

  let runningSurplus = 0;
  let cursor = earliestMonth;
  let steps = 0;
  const MAX_MONTHS = 240;

  while (cursor <= targetMonth && steps < MAX_MONTHS) {
    const monthEffective = getResidentEffectiveTariffForMonth(resident, cursor, userTxs);
    const monthFamilyStatus = monthEffective.familyStatus;
    const tariff = monthEffective.tariff;

    const approvedPaid = userTxs
      .filter(
        (t) =>
          t.billingMonth === cursor &&
          (t.status === 'approved' || t.status === 'kurang_bayar')
      )
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const pendingPaid = userTxs
      .filter((t) => t.billingMonth === cursor && t.status === 'pending')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const carryOver = runningSurplus;
    const totalEffective = carryOver + approvedPaid;
    const shortfall = Math.max(0, tariff - totalEffective);
    const surplus = Math.max(0, totalEffective - tariff);

    if (cursor === targetMonth) {
      let status: MonthlyDuesLedger['status'] = 'belum_bayar';
      if (totalEffective >= tariff) {
        status = 'lunas';
      } else if (pendingPaid > 0) {
        status = totalEffective + pendingPaid >= tariff ? 'menunggu' : 'kurang_bayar';
      } else if (approvedPaid > 0 || carryOver > 0) {
        status = 'kurang_bayar';
      }

      return {
        billingMonth: cursor,
        familyStatus: monthFamilyStatus,
        requiredTariff: tariff,
        isCustomTariff: monthEffective.isCustomTariff,
        ...(monthEffective.customTariff?.reason
          ? { customTariffReason: monthEffective.customTariff.reason }
          : {}),
        carryOverFromPrev: carryOver,
        paidThisMonth: approvedPaid,
        pendingPaid,
        totalEffective,
        shortfall,
        surplus,
        status,
      };
    }

    // Kelebihan bayar otomatis menjadi saldo bulan berikutnya
    runningSurplus = surplus;
    cursor = advanceYearMonth(cursor);
    steps++;
  }

  return defaultLedger;
}

export function addMonthsToYearMonth(yearMonth: string, offset: number): string {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) return yearMonth;
  let result = yearMonth;
  const count = Math.max(0, Math.floor(offset));
  for (let i = 0; i < count; i++) {
    result = advanceYearMonth(result);
  }
  return result;
}

export interface ResidentPaidCoverage {
  referenceMonth: string;
  isReferenceMonthPaid: boolean;
  remainingMonthsFromRef: number;
  streakStartMonth: string | null;
  streakEndMonth: string | null;
  streakMonthsCount: number;
  totalPaidMonths: number;
  paidMonthsInRefYear: number;
  nextUnpaidMonth: string;
  partialCarryOverForNext: number;
}

export function getResidentPaidMonthsCoverage(
  resident: ResidentPublic,
  allTransactions: KasTransaction[],
  referenceMonth: string = getCurrentYearMonth()
): ResidentPaidCoverage {
  const isValidRef = /^\d{4}-\d{2}$/.test(referenceMonth);
  const safeRef = isValidRef ? referenceMonth : getCurrentYearMonth();

  const userTxs = allTransactions.filter(
    (t) =>
      isTransactionForResident(t, resident) &&
      t.type === 'income' &&
      isResidentDuesCategory(t.category) &&
      !isTransactionCancelledOrRejected(t) &&
      /^\d{4}-\d{2}$/.test(t.billingMonth || '')
  );

  if (userTxs.length === 0) {
    return {
      referenceMonth: safeRef,
      isReferenceMonthPaid: false,
      remainingMonthsFromRef: 0,
      streakStartMonth: null,
      streakEndMonth: null,
      streakMonthsCount: 0,
      totalPaidMonths: 0,
      paidMonthsInRefYear: 0,
      nextUnpaidMonth: safeRef,
      partialCarryOverForNext: 0,
    };
  }

  let earliestMonth = safeRef;
  let latestTxMonth = safeRef;
  for (const t of userTxs) {
    if (t.billingMonth < earliestMonth) earliestMonth = t.billingMonth;
    if (t.billingMonth > latestTxMonth) latestTxMonth = t.billingMonth;
  }

  const paidMonths: string[] = [];
  let runningSurplus = 0;
  let cursor = earliestMonth;
  let steps = 0;
  const MAX_MONTHS = 240;
  let firstUnpaidFromRef: string | null = null;
  let partialAtFirstUnpaid = 0;

  while (steps < MAX_MONTHS) {
    const { tariff } = getResidentEffectiveTariffForMonth(resident, cursor, userTxs);

    const approvedPaid = userTxs
      .filter(
        (t) =>
          t.billingMonth === cursor &&
          (t.status === 'approved' || t.status === 'kurang_bayar')
      )
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const totalEffective = runningSurplus + approvedPaid;

    if (tariff === 0 && cursor > safeRef && cursor > latestTxMonth && totalEffective === 0) {
      break;
    }

    if (totalEffective >= tariff) {
      paidMonths.push(cursor);
      runningSurplus = totalEffective - tariff;
      if (tariff === 0 && cursor >= safeRef && cursor >= latestTxMonth && runningSurplus === 0) {
        cursor = advanceYearMonth(cursor);
        break;
      }
    } else {
      if (cursor >= safeRef && firstUnpaidFromRef === null) {
        firstUnpaidFromRef = cursor;
        partialAtFirstUnpaid = totalEffective;
      }
      runningSurplus = 0;
      if (cursor >= safeRef && cursor >= latestTxMonth) {
        break;
      }
    }

    cursor = advanceYearMonth(cursor);
    steps++;
  }

  if (firstUnpaidFromRef === null) {
    firstUnpaidFromRef = cursor;
    partialAtFirstUnpaid = runningSurplus;
  }

  const refIdx = paidMonths.indexOf(safeRef);
  const isReferenceMonthPaid = refIdx !== -1;

  let streakStartMonth: string | null = null;
  let streakEndMonth: string | null = null;
  let streakMonthsCount = 0;
  let remainingMonthsFromRef = 0;

  if (isReferenceMonthPaid) {
    let startIdx = refIdx;
    while (
      startIdx > 0 &&
      advanceYearMonth(paidMonths[startIdx - 1]) === paidMonths[startIdx]
    ) {
      startIdx--;
    }
    let endIdx = refIdx;
    while (
      endIdx < paidMonths.length - 1 &&
      advanceYearMonth(paidMonths[endIdx]) === paidMonths[endIdx + 1]
    ) {
      endIdx++;
    }
    streakStartMonth = paidMonths[startIdx];
    streakEndMonth = paidMonths[endIdx];
    streakMonthsCount = endIdx - startIdx + 1;
    remainingMonthsFromRef = endIdx - refIdx + 1;
  }

  const refYearPrefix = `${safeRef.slice(0, 4)}-`;
  const paidMonthsInRefYear = paidMonths.filter((m) => m.startsWith(refYearPrefix)).length;

  return {
    referenceMonth: safeRef,
    isReferenceMonthPaid,
    remainingMonthsFromRef,
    streakStartMonth,
    streakEndMonth,
    streakMonthsCount,
    totalPaidMonths: paidMonths.length,
    paidMonthsInRefYear,
    nextUnpaidMonth: firstUnpaidFromRef,
    partialCarryOverForNext: partialAtFirstUnpaid,
  };
}

export function calculatePeriodDuesTarget(
  resident: ResidentPublic,
  allTransactions: KasTransaction[],
  startMonth: string,
  periodMonths: number
): {
  totalAmount: number;
  officialShortfall: number;
  pendingCoveredAmount: number;
  endMonth: string;
  hasAlreadyPaidMonths: boolean;
  hasPendingMonths: boolean;
  alreadyPaidMonths: string[];
  pendingMonths: string[];
  allSelectedSettled: boolean;
  allSelectedSettledOrPending: boolean;
  fullRateTotal: number;
} {
  const safePeriod = Math.max(1, Math.min(12, Math.round(periodMonths || 1)));
  const safeStart = /^\d{4}-\d{2}$/.test(startMonth) ? startMonth : getCurrentYearMonth();
  const endMonth = addMonthsToYearMonth(safeStart, safePeriod - 1);

  const userTxs = allTransactions.filter(
    (t) =>
      isTransactionForResident(t, resident) &&
      t.type === 'income' &&
      isResidentDuesCategory(t.category) &&
      !isTransactionCancelledOrRejected(t) &&
      /^\d{4}-\d{2}$/.test(t.billingMonth || '')
  );

  let earliestMonth = safeStart;
  for (const t of userTxs) {
    if (t.billingMonth < earliestMonth) {
      earliestMonth = t.billingMonth;
    }
  }

  let runningApprovedSurplus = 0;
  let runningCombinedSurplus = 0;
  let officialShortfall = 0;
  let netShortfallAfterPending = 0;
  let pendingCoveredAmount = 0;
  let fullRateTotal = 0;
  const alreadyPaidMonths: string[] = [];
  const pendingMonths: string[] = [];

  let cursor = earliestMonth;
  let steps = 0;
  const MAX_MONTHS = 240;

  while (cursor <= endMonth && steps < MAX_MONTHS) {
    const { tariff } = getResidentEffectiveTariffForMonth(resident, cursor, userTxs);

    const approvedInMonth = userTxs
      .filter(
        (t) =>
          t.billingMonth === cursor &&
          (t.status === 'approved' || t.status === 'kurang_bayar')
      )
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const pendingInMonth = userTxs
      .filter((t) => t.billingMonth === cursor && t.status === 'pending')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const availableApproved = runningApprovedSurplus + approvedInMonth;
    const officialMonthShortfall = Math.max(0, tariff - availableApproved);
    runningApprovedSurplus = Math.max(0, availableApproved - tariff);

    const availableCombined = runningCombinedSurplus + approvedInMonth + pendingInMonth;
    const netMonthShortfall = Math.max(0, tariff - availableCombined);
    runningCombinedSurplus = Math.max(0, availableCombined - tariff);

    if (cursor >= safeStart && cursor <= endMonth) {
      fullRateTotal += tariff;
      officialShortfall += officialMonthShortfall;
      netShortfallAfterPending += netMonthShortfall;
      const pendingUsed = Math.max(0, officialMonthShortfall - netMonthShortfall);
      pendingCoveredAmount += pendingUsed;

      if (officialMonthShortfall === 0) {
        alreadyPaidMonths.push(cursor);
      } else if (netMonthShortfall === 0 || pendingUsed > 0 || pendingInMonth > 0) {
        pendingMonths.push(cursor);
      }
    }

    cursor = advanceYearMonth(cursor);
    steps++;
  }

  const allSelectedSettled = officialShortfall === 0;
  const allSelectedSettledOrPending = netShortfallAfterPending === 0;

  return {
    totalAmount: netShortfallAfterPending,
    officialShortfall,
    pendingCoveredAmount,
    endMonth,
    hasAlreadyPaidMonths: alreadyPaidMonths.length > 0,
    hasPendingMonths: pendingMonths.length > 0,
    alreadyPaidMonths,
    pendingMonths,
    allSelectedSettled,
    allSelectedSettledOrPending,
    fullRateTotal,
  };
}

export function getNextActionableDuesMonth(
  resident: ResidentPublic,
  allTransactions: KasTransaction[],
  referenceMonth: string = getCurrentYearMonth()
): string {
  const safeRef = /^\d{4}-\d{2}$/.test(referenceMonth) ? referenceMonth : getCurrentYearMonth();

  const userTxs = allTransactions.filter(
    (t) =>
      isTransactionForResident(t, resident) &&
      t.type === 'income' &&
      isResidentDuesCategory(t.category) &&
      !isTransactionCancelledOrRejected(t) &&
      /^\d{4}-\d{2}$/.test(t.billingMonth || '')
  );

  if (userTxs.length === 0) {
    return safeRef;
  }

  let earliestMonth = safeRef;
  let latestTxMonth = safeRef;
  for (const t of userTxs) {
    if (t.billingMonth < earliestMonth) earliestMonth = t.billingMonth;
    if (t.billingMonth > latestTxMonth) latestTxMonth = t.billingMonth;
  }

  let runningCombinedSurplus = 0;
  let cursor = earliestMonth;
  let steps = 0;
  const MAX_MONTHS = 240;

  while (steps < MAX_MONTHS) {
    const { tariff } = getResidentEffectiveTariffForMonth(resident, cursor, userTxs);

    const combinedInMonth = userTxs
      .filter(
        (t) =>
          t.billingMonth === cursor &&
          (t.status === 'approved' || t.status === 'kurang_bayar' || t.status === 'pending')
      )
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const available = runningCombinedSurplus + combinedInMonth;

    if (tariff === 0 && cursor >= safeRef && cursor >= latestTxMonth && available === 0) {
      return safeRef;
    }

    if (cursor >= safeRef && available < tariff) {
      return cursor;
    }

    runningCombinedSurplus = Math.max(0, available - tariff);
    cursor = advanceYearMonth(cursor);
    steps++;
  }

  return cursor;
}

export function previewPaymentPeriodCoverage(
  resident: ResidentPublic,
  otherTransactions: KasTransaction[],
  startMonth: string,
  paymentAmount: number,
  options?: {
    statusTransactions?: KasTransaction[];
  }
): {
  coveredCount: number;
  startMonth: string;
  endMonth: string | null;
  remainderForNextMonth: number;
  shortfallInStartMonth: number;
} {
  const safeStart = /^\d{4}-\d{2}$/.test(startMonth) ? startMonth : getCurrentYearMonth();
  const amt = Math.max(0, Number(paymentAmount) || 0);

  const userTxs = otherTransactions.filter(
    (t) =>
      isTransactionForResident(t, resident) &&
      t.type === 'income' &&
      isResidentDuesCategory(t.category) &&
      !isTransactionCancelledOrRejected(t) &&
      /^\d{4}-\d{2}$/.test(t.billingMonth || '')
  );
  const statusTxs = options?.statusTransactions
    ? options.statusTransactions.filter(
        (t) =>
          isTransactionForResident(t, resident) &&
          t.type === 'income' &&
          isResidentDuesCategory(t.category) &&
          !isTransactionCancelledOrRejected(t) &&
          /^\d{4}-\d{2}$/.test(t.billingMonth || '')
      )
    : userTxs;

  const startLedger = calculateResidentLedger(resident, otherTransactions, safeStart);
  let carry = startLedger.carryOverFromPrev + amt;
  let cursor = safeStart;
  let coveredCount = 0;
  let endMonth: string | null = null;
  let remainderForNextMonth = 0;
  let shortfallInStartMonth = 0;

  for (let i = 0; i < 60; i++) {
    if (i > 0 && carry <= 0) {
      break;
    }

    const { tariff } = getResidentEffectiveTariffForMonth(resident, cursor, statusTxs);
    const approvedInMonth = userTxs
      .filter(
        (t) =>
          t.billingMonth === cursor &&
          (t.status === 'approved' || t.status === 'kurang_bayar')
      )
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const available = carry + approvedInMonth;
    if (tariff <= 0) {
      if (i === 0) {
        coveredCount = 1;
        endMonth = cursor;
        remainderForNextMonth = available;
      } else {
        remainderForNextMonth = carry;
      }
      break;
    }
    if (available >= tariff) {
      coveredCount++;
      endMonth = cursor;
      carry = i === 0 ? available - tariff : Math.max(0, carry - tariff);
    } else {
      if (i === 0) {
        shortfallInStartMonth = tariff - available;
      } else {
        remainderForNextMonth = carry;
      }
      break;
    }
    cursor = advanceYearMonth(cursor);
  }

  return {
    coveredCount,
    startMonth: safeStart,
    endMonth,
    remainderForNextMonth,
    shortfallInStartMonth,
  };
}

export interface FinancialAccountMeta {
  id: FinancialAccountId;
  label: string;
  shortLabel: string;
  kind: 'asset' | 'receivable' | 'liability' | 'credit';
  kindBadge: string;
  description: string;
  incomeLabel: string;
  expenseLabel: string;
  balanceLabel: string;
  incomeHint: string;
  expenseHint: string;
  titlePlaceholderIncome: string;
  titlePlaceholderExpense: string;
  isSystemDefault?: boolean;
}

export interface CoordinatorAccountMeta {
  id: CoordinatorAccountId;
  label: string;
  shortLabel: string;
  kind: 'coordinator';
  kindBadge: string;
  description: string;
  incomeLabel: string;
  expenseLabel: string;
  balanceLabel: string;
  incomeHint: string;
  expenseHint: string;
  titlePlaceholderIncome: string;
  titlePlaceholderExpense: string;
  activityId?: string;
  activityName?: string;
}

export const DEFAULT_FINANCIAL_ACCOUNT_RECORDS: FinancialAccountRecord[] = [
  {
    id: 'keu_rt',
    label: 'Keu. RT',
    kind: 'asset',
    isSystemDefault: true,
  },
  {
    id: 'pinjaman',
    label: 'Piutang RT',
    kind: 'receivable',
    isSystemDefault: true,
  },
  {
    id: 'pihak_ketiga_lainnya',
    label: 'Hutang / Talangan',
    kind: 'liability',
    isSystemDefault: true,
  },
];

export function slugifyIdentifier(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function buildActivityRecordFromName(
  rawName: string,
  existingActivities: ActivityRecord[] = [],
  nowIso: string = new Date().toISOString()
): ActivityRecord {
  const cleanName = rawName.trim().replace(/\s+/g, ' ').slice(0, 48);
  const baseSlug = slugifyIdentifier(cleanName) || `kegiatan_${Date.now()}`;
  const usedIds = new Set(existingActivities.map((a) => a.id));
  const usedAccounts = new Set(existingActivities.map((a) => a.accountId));
  const usedPositions = new Set(existingActivities.map((a) => a.positionId));
  let slug = baseSlug;
  let counter = 2;
  while (
    usedIds.has(`keg_${slug}`) ||
    usedAccounts.has(`keu_${slug}`) ||
    usedPositions.has(`koord_${slug}`)
  ) {
    slug = `${baseSlug}_${counter}`;
    counter += 1;
  }
  return {
    id: `keg_${slug}`,
    name: cleanName,
    accountId: `keu_${slug}`,
    accountLabel: `Keu. ${cleanName}`,
    categoryId: `keg_${slug}`,
    categoryLabel: cleanName,
    positionId: `koord_${slug}`,
    positionLabel: `Koord. ${cleanName}`,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function buildFinancialAccountMetaFromRecord(
  record: FinancialAccountRecord
): FinancialAccountMeta {
  const label = record.label.trim() || record.id;
  if (record.id === 'keu_rt') {
    return {
      id: 'keu_rt',
      label,
      shortLabel: label,
      kind: 'asset',
      kindBadge: 'Kas RT',
      description: 'Kas utama operasional & iuran RT (tunai & transfer)',
      incomeLabel: 'Penerimaan',
      expenseLabel: 'Pengeluaran',
      balanceLabel: `Saldo ${label}`,
      incomeHint: `Penerimaan menambah saldo ${label} secara langsung.`,
      expenseHint: `Pengeluaran mengurangi saldo ${label}.`,
      titlePlaceholderIncome: 'Penerimaan iuran RT / setoran kas',
      titlePlaceholderExpense: 'Honor petugas kebersihan / operasional RT',
      isSystemDefault: true,
    };
  }
  if (record.id === 'pinjaman' || record.kind === 'receivable') {
    const isDefaultReceivable = record.id === 'pinjaman';
    return {
      id: record.id,
      label,
      shortLabel: label,
      kind: 'receivable',
      kindBadge: 'Aset Piutang',
      description: 'Pinjaman dana RT ke pihak ke-3 (tercatat sebagai aset piutang RT)',
      incomeLabel: 'Sudah Kembali',
      expenseLabel: 'Dipinjamkan',
      balanceLabel: isDefaultReceivable ? 'Sisa Piutang RT' : `Sisa ${label}`,
      incomeHint: `Mencatat cicilan atau pelunasan ${label} masuk (mengurangi sisa piutang ${label}).`,
      expenseHint: `Mencatat pemberian ${label} ke pihak ke-3 (menambah saldo aset piutang ${label}).`,
      titlePlaceholderIncome: `Pengembalian / pelunasan ${label}`,
      titlePlaceholderExpense: `Pemberian ${label} ke pihak ke-3`,
      isSystemDefault: record.isSystemDefault || isDefaultReceivable,
    };
  }
  if (record.id === 'pihak_ketiga_lainnya' || record.kind === 'liability') {
    const isThirdPartyDebt = record.id === 'pihak_ketiga_lainnya';
    return {
      id: record.id,
      label,
      shortLabel: label,
      kind: 'liability',
      kindBadge: 'Hutang / Kewajiban',
      description: isThirdPartyDebt
        ? 'Pengeluaran RT yang ditalangi pihak ke-3 tanpa masuk kas Keu. RT'
        : `Pengeluaran talangan & pelunasan kewajiban ${label}`,
      incomeLabel: isThirdPartyDebt ? 'Hutang Masuk' : 'Masuk',
      expenseLabel: isThirdPartyDebt ? 'Sudah Dibayar' : 'Bayar',
      balanceLabel: isThirdPartyDebt ? 'Sisa Hutang RT' : `Sisa ${label}`,
      incomeHint: isThirdPartyDebt
        ? `Setiap pengeluaran ditalangi pihak ke-3 atau saldo awal menambah Hutang Masuk (Sisa Hutang RT).`
        : `Pengeluaran talangan atau saldo awal menambah kewajiban ${label}.`,
      expenseHint: isThirdPartyDebt
        ? `Pengeluaran langsung ditalangi pihak ke-3 tanpa masuk kas Keu. RT — masuk laporan pengeluaran dan menambah Sisa Hutang RT.`
        : `Pengeluaran langsung ditalangi ${label} menambah kewajiban ${label} tanpa memotong kas Keu. RT.`,
      titlePlaceholderIncome: isThirdPartyDebt
        ? `Hutang / talangan dari pihak ke-3`
        : `Penerimaan dana ${label}`,
      titlePlaceholderExpense: isThirdPartyDebt
        ? `Contoh: Perbaikan fasilitas / belanja RT ditalangi pihak ke-3`
        : `Pengeluaran ditalangi ${label}`,
      isSystemDefault: record.isSystemDefault || isThirdPartyDebt,
    };
  }
  if (record.kind === 'credit') {
    return {
      id: record.id,
      label,
      shortLabel: label,
      kind: 'credit',
      kindBadge: 'Kredit',
      description: `Pemakaian & pembayaran tagihan ${label}`,
      incomeLabel: 'Bayar / Refund',
      expenseLabel: 'Pemakaian',
      balanceLabel: `Sisa ${label}`,
      incomeHint: `Penerimaan mengurangi tagihan ${label}.`,
      expenseHint: `Pengeluaran menambah tagihan ${label}.`,
      titlePlaceholderIncome: `Pembayaran tagihan ${label}`,
      titlePlaceholderExpense: `Pemakaian ${label}`,
      isSystemDefault: record.isSystemDefault,
    };
  }
  return {
    id: record.id,
    label,
    shortLabel: label,
    kind: 'asset',
    kindBadge: 'Kas / Aset',
    description: `Akun keuangan ${label}`,
    incomeLabel: 'Penerimaan',
    expenseLabel: 'Pengeluaran',
    balanceLabel: `Saldo ${label}`,
    incomeHint: `Penerimaan menambah saldo ${label}.`,
    expenseHint: `Pengeluaran mengurangi saldo ${label}.`,
    titlePlaceholderIncome: `Penerimaan ${label}`,
    titlePlaceholderExpense: `Pengeluaran ${label}`,
    isSystemDefault: record.isSystemDefault,
  };
}

export function buildCoordinatorAccountMetaFromActivity(
  activity: ActivityRecord
): CoordinatorAccountMeta {
  const accLabel = activity.accountLabel.trim() || `Keu. ${activity.name}`;
  return {
    id: activity.accountId,
    label: accLabel,
    shortLabel: accLabel,
    kind: 'coordinator',
    kindBadge: 'Kegiatan',
    description: `Akun keuangan kegiatan ${activity.name} (${activity.positionLabel})`,
    incomeLabel: 'Penerimaan',
    expenseLabel: 'Pengeluaran',
    balanceLabel: `Saldo ${accLabel}`,
    incomeHint: `Penerimaan atau pindah buku masuk menambah saldo ${accLabel}.`,
    expenseHint: `Pengeluaran dari ${accLabel} otomatis mengurangi saldo ${accLabel}.`,
    titlePlaceholderIncome: `Penerimaan kegiatan ${activity.name}`,
    titlePlaceholderExpense: `Pengeluaran kegiatan ${activity.name}`,
    activityId: activity.id,
    activityName: activity.name,
  };
}

export function normalizeFinancialAccountRecords(
  records?: FinancialAccountRecord[] | null,
  activities?: ActivityRecord[] | null
): FinancialAccountRecord[] {
  const byId = new Map<string, FinancialAccountRecord>();
  for (const def of DEFAULT_FINANCIAL_ACCOUNT_RECORDS) {
    byId.set(def.id, { ...def });
  }
  if (Array.isArray(records)) {
    for (const rec of records) {
      if (!rec || !rec.id) continue;
      const cleanId = slugifyIdentifier(rec.id);
      if (!cleanId) continue;
      // Ignore legacy hardcoded account IDs that were replaced by Keu. RT & Pinjaman
      if (
        cleanId === 'tunai' ||
        cleanId === 'bank' ||
        cleanId === 'piutang' ||
        cleanId === 'hutang' ||
        cleanId === 'kartu_kredit'
      ) {
        continue;
      }
      if (
        cleanId === 'keu_rt' ||
        cleanId === 'pinjaman' ||
        cleanId === 'pihak_ketiga_lainnya'
      ) {
        const def = byId.get(cleanId)!;
        const rawLabel = rec.label?.trim() || '';
        const rawLower = rawLabel.toLowerCase();
        const isLegacyDefaultLabel =
          (cleanId === 'pinjaman' && rawLower === 'pinjaman') ||
          (cleanId === 'pihak_ketiga_lainnya' &&
            (rawLower === 'pihak ke 3 lainnya' || rawLower === 'pihak ke-3 lainnya'));
        byId.set(cleanId, {
          ...def,
          label: !rawLabel || isLegacyDefaultLabel ? def.label : rawLabel,
          isSystemDefault: true,
        });
        continue;
      }
      byId.set(cleanId, {
        id: cleanId,
        label: rec.label?.trim() || cleanId,
        kind: (rec.kind || 'asset') as FinancialAccountKind,
        isSystemDefault: false,
        ...(rec.activityId ? { activityId: rec.activityId } : {}),
        ...(rec.createdAt ? { createdAt: rec.createdAt } : {}),
        ...(rec.updatedAt ? { updatedAt: rec.updatedAt } : {}),
      });
    }
  }
  // Ensure every activity has its corresponding Keu. <Kegiatan> account record
  if (Array.isArray(activities)) {
    for (const act of activities) {
      if (!act?.accountId) continue;
      byId.set(act.accountId, {
        id: act.accountId,
        label: act.accountLabel || `Keu. ${act.name}`,
        kind: 'coordinator',
        isSystemDefault: false,
        activityId: act.id,
        createdAt: act.createdAt,
        updatedAt: act.updatedAt,
      });
    }
  }
  return Array.from(byId.values());
}

// Dynamic module-level registries synced from App state / Google Sheets
let dynamicCoreAccounts: FinancialAccountMeta[] = DEFAULT_FINANCIAL_ACCOUNT_RECORDS.map(
  buildFinancialAccountMetaFromRecord
);
let dynamicCoreAccountMap = new Map<FinancialAccountId, FinancialAccountMeta>(
  dynamicCoreAccounts.map((acc) => [acc.id, acc])
);
let dynamicCoordinatorAccounts: CoordinatorAccountMeta[] = [];
let dynamicCoordinatorAccountMap = new Map<CoordinatorAccountId, CoordinatorAccountMeta>();
let dynamicActivitiesList: ActivityRecord[] = [];

export function syncDynamicAccountsRegistry(
  accounts?: FinancialAccountRecord[] | null,
  activities?: ActivityRecord[] | null
): void {
  const safeActivities = Array.isArray(activities)
    ? activities.filter((a) => Boolean(a && a.id && a.accountId))
    : [];
  dynamicActivitiesList = safeActivities;
  const activityIdSet = new Set(safeActivities.map((a) => a.id));
  const activityAccountIdSet = new Set(safeActivities.map((a) => a.accountId));

  const normalized = normalizeFinancialAccountRecords(accounts, safeActivities);
  const coreRecords = normalized.filter(
    (rec) =>
      rec.kind !== 'coordinator' &&
      !rec.activityId &&
      !activityAccountIdSet.has(rec.id)
  );
  dynamicCoreAccounts = coreRecords.map(buildFinancialAccountMetaFromRecord);
  dynamicCoreAccountMap = new Map(dynamicCoreAccounts.map((acc) => [acc.id, acc]));

  const coordMetas: CoordinatorAccountMeta[] = safeActivities.map(
    buildCoordinatorAccountMetaFromActivity
  );
  // Also include any standalone coordinator account record if somehow present without activity
  for (const rec of normalized) {
    if (
      (rec.kind === 'coordinator' || (rec.activityId && !activityIdSet.has(rec.activityId))) &&
      !activityAccountIdSet.has(rec.id)
    ) {
      coordMetas.push({
        id: rec.id,
        label: rec.label,
        shortLabel: rec.label,
        kind: 'coordinator',
        kindBadge: 'Kegiatan',
        description: `Akun keuangan kegiatan ${rec.label}`,
        incomeLabel: 'Penerimaan',
        expenseLabel: 'Pengeluaran',
        balanceLabel: `Saldo ${rec.label}`,
        incomeHint: `Penerimaan atau pindah buku masuk menambah saldo ${rec.label}.`,
        expenseHint: `Pengeluaran mengurangi saldo ${rec.label}.`,
        titlePlaceholderIncome: `Penerimaan ${rec.label}`,
        titlePlaceholderExpense: `Pengeluaran ${rec.label}`,
        activityId: rec.activityId,
      });
    }
  }
  dynamicCoordinatorAccounts = coordMetas;
  dynamicCoordinatorAccountMap = new Map(coordMetas.map((acc) => [acc.id, acc]));
}

export function getCoreFinancialAccounts(): FinancialAccountMeta[] {
  return dynamicCoreAccounts;
}

export function getCoordinatorFinancialAccounts(): CoordinatorAccountMeta[] {
  return dynamicCoordinatorAccounts;
}

export function getAllTransferAccounts(): Array<FinancialAccountMeta | CoordinatorAccountMeta> {
  return [...dynamicCoreAccounts, ...dynamicCoordinatorAccounts];
}

// Legacy alias getters for compatibility
export const FINANCIAL_ACCOUNTS: FinancialAccountMeta[] = DEFAULT_FINANCIAL_ACCOUNT_RECORDS.map(
  buildFinancialAccountMetaFromRecord
);
export const COORDINATOR_ACCOUNTS: CoordinatorAccountMeta[] = [];

export function normalizeCoordinatorAccountId(
  method?: string | null
): CoordinatorAccountId | null {
  const raw = String(method || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!raw) return null;
  if (dynamicCoordinatorAccountMap.has(raw)) {
    return raw;
  }
  const compact = raw.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (dynamicCoordinatorAccountMap.has(compact)) {
    return compact;
  }
  // Match by activity name, account label, or legacy panitia_<slug>
  for (const act of dynamicActivitiesList) {
    const slug = slugifyIdentifier(act.name);
    const labelNorm = act.accountLabel.trim().toLowerCase();
    const posNorm = act.positionLabel.trim().toLowerCase();
    if (
      raw === act.accountId ||
      raw === labelNorm ||
      raw === act.name.trim().toLowerCase() ||
      raw === posNorm ||
      compact === act.accountId ||
      compact === act.positionId ||
      compact === `panitia_${slug}` ||
      compact === `keu_${slug}` ||
      compact === `koord_${slug}` ||
      compact === slug
    ) {
      return act.accountId;
    }
  }
  return null;
}

export function isCoordinatorAccountId(method?: string | null): method is CoordinatorAccountId {
  return normalizeCoordinatorAccountId(method) !== null;
}

export function getCoordinatorAccountMeta(method?: string | null): CoordinatorAccountMeta | null {
  const id = normalizeCoordinatorAccountId(method);
  return id ? dynamicCoordinatorAccountMap.get(id) || null : null;
}

export function normalizeFinancialAccount(method?: string | null): FinancialAccountId {
  const raw = String(method || '').trim().toLowerCase();
  if (!raw) return 'keu_rt';
  if (dynamicCoreAccountMap.has(raw)) return raw;
  const compact = slugifyIdentifier(raw);
  if (dynamicCoreAccountMap.has(compact)) return compact;
  // Match by custom label
  for (const acc of dynamicCoreAccounts) {
    if (acc.label.trim().toLowerCase() === raw) return acc.id;
  }
  if (raw === 'piutang' || raw === 'pinjaman' || raw === 'pinjaman/piutang') {
    return 'pinjaman';
  }
  if (
    raw === 'pihak_ketiga_lainnya' ||
    raw === 'pihak ke 3 lainnya' ||
    raw === 'pihak ke-3 lainnya' ||
    raw === 'pihak ketiga lainnya' ||
    raw === 'hutang'
  ) {
    return 'pihak_ketiga_lainnya';
  }
  if (
    raw === 'keu_rt' ||
    raw === 'keu. rt' ||
    raw === 'keu rt' ||
    raw === 'keuangan rt' ||
    raw === 'tunai' ||
    raw === 'cash' ||
    raw === 'bank' ||
    raw === 'transfer'
  ) {
    return 'keu_rt';
  }
  return 'keu_rt';
}

export function normalizeTransferAccount(method?: string | null): TransferAccountId {
  const coordId = normalizeCoordinatorAccountId(method);
  if (coordId) return coordId;
  return normalizeFinancialAccount(method);
}

export function getFinancialAccountMeta(method?: string | null): FinancialAccountMeta {
  const id = normalizeFinancialAccount(method);
  return dynamicCoreAccountMap.get(id) || dynamicCoreAccounts[0] || FINANCIAL_ACCOUNTS[0];
}

export function getTransferAccountMeta(
  method?: string | null
): FinancialAccountMeta | CoordinatorAccountMeta {
  const coordMeta = getCoordinatorAccountMeta(method);
  if (coordMeta) return coordMeta;
  return getFinancialAccountMeta(method);
}

export function getPaymentMethodLabel(method?: string | null): string {
  const coordMeta = getCoordinatorAccountMeta(method);
  if (coordMeta) return coordMeta.label;
  return getFinancialAccountMeta(method).label;
}

export function getTransactionPaymentMethodLabel(
  tx: Pick<KasTransaction, 'paymentMethod' | 'notes'>
): 'Transfer' | 'Tunai' {
  const rawMethod = String(tx.paymentMethod || '').trim().toLowerCase();
  if (rawMethod === 'transfer' || rawMethod === 'bank') {
    return 'Transfer';
  }
  if (rawMethod === 'tunai' || rawMethod === 'cash') {
    return 'Tunai';
  }
  const rawNotes = String(tx.notes || '').toLowerCase();
  if (
    rawNotes.includes('metode: transfer') ||
    rawNotes.includes('via rekening bank')
  ) {
    return 'Transfer';
  }
  return 'Tunai';
}

export type PaymentChannel = 'tunai' | 'transfer';

export interface SingleTransferDetails {
  fromAccount: TransferAccountId;
  toAccount: TransferAccountId;
  fromChannel: PaymentChannel;
  toChannel: PaymentChannel;
  fromType: 'income' | 'expense';
  toType: 'income' | 'expense';
  fromDelta: number;
  toDelta: number;
}

export function getTransactionPaymentChannel(
  tx: Pick<KasTransaction, 'paymentMethod' | 'notes'>
): PaymentChannel {
  return getTransactionPaymentMethodLabel(tx) === 'Transfer' ? 'transfer' : 'tunai';
}

export function getSingleTransferDetails(
  tx: Pick<
    KasTransaction,
    | 'amount'
    | 'paymentMethod'
    | 'notes'
    | 'transferFromAccount'
    | 'transferToAccount'
    | 'transferFromChannel'
    | 'transferToChannel'
  >
): SingleTransferDetails | null {
  if (!tx.transferFromAccount || !tx.transferToAccount) return null;
  const fromAccount = normalizeTransferAccount(tx.transferFromAccount);
  const toAccount = normalizeTransferAccount(tx.transferToAccount);
  const fallbackChannel = getTransactionPaymentChannel(tx);
  const fromChannel: PaymentChannel = tx.transferFromChannel || fallbackChannel;
  const toChannel: PaymentChannel = tx.transferToChannel || fromChannel;
  const amt = Math.max(0, Number(tx.amount) || 0);
  const specs = getTransferLegSpecs(fromAccount, toAccount, amt, {
    fromChannel: fromAccount === 'keu_rt' ? fromChannel : undefined,
    toChannel: toAccount === 'keu_rt' ? toChannel : undefined,
  });
  return {
    fromAccount,
    toAccount,
    fromChannel,
    toChannel,
    fromType: specs.fromType,
    toType: specs.toType,
    fromDelta: specs.fromDelta,
    toDelta: specs.toDelta,
  };
}

export function getTransactionMethodDisplayLabel(
  tx: Pick<
    KasTransaction,
    | 'amount'
    | 'paymentMethod'
    | 'notes'
    | 'transferFromAccount'
    | 'transferToAccount'
    | 'transferFromChannel'
    | 'transferToChannel'
  >
): string {
  const single = getSingleTransferDetails(tx);
  if (single) {
    if (single.fromChannel !== single.toChannel) {
      return single.fromChannel === 'transfer' ? 'Bank → Tunai' : 'Tunai → Bank';
    }
    return single.fromChannel === 'transfer' ? 'Transfer' : 'Tunai';
  }
  return getTransactionPaymentMethodLabel(tx);
}

export interface AccountMethodBalanceBreakdown {
  accountId: TransferAccountId;
  accountLabel: string;
  accountKind: FinancialAccountKind | 'coordinator';
  totalBalance: number;
  tunaiBalance: number;
  transferBalance: number;
}

export function getAccountMethodBalanceBreakdown(
  transactions: KasTransaction[],
  accountId: TransferAccountId,
  options?: {
    excludeTxIds?: string[];
    accountsOverride?: FinancialAccountRecord[];
    activitiesOverride?: ActivityRecord[];
  }
): AccountMethodBalanceBreakdown {
  if (options?.accountsOverride || options?.activitiesOverride) {
    syncDynamicAccountsRegistry(options.accountsOverride, options.activitiesOverride);
  }
  const normalizedTarget = normalizeTransferAccount(accountId);
  const meta = getTransferAccountMeta(normalizedTarget);
  const excludeSet = options?.excludeTxIds?.length ? new Set(options.excludeTxIds) : null;

  let totalBalance = 0;
  let tunaiBalance = 0;
  let transferBalance = 0;

  for (const tx of transactions) {
    if (tx.status !== 'approved' && tx.status !== 'kurang_bayar') continue;
    if (excludeSet && excludeSet.has(tx.id)) continue;

    const singleTransfer = getSingleTransferDetails(tx);
    if (singleTransfer) {
      if (singleTransfer.fromAccount === normalizedTarget) {
        totalBalance += singleTransfer.fromDelta;
        if (singleTransfer.fromChannel === 'transfer') {
          transferBalance += singleTransfer.fromDelta;
        } else {
          tunaiBalance += singleTransfer.fromDelta;
        }
      }
      if (singleTransfer.toAccount === normalizedTarget) {
        totalBalance += singleTransfer.toDelta;
        if (singleTransfer.toChannel === 'transfer') {
          transferBalance += singleTransfer.toDelta;
        } else {
          tunaiBalance += singleTransfer.toDelta;
        }
      }
      continue;
    }

    if (normalizeTransferAccount(tx.paymentMethod) !== normalizedTarget) continue;
    const amt = Math.max(0, Number(tx.amount) || 0);
    const delta = getAccountBalanceDelta(normalizedTarget, tx.type, amt, {
      category: tx.category,
      isOpeningBalance: isOpeningBalanceTransaction(tx),
    });
    totalBalance += delta;
    if (getTransactionPaymentChannel(tx) === 'transfer') {
      transferBalance += delta;
    } else {
      tunaiBalance += delta;
    }
  }

  return {
    accountId: normalizedTarget,
    accountLabel: meta.label,
    accountKind: meta.kind,
    totalBalance,
    tunaiBalance,
    transferBalance,
  };
}

export interface AccountRunningMethodBalance {
  accountId: TransferAccountId;
  tunaiAfter: number;
  transferAfter: number;
  totalAfter: number;
  tunaiDelta: number;
  transferDelta: number;
  totalDelta: number;
}

export function computeAccountRunningMethodBalances(
  transactions: KasTransaction[],
  accountId: TransferAccountId,
  options?: {
    accountsOverride?: FinancialAccountRecord[];
    activitiesOverride?: ActivityRecord[];
  }
): Map<string, AccountRunningMethodBalance> {
  if (options?.accountsOverride || options?.activitiesOverride) {
    syncDynamicAccountsRegistry(options.accountsOverride, options.activitiesOverride);
  }
  const normalizedTarget = normalizeTransferAccount(accountId);
  const result = new Map<string, AccountRunningMethodBalance>();

  let runningTunai = 0;
  let runningTransfer = 0;

  // `transactions` is ordered newest-first; walk oldest-to-newest so each row matches visual ledger order.
  for (let i = transactions.length - 1; i >= 0; i -= 1) {
    const tx = transactions[i];
    if (tx.status !== 'approved' && tx.status !== 'kurang_bayar') continue;

    let affected = false;
    let tunaiDelta = 0;
    let transferDelta = 0;

    const singleTransfer = getSingleTransferDetails(tx);
    if (singleTransfer) {
      if (singleTransfer.fromAccount === normalizedTarget) {
        affected = true;
        if (singleTransfer.fromChannel === 'transfer') {
          transferDelta += singleTransfer.fromDelta;
        } else {
          tunaiDelta += singleTransfer.fromDelta;
        }
      }
      if (singleTransfer.toAccount === normalizedTarget) {
        affected = true;
        if (singleTransfer.toChannel === 'transfer') {
          transferDelta += singleTransfer.toDelta;
        } else {
          tunaiDelta += singleTransfer.toDelta;
        }
      }
    } else if (normalizeTransferAccount(tx.paymentMethod) === normalizedTarget) {
      affected = true;
      const amt = Math.max(0, Number(tx.amount) || 0);
      const delta = getAccountBalanceDelta(normalizedTarget, tx.type, amt, {
        category: tx.category,
        isOpeningBalance: isOpeningBalanceTransaction(tx),
      });
      if (getTransactionPaymentChannel(tx) === 'transfer') {
        transferDelta += delta;
      } else {
        tunaiDelta += delta;
      }
    }

    if (!affected) continue;

    runningTunai += tunaiDelta;
    runningTransfer += transferDelta;

    result.set(tx.id, {
      accountId: normalizedTarget,
      tunaiAfter: runningTunai,
      transferAfter: runningTransfer,
      totalAfter: runningTunai + runningTransfer,
      tunaiDelta,
      transferDelta,
      totalDelta: tunaiDelta + transferDelta,
    });
  }

  return result;
}

export interface SourceBalanceCheckResult {
  sufficient: boolean;
  enforced: boolean;
  perMethodEnforced: boolean;
  accountId: TransferAccountId;
  accountLabel: string;
  channel: PaymentChannel;
  channelLabel: 'Tunai' | 'Transfer';
  availableMethodBalance: number;
  availableTotalBalance: number;
  requiredAmount: number;
  shortfall: number;
  errorMessage: string | null;
}

export function validateSourceAccountBalance(params: {
  transactions: KasTransaction[];
  sourceAccountId: TransferAccountId;
  channel: PaymentChannel;
  amount: number;
  excludeTxIds?: string[];
  enforceForDelta?: 'negative' | 'none';
  accountsOverride?: FinancialAccountRecord[];
  activitiesOverride?: ActivityRecord[];
}): SourceBalanceCheckResult {
  const requiredAmount = Math.max(0, Math.round(Number(params.amount) || 0));
  const breakdown = getAccountMethodBalanceBreakdown(
    params.transactions,
    params.sourceAccountId,
    {
      excludeTxIds: params.excludeTxIds,
      accountsOverride: params.accountsOverride,
      activitiesOverride: params.activitiesOverride,
    }
  );
  const channelLabel: 'Tunai' | 'Transfer' = params.channel === 'transfer' ? 'Transfer' : 'Tunai';
  const availableMethodBalance =
    params.channel === 'transfer' ? breakdown.transferBalance : breakdown.tunaiBalance;
  const availableTotalBalance = breakdown.totalBalance;

  const isLiquidOrActivity =
    breakdown.accountKind === 'asset' || breakdown.accountKind === 'coordinator';
  const isDeltaReducing = params.enforceForDelta !== 'none';
  const perMethodEnforced = isLiquidOrActivity && isDeltaReducing;
  const enforced = perMethodEnforced || (params.enforceForDelta === 'negative' && breakdown.accountKind === 'receivable');

  if (!enforced || requiredAmount <= 0) {
    return {
      sufficient: true,
      enforced,
      perMethodEnforced,
      accountId: breakdown.accountId,
      accountLabel: breakdown.accountLabel,
      channel: params.channel,
      channelLabel,
      availableMethodBalance,
      availableTotalBalance,
      requiredAmount,
      shortfall: 0,
      errorMessage: null,
    };
  }

  if (perMethodEnforced) {
    if (availableMethodBalance < requiredAmount) {
      const shortfall = requiredAmount - availableMethodBalance;
      return {
        sufficient: false,
        enforced: true,
        perMethodEnforced: true,
        accountId: breakdown.accountId,
        accountLabel: breakdown.accountLabel,
        channel: params.channel,
        channelLabel,
        availableMethodBalance,
        availableTotalBalance,
        requiredAmount,
        shortfall,
        errorMessage: `Saldo ${breakdown.accountLabel} (${channelLabel}) tidak mencukupi. Tersedia ${formatRupiah(
          availableMethodBalance
        )}, dibutuhkan ${formatRupiah(requiredAmount)} (kurang ${formatRupiah(shortfall)}).`,
      };
    }
    if (availableTotalBalance < requiredAmount) {
      const shortfall = requiredAmount - availableTotalBalance;
      return {
        sufficient: false,
        enforced: true,
        perMethodEnforced: true,
        accountId: breakdown.accountId,
        accountLabel: breakdown.accountLabel,
        channel: params.channel,
        channelLabel,
        availableMethodBalance,
        availableTotalBalance,
        requiredAmount,
        shortfall,
        errorMessage: `Total saldo ${breakdown.accountLabel} tidak mencukupi. Tersedia ${formatRupiah(
          availableTotalBalance
        )}, dibutuhkan ${formatRupiah(requiredAmount)} (kurang ${formatRupiah(shortfall)}).`,
      };
    }
  } else if (availableTotalBalance < requiredAmount) {
    const shortfall = requiredAmount - availableTotalBalance;
    return {
      sufficient: false,
      enforced: true,
      perMethodEnforced: false,
      accountId: breakdown.accountId,
      accountLabel: breakdown.accountLabel,
      channel: params.channel,
      channelLabel,
      availableMethodBalance,
      availableTotalBalance,
      requiredAmount,
      shortfall,
      errorMessage: `Saldo ${breakdown.accountLabel} tidak mencukupi. Tersedia ${formatRupiah(
        availableTotalBalance
      )}, dibutuhkan ${formatRupiah(requiredAmount)} (kurang ${formatRupiah(shortfall)}).`,
    };
  }

  return {
    sufficient: true,
    enforced,
    perMethodEnforced,
    accountId: breakdown.accountId,
    accountLabel: breakdown.accountLabel,
    channel: params.channel,
    channelLabel,
    availableMethodBalance,
    availableTotalBalance,
    requiredAmount,
    shortfall: 0,
    errorMessage: null,
  };
}

export function validateTransferDestinationBalance(params: {
  transactions: KasTransaction[];
  destinationAccountId: TransferAccountId;
  amount: number;
  excludeTxIds?: string[];
  accountsOverride?: FinancialAccountRecord[];
  activitiesOverride?: ActivityRecord[];
}): {
  valid: boolean;
  enforced: boolean;
  availableBalance: number;
  requiredAmount: number;
  excessAmount: number;
  errorMessage: string | null;
} {
  const requiredAmount = Math.max(0, Math.round(Number(params.amount) || 0));
  const breakdown = getAccountMethodBalanceBreakdown(
    params.transactions,
    params.destinationAccountId,
    {
      excludeTxIds: params.excludeTxIds,
      accountsOverride: params.accountsOverride,
      activitiesOverride: params.activitiesOverride,
    }
  );
  const enforced = breakdown.accountKind === 'liability' || breakdown.accountKind === 'credit';
  if (!enforced || requiredAmount <= 0) {
    return {
      valid: true,
      enforced,
      availableBalance: breakdown.totalBalance,
      requiredAmount,
      excessAmount: 0,
      errorMessage: null,
    };
  }
  const availableBalance = Math.max(0, breakdown.totalBalance);
  if (requiredAmount > availableBalance) {
    const excessAmount = requiredAmount - availableBalance;
    return {
      valid: false,
      enforced: true,
      availableBalance,
      requiredAmount,
      excessAmount,
      errorMessage:
        availableBalance <= 0
          ? `Tidak ada Sisa Hutang pada akun ${breakdown.accountLabel} yang perlu dilunasi.`
          : `Nominal pelunasan (${formatRupiah(requiredAmount)}) melebihi Sisa Hutang ${breakdown.accountLabel} (${formatRupiah(availableBalance)}).`,
    };
  }
  return {
    valid: true,
    enforced: true,
    availableBalance,
    requiredAmount,
    excessAmount: 0,
    errorMessage: null,
  };
}

export function getDefaultCategoryForAccount(
  account: TransferAccountId,
  type: 'income' | 'expense'
): TransactionCategory {
  const coordId = normalizeCoordinatorAccountId(account);
  if (coordId) {
    if (type === 'income') {
      const matchedAct = dynamicActivitiesList.find((a) => a.accountId === coordId);
      return (matchedAct?.categoryId as TransactionCategory) || 'pendapatan_lainnya';
    }
    return 'kegiatan_biaya_pelaksanaan';
  }
  const meta = getFinancialAccountMeta(account);
  if (meta.kind === 'receivable') {
    return type === 'income' ? 'pengembalian_pinjaman_terima' : 'biaya_operasional';
  }
  if (meta.kind === 'liability') {
    return type === 'income' ? 'pendapatan_lainnya' : 'biaya_operasional';
  }
  if (meta.kind === 'credit') {
    return type === 'income' ? 'pendapatan_lainnya' : 'biaya_operasional';
  }
  return type === 'income' ? 'iuran_rt' : 'biaya_operasional';
}

export interface FinancialAccountSummary {
  meta: FinancialAccountMeta;
  income: number;
  expense: number;
  balance: number;
  openingBalance: number;
  txCount: number;
}

export interface CoordinatorAccountSummary {
  meta: CoordinatorAccountMeta;
  income: number;
  expense: number;
  balance: number;
  openingBalance: number;
  txCount: number;
}

export function getOpeningBalanceRecordId(
  accountId: TransferAccountId,
  channel?: 'tunai' | 'transfer'
): string {
  if (accountId === 'keu_rt' && channel) {
    return channel === 'transfer' ? 'saldo_awal_keu_rt_bank' : 'saldo_awal_keu_rt_tunai';
  }
  return `saldo_awal_${accountId}`;
}

export function isOpeningBalanceCategory(category?: string | null): boolean {
  return category === 'saldo_awal';
}

export function isOpeningBalanceTransaction(
  tx: Pick<KasTransaction, 'id' | 'category'>
): boolean {
  return tx.category === 'saldo_awal' || tx.id.startsWith('saldo_awal_');
}

export function computeFinancialAccountSummaries(
  transactions: KasTransaction[],
  accountsOverride?: FinancialAccountRecord[],
  activitiesOverride?: ActivityRecord[]
): {
  accounts: FinancialAccountSummary[];
  byId: Record<FinancialAccountId, FinancialAccountSummary>;
  coordinatorAccounts: CoordinatorAccountSummary[];
  coordinatorById: Record<CoordinatorAccountId, CoordinatorAccountSummary>;
  coordinatorBalances: Record<CoordinatorAccountId, number>;
  allById: Record<string, FinancialAccountSummary | CoordinatorAccountSummary>;
  totalCoordinatorBalance: number;
  hasCoordinatorActivity: boolean;
  liquidCashTotal: number;
  totalReceivable: number;
  totalAssets: number;
  totalLiability: number;
  hasNonCashActivity: boolean;
} {
  if (accountsOverride || activitiesOverride) {
    syncDynamicAccountsRegistry(accountsOverride, activitiesOverride);
  }

  const coreMetas = dynamicCoreAccounts;
  const coordMetas = dynamicCoordinatorAccounts;

  const totals: Record<
    string,
    { income: number; expense: number; openingBalance: number; txCount: number }
  > = {};
  for (const meta of coreMetas) {
    totals[meta.id] = { income: 0, expense: 0, openingBalance: 0, txCount: 0 };
  }

  const coordinatorTotals: Record<
    string,
    { income: number; expense: number; openingBalance: number; txCount: number }
  > = {};
  for (const meta of coordMetas) {
    coordinatorTotals[meta.id] = { income: 0, expense: 0, openingBalance: 0, txCount: 0 };
  }

  const applyAccountLeg = (
    rawAccount: TransferAccountId,
    legType: 'income' | 'expense',
    amt: number,
    isOpening: boolean,
    incrementCount: boolean,
    category?: string | null
  ) => {
    const coordId = normalizeCoordinatorAccountId(rawAccount);
    if (coordId && coordinatorTotals[coordId]) {
      if (incrementCount) coordinatorTotals[coordId].txCount += 1;
      if (legType === 'income') {
        coordinatorTotals[coordId].income += amt;
      } else {
        coordinatorTotals[coordId].expense += amt;
      }
      if (isOpening) {
        coordinatorTotals[coordId].openingBalance += legType === 'income' ? amt : -amt;
      }
      return;
    }
    const accId = normalizeFinancialAccount(rawAccount);
    if (!totals[accId]) {
      totals[accId] = { income: 0, expense: 0, openingBalance: 0, txCount: 0 };
    }
    if (incrementCount) totals[accId].txCount += 1;
    const accMeta = getFinancialAccountMeta(accId);
    const isDirectLiabilityExpense =
      accMeta.kind === 'liability' &&
      legType === 'expense' &&
      !isOpening &&
      !isInternalTransferCategory(category);
    if (legType === 'income' || isDirectLiabilityExpense) {
      totals[accId].income += amt;
    } else {
      totals[accId].expense += amt;
    }
    if (isOpening) {
      totals[accId].openingBalance += getAccountBalanceDelta(accId, legType, amt, {
        category,
        isOpeningBalance: true,
      });
    }
  };

  for (const tx of transactions) {
    if (tx.status !== 'approved' && tx.status !== 'kurang_bayar') continue;
    const amt = Math.max(0, Number(tx.amount) || 0);
    const singleTransfer = getSingleTransferDetails(tx);
    if (singleTransfer) {
      applyAccountLeg(
        singleTransfer.fromAccount,
        singleTransfer.fromType,
        amt,
        false,
        true,
        singleTransfer.fromType === 'income' ? 'pindah_buku_masuk' : 'pindah_buku_keluar'
      );
      applyAccountLeg(
        singleTransfer.toAccount,
        singleTransfer.toType,
        amt,
        false,
        singleTransfer.toAccount !== singleTransfer.fromAccount,
        singleTransfer.toType === 'income' ? 'pindah_buku_masuk' : 'pindah_buku_keluar'
      );
      continue;
    }
    applyAccountLeg(
      tx.paymentMethod,
      tx.type,
      amt,
      isOpeningBalanceTransaction(tx),
      true,
      tx.category
    );
  }

  const accounts: FinancialAccountSummary[] = coreMetas.map((meta) => {
    const stat = totals[meta.id] || { income: 0, expense: 0, openingBalance: 0, txCount: 0 };
    const balance =
      meta.kind === 'receivable' || meta.kind === 'credit'
        ? stat.expense - stat.income
        : stat.income - stat.expense;
    return {
      meta,
      income: stat.income,
      expense: stat.expense,
      balance,
      openingBalance: stat.openingBalance,
      txCount: stat.txCount,
    };
  });

  const byId = accounts.reduce(
    (acc, item) => {
      acc[item.meta.id] = item;
      return acc;
    },
    {} as Record<FinancialAccountId, FinancialAccountSummary>
  );

  const coordinatorAccounts: CoordinatorAccountSummary[] = coordMetas.map((meta) => {
    const stat = coordinatorTotals[meta.id] || {
      income: 0,
      expense: 0,
      openingBalance: 0,
      txCount: 0,
    };
    return {
      meta,
      income: stat.income,
      expense: stat.expense,
      balance: stat.income - stat.expense,
      openingBalance: stat.openingBalance,
      txCount: stat.txCount,
    };
  });

  const coordinatorById = coordinatorAccounts.reduce(
    (acc, item) => {
      acc[item.meta.id] = item;
      return acc;
    },
    {} as Record<CoordinatorAccountId, CoordinatorAccountSummary>
  );

  const coordinatorBalances: Record<CoordinatorAccountId, number> = {};
  for (const item of coordinatorAccounts) {
    coordinatorBalances[item.meta.id] = item.balance;
  }

  const allById: Record<string, FinancialAccountSummary | CoordinatorAccountSummary> = {
    ...byId,
    ...coordinatorById,
  };

  const totalCoordinatorBalance = coordinatorAccounts.reduce((sum, item) => sum + item.balance, 0);
  const hasCoordinatorActivity = coordinatorAccounts.length > 0;
  const liquidCashTotal = accounts
    .filter((a) => a.meta.kind === 'asset')
    .reduce((sum, a) => sum + a.balance, 0);
  const totalReceivable = accounts
    .filter((a) => a.meta.kind === 'receivable')
    .reduce((sum, a) => sum + a.balance, 0);
  const totalAssets = liquidCashTotal + totalReceivable;
  const totalLiability = accounts
    .filter((a) => a.meta.kind === 'liability' || a.meta.kind === 'credit')
    .reduce((sum, a) => sum + a.balance, 0);
  const hasNonCashActivity = accounts
    .filter((a) => a.meta.kind !== 'asset')
    .some((a) => a.txCount > 0);

  return {
    accounts,
    byId,
    coordinatorAccounts,
    coordinatorById,
    coordinatorBalances,
    allById,
    totalCoordinatorBalance,
    hasCoordinatorActivity,
    liquidCashTotal,
    totalReceivable,
    totalAssets,
    totalLiability,
    hasNonCashActivity,
  };
}

export function isInternalTransferCategory(category?: string | null): boolean {
  return (
    category === 'pindah_buku' ||
    category === 'pindah_buku_masuk' ||
    category === 'pindah_buku_keluar'
  );
}

export function getAccountBalanceDelta(
  account: TransferAccountId,
  txType: 'income' | 'expense',
  amount: number,
  options?: {
    category?: string | null;
    isOpeningBalance?: boolean;
  }
): number {
  const amt = Math.max(0, Number(amount) || 0);
  const meta = getTransferAccountMeta(account);
  if (meta.kind === 'receivable' || meta.kind === 'credit') {
    return txType === 'expense' ? amt : -amt;
  }
  if (meta.kind === 'liability') {
    const isDirectNonTransferExpense =
      txType === 'expense' &&
      options !== undefined &&
      !options.isOpeningBalance &&
      !isOpeningBalanceCategory(options.category) &&
      !isInternalTransferCategory(options.category);
    if (isDirectNonTransferExpense) {
      return amt;
    }
    return txType === 'income' ? amt : -amt;
  }
  return txType === 'income' ? amt : -amt;
}

export function getTransferLegSpecs(
  fromAccount: TransferAccountId,
  toAccount: TransferAccountId,
  amount: number,
  options?: {
    fromChannel?: PaymentChannel;
    toChannel?: PaymentChannel;
  }
): {
  fromType: 'income' | 'expense';
  toType: 'income' | 'expense';
  fromCategory: TransactionCategory;
  toCategory: TransactionCategory;
  fromDelta: number;
  toDelta: number;
  defaultTitle: string;
  sourceDefaultTitle: string;
  destDefaultTitle: string;
} {
  const fromMeta = getTransferAccountMeta(fromAccount);
  const toMeta = getTransferAccountMeta(toAccount);
  const fromShortLabel =
    fromAccount === 'keu_rt' && options?.fromChannel
      ? options.fromChannel === 'transfer'
        ? 'Keu. RT (Bank)'
        : 'Keu. RT (Tunai)'
      : fromMeta.shortLabel;
  const toShortLabel =
    toAccount === 'keu_rt' && options?.toChannel
      ? options.toChannel === 'transfer'
        ? 'Keu. RT (Bank)'
        : 'Keu. RT (Tunai)'
      : toMeta.shortLabel;

  // Source leg: dana/nilai keluar dari akun sumber
  const fromType: 'income' | 'expense' =
    fromMeta.kind === 'receivable' || fromMeta.kind === 'liability' ? 'income' : 'expense';
  // Destination leg: dana/nilai masuk/disalurkan ke akun tujuan
  const toType: 'income' | 'expense' =
    toMeta.kind === 'receivable' || toMeta.kind === 'liability' ? 'expense' : 'income';

  const fromCategory: TransactionCategory =
    fromType === 'income' ? 'pindah_buku_masuk' : 'pindah_buku_keluar';
  const toCategory: TransactionCategory =
    toType === 'income' ? 'pindah_buku_masuk' : 'pindah_buku_keluar';

  const fromDelta = getAccountBalanceDelta(fromAccount, fromType, amount, {
    category: fromCategory,
    isOpeningBalance: false,
  });
  const toDelta = getAccountBalanceDelta(toAccount, toType, amount, {
    category: toCategory,
    isOpeningBalance: false,
  });
  const defaultTitle =
    toMeta.kind === 'receivable'
      ? `Pemberian Pinjaman: ${fromShortLabel} → ${toShortLabel}`
      : fromMeta.kind === 'receivable'
      ? `Pengembalian Pinjaman: ${fromShortLabel} → ${toShortLabel}`
      : fromMeta.kind === 'liability'
      ? `Hutang / Talangan: ${fromShortLabel} → ${toShortLabel}`
      : toMeta.kind === 'liability'
      ? `Pelunasan Hutang: ${fromShortLabel} → ${toShortLabel}`
      : `Pindah Buku: ${fromShortLabel} → ${toShortLabel}`;
  const sourceDefaultTitle =
    fromType === 'income'
      ? `Penerimaan ${fromShortLabel} (Pindah Buku → ${toShortLabel})`
      : `Pindah Buku Keluar: ${fromShortLabel} → ${toShortLabel}`;
  const destDefaultTitle =
    toType === 'income'
      ? `Penerimaan ${toShortLabel} (Pindah Buku dari ${fromShortLabel})`
      : `Pindah Buku ke ${toShortLabel} (dari ${fromShortLabel})`;

  return {
    fromType,
    toType,
    fromCategory,
    toCategory,
    fromDelta,
    toDelta,
    defaultTitle,
    sourceDefaultTitle,
    destDefaultTitle,
  };
}

// ============================================================================
// Indonesian Custom Transaction Date (ddmmmyy) & 24-Hour Time (HH:mm) Helpers
// ============================================================================

export const INDONESIAN_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export const INDONESIAN_LONG_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

const MONTH_NAME_TO_NUMBER: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  agt: 8,
  aug: 8,
  agustus: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oct: 10,
  oktober: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  dec: 12,
  desember: 12,
  december: 12,
};

export interface ParsedCalendarDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
}

export interface ParsedTime24h {
  hours: number; // 0-23
  minutes: number; // 0-59
}

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(year, month - 1, day);
  return (
    check.getFullYear() === year &&
    check.getMonth() === month - 1 &&
    check.getDate() === day
  );
}

export function expandTwoDigitYear(yy: number, referenceYear: number = new Date().getFullYear()): number {
  const pivot = (referenceYear % 100) + 10;
  return yy <= pivot ? 2000 + yy : 1900 + yy;
}

export function formatDateDdMmmYy(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = INDONESIAN_SHORT_MONTHS[date.getMonth()] || 'Jan';
  const yy = String(date.getFullYear()).slice(-2).padStart(2, '0');
  return `${dd}${mmm}${yy}`;
}

export function formatParsedDateDdMmmYy(parsed: ParsedCalendarDate): string {
  const dd = String(parsed.day).padStart(2, '0');
  const mmm = INDONESIAN_SHORT_MONTHS[parsed.month - 1] || 'Jan';
  const yy = String(parsed.year).slice(-2).padStart(2, '0');
  return `${dd}${mmm}${yy}`;
}

export function formatParsedDateIndonesianLong(parsed: ParsedCalendarDate): string {
  const monthName = INDONESIAN_LONG_MONTHS[parsed.month - 1] || '';
  return `${parsed.day} ${monthName} ${parsed.year}`;
}

export function formatTime24h(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatParsedTime24h(parsed: ParsedTime24h): string {
  return `${String(parsed.hours).padStart(2, '0')}:${String(parsed.minutes).padStart(2, '0')}`;
}

export function parseIndonesianDateInput(raw: string): ParsedCalendarDate | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  // 1. Pure 6 digits: ddmmyy (e.g., 151262 -> 15 Desember 1962, 021226 -> 2 Desember 2026)
  if (/^\d{6}$/.test(trimmed)) {
    const day = parseInt(trimmed.slice(0, 2), 10);
    const month = parseInt(trimmed.slice(2, 4), 10);
    const yy = parseInt(trimmed.slice(4, 6), 10);
    const year = expandTwoDigitYear(yy);
    return isValidCalendarDate(year, month, day) ? { year, month, day } : null;
  }

  // 2. Pure 8 digits: ddmmyyyy (e.g., 15121962 -> 15 Desember 1962)
  if (/^\d{8}$/.test(trimmed)) {
    const day = parseInt(trimmed.slice(0, 2), 10);
    const month = parseInt(trimmed.slice(2, 4), 10);
    const year = parseInt(trimmed.slice(4, 8), 10);
    return isValidCalendarDate(year, month, day) ? { year, month, day } : null;
  }

  // 3. Text month format: ddmmmyy, dd mmm yy, dd-mmm-yyyy, etc. (e.g., 15Des62, 15 Des 1962)
  const textMatch = trimmed.match(/^(\d{1,2})[\s\-/.]*([a-zA-Z]{3,9})[\s\-/.]*(\d{2}|\d{4})$/);
  if (textMatch) {
    const day = parseInt(textMatch[1], 10);
    const month = MONTH_NAME_TO_NUMBER[textMatch[2].toLowerCase()];
    const rawYear = textMatch[3];
    const year =
      rawYear.length === 2 ? expandTwoDigitYear(parseInt(rawYear, 10)) : parseInt(rawYear, 10);
    if (month && isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
    return null;
  }

  // 4. ISO format: yyyy-mm-dd
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10);
    const day = parseInt(isoMatch[3], 10);
    return isValidCalendarDate(year, month, day) ? { year, month, day } : null;
  }

  // 5. Separated numeric format: dd/mm/yy, dd-mm-yy, dd.mm.yyyy
  const sepMatch = trimmed.match(/^(\d{1,2})[\s\-/.]+(\d{1,2})[\s\-/.]+(\d{2}|\d{4})$/);
  if (sepMatch) {
    const day = parseInt(sepMatch[1], 10);
    const month = parseInt(sepMatch[2], 10);
    const rawYear = sepMatch[3];
    const year =
      rawYear.length === 2 ? expandTwoDigitYear(parseInt(rawYear, 10)) : parseInt(rawYear, 10);
    return isValidCalendarDate(year, month, day) ? { year, month, day } : null;
  }

  return null;
}

export function parseTime24hInput(raw: string): ParsedTime24h | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;

  // 1. Pure 4 digits: HHmm (e.g., 2130 -> 21:30)
  if (/^\d{4}$/.test(trimmed)) {
    const hours = parseInt(trimmed.slice(0, 2), 10);
    const minutes = parseInt(trimmed.slice(2, 4), 10);
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      return { hours, minutes };
    }
    return null;
  }

  // 2. Pure 3 digits: Hmm (e.g., 930 -> 09:30)
  if (/^\d{3}$/.test(trimmed)) {
    const hours = parseInt(trimmed.slice(0, 1), 10);
    const minutes = parseInt(trimmed.slice(1, 3), 10);
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      return { hours, minutes };
    }
    return null;
  }

  // 3. Colon or dot separated: HH:mm, H:mm, HH.mm
  const sepMatch = trimmed.match(/^(\d{1,2})[:.](\d{1,2})$/);
  if (sepMatch) {
    const hours = parseInt(sepMatch[1], 10);
    const minutes = parseInt(sepMatch[2], 10);
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      return { hours, minutes };
    }
    return null;
  }

  return null;
}

export function combineIndonesianDateTimeToIso(
  date: ParsedCalendarDate,
  time: ParsedTime24h
): string {
  const local = new Date(date.year, date.month - 1, date.day, time.hours, time.minutes, 0, 0);
  return local.toISOString();
}