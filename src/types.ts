export type ResidentStatus = 'tetap' | 'kontrak' | 'pengurus' | 'non_partisipan';
export type LoginRole = 'warga' | 'pengurus' | 'koordinator';
export type VerificationStatus = 'verified' | 'pending' | 'rejected';
export type PengurusPosition =
  | 'ketua_rt'
  | 'sekretaris'
  | 'bendahara'
  | 'pengurus_lain'
  | (string & {});
export type RbacPermission =
  | 'manage_residents'
  | 'manage_announcements'
  | 'manage_kas'
  | 'manage_reports'
  | 'manage_emergencies'
  | 'manage_settings';
export type FamilyStatus = 'umum' | 'khusus' | 'non_partisipan';
export type TransactionType = 'income' | 'expense';
export type TransactionCategory =
  // PENERIMAAN
  | 'iuran_rt'
  | 'bunga_bank_terima'
  | 'pinjaman_ke_pihak_lain'
  | 'pengembalian_pinjaman_terima'
  | 'pendapatan_lainnya'
  // PENGELUARAN - RUTIN
  | 'biaya_operasional'
  | 'biaya_bank_pajak_denda'
  | 'gaji_thr'
  | 'sampah'
  | 'konsumsi'
  | 'listrik_pdam_internet'
  | 'alat_tulis_fotocopy'
  | 'iuran_rw'
  | 'fogging'
  | 'inventaris'
  | 'pengeluaran_hutang'
  | 'bayar_hutang'
  // PENGELUARAN - KEGIATAN/INSIDENTIL
  | 'kegiatan_biaya_pelaksanaan'
  | 'kegiatan_biaya_bahan'
  | 'kegiatan_biaya_alat'
  | 'kegiatan_transport'
  | 'kegiatan_upah_honor'
  | 'kegiatan_administrasi'
  | 'kegiatan_atk_laporan'
  // Internal / Akun Keuangan
  | 'pindah_buku'
  | 'pindah_buku_masuk'
  | 'pindah_buku_keluar'
  | 'saldo_awal'
  // Legacy / kompatibilitas transaksi lama
  | 'iuran_17an_rt'
  | 'iuran_17an_rw'
  | 'iuran_pkk'
  | 'arisan'
  | 'lain_lain'
  | 'bantuan_pemerintah'
  | 'sumbangan_donasi'
  | 'hasil_usaha_kemitraan'
  | 'pdl_bunga_bank'
  | 'kebersihan_lingkungan'
  | 'keamanan_ketertiban'
  | 'pdam'
  | 'listrik'
  | 'internet'
  | 'pengeluaran_iuran_17an_rw'
  | 'perbaikan_joglo'
  | 'pemeliharaan_taman'
  | 'pemeliharaan_taman_toga'
  | 'perbaikan_balai_rt'
  | 'panitia_dasolin'
  | 'panitia_17an_rt'
  | 'panitia_17an_rw'
  | 'panitia_pkk'
  | 'panitia_arisan'
  | 'pelunasan_piutang'
  | 'penerimaan_hutang'
  | 'pembayaran_kartu_kredit'
  | 'setoran_kas_akun'
  | 'pemberian_pinjaman'
  | 'pembayaran_hutang'
  | 'belanja_kartu_kredit'
  | 'tarik_transfer_akun'
  | 'iuran_bulanan'
  | 'donasi'
  | 'kebersihan'
  | 'keamanan'
  | 'sosial'
  | 'perbaikan'
  | 'lainnya'
  | (string & {});

export interface TransactionCategoryRecord {
  id: string;
  type: TransactionType;
  groupLabel: string;
  label: string;
  description?: string;
  showInResidentForm: boolean;
  active: boolean;
  sortOrder: number;
  updatedAt?: string;
}
export type FinancialAccountKind = 'asset' | 'receivable' | 'liability' | 'credit' | 'coordinator';

export interface FinancialAccountRecord {
  id: string;
  label: string;
  kind: FinancialAccountKind;
  isSystemDefault?: boolean;
  activityId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ActivityRecord {
  id: string;
  name: string;
  accountId: string;
  accountLabel: string;
  categoryId: string;
  categoryLabel: string;
  positionId: string;
  positionLabel: string;
  createdAt?: string;
  updatedAt?: string;
}

export type FinancialAccountId = 'keu_rt' | 'pinjaman' | (string & {});
export type CoordinatorAccountId = string;
export type TransferAccountId = FinancialAccountId | CoordinatorAccountId;
export type PaymentMethod = 'transfer' | 'tunai' | TransferAccountId;
export type TransactionStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'kurang_bayar'
  | 'cancelled';
export type TransactionRevisionTag = 'edited' | 'cancelled' | 'resubmitted';
export type AnnouncementCategory = 'penting' | 'keuangan' | 'kegiatan' | 'keamanan' | 'kesehatan';
export type EmergencyType = 'medis' | 'keamanan' | 'kebakaran' | 'bencana';
export type EmergencyStatus = 'active' | 'responding' | 'resolved';
export type NotificationType =
  | 'payment_approved'
  | 'payment_rejected'
  | 'payment_reminder'
  | 'emergency'
  | 'announcement';

export type AppTab = 'beranda' | 'kas' | 'laporan' | 'pengumuman';

export interface AdminRoleRecord {
  uid: string;
  email: string;
  name: string;
  role: 'admin' | PengurusPosition;
  permissions?: RbacPermission[];
  registryId?: string;
  createdAt?: unknown;
}

export interface RbacContext {
  isPengurus: boolean;
  isKoordinator: boolean;
  isFullAdmin: boolean;
  position: PengurusPosition | 'warga';
  positionLabel: string;
  permissions: RbacPermission[];
  canManageResidents: boolean;
  canManageAnnouncements: boolean;
  canManageKas: boolean;
  canManageKasIncomeAndVerify: boolean;
  canManageKasExpenseOnly: boolean;
  canManageFinanceConfig: boolean;
  assignedCoordinatorAccount: CoordinatorAccountId | null;
  canManageReports: boolean;
  canManageEmergencies: boolean;
  canManageSettings: boolean;
}

export interface CustomTariffRule {
  amount: number;
  effectiveFrom: string; // 'YYYY-MM'
  effectiveTo?: string;  // optional 'YYYY-MM' (inclusive); omitted = seterusnya
  reason?: string;
}

export interface ResidentPublic {
  uid: string;
  username?: string;
  accountRole?: LoginRole;
  pengurusPosition?: PengurusPosition;
  permissions?: RbacPermission[];
  registryId?: string;
  displayName: string;
  houseBlock: string;
  residentStatus: ResidentStatus;
  familyStatus?: FamilyStatus;
  familyStatusLog?: string[];
  customTariff?: CustomTariffRule;
  lastPaidMonth?: string;
  verificationStatus?: VerificationStatus;
  elderlyMode: boolean;
  communityId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResidentRegistryEntry {
  registryId: string;
  fullName: string;
  houseBlock: string;
  role: LoginRole;
  pengurusPosition?: PengurusPosition;
  permissions?: RbacPermission[];
  residentStatus: ResidentStatus;
  familyStatus: FamilyStatus;
  customTariff?: CustomTariffRule;
  verificationStatus?: VerificationStatus;
  claimedUid: string;
  claimedUsername?: string;
  communityId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerifiedDatabaseCheckResult {
  found: boolean;
  verified: boolean;
  verificationStatus?: VerificationStatus;
  role?: LoginRole;
  pengurusPosition?: PengurusPosition;
  fullName?: string;
  houseBlock?: string;
  claimed?: boolean;
  claimedUsername?: string;
  message: string;
}

export interface UserAccountLookup {
  uid: string;
  username: string;
  role: LoginRole;
  registryId: string;
  passwordHash?: string;
  createdAt?: unknown;
}

export interface AppUserSession {
  uid: string;
  email: string;
  displayName: string;
  username?: string;
  role: LoginRole;
}

export interface SheetDbInfo {
  mode: 'webapp' | 'oauth';
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  webAppUrl?: string;
  lastSyncedAtIso?: string;
}

export interface SheetConnection {
  mode: 'webapp' | 'oauth';
  spreadsheetId: string;
  webAppUrl?: string;
  accessToken?: string;
}

export interface PrivateProfileData {
  phone: string;
  nikMasked: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
}

export interface PrivateHealthData {
  bloodType: string;
  allergies: string;
  chronicConditions: string;
  medications: string;
  insuranceProvider: string;
  shareInEmergency: boolean;
}

export interface PrivateDataRecord {
  id: string;
  uid: string;
  docType: 'profile' | 'health';
  encryptedPayload: string;
  encryptionAlg: string;
  shareInEmergency?: boolean;
  emergencySummary?: string;
  updatedAt?: string;
}

export interface KasTransaction {
  id: string;
  type: TransactionType;
  category: TransactionCategory;
  title: string;
  amount: number;
  billingMonth: string;
  residentUid: string;
  residentName: string;
  houseBlock: string;
  familyStatus?: FamilyStatus;
  paymentMethod: PaymentMethod;
  proofImageData?: string;
  status: TransactionStatus;
  rejectionReason?: string;
  verifiedBy?: string;
  notes?: string;
  communityId: string;
  createdByUid?: string;
  revisionTag?: TransactionRevisionTag;
  resubmittedFromId?: string;
  transferFromAccount?: TransferAccountId;
  transferToAccount?: TransferAccountId;
  transferFromChannel?: 'tunai' | 'transfer';
  transferToChannel?: 'tunai' | 'transfer';
  transferSourceTxId?: string;
  transferSourceTxIds?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
  isOfflinePending?: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  priority: 'normal' | 'urgent';
  authorUid: string;
  authorName: string;
  communityId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EmergencyAlert {
  id: string;
  reporterUid: string;
  reporterName: string;
  houseBlock: string;
  emergencyType: EmergencyType;
  description?: string;
  locationText?: string;
  medicalSummary?: string;
  emergencyContact?: string;
  status: EmergencyStatus;
  responderName?: string;
  communityId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isOfflinePending?: boolean;
}

export interface UserNotification {
  id: string;
  targetUid: string;
  senderUid: string;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  relatedId?: string;
  createdAt?: unknown;
}

export interface RtSettings {
  rtName: string;
  rwName: string;
  kelurahan: string;
  monthlyDuesAmount: number;
  dueDayOfMonth: number;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  emergencyPhoneRT?: string;
  emergencyPhoneMedical?: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface BannerSlide {
  id: string;
  title: string;
  subtitle: string;
  imageData: string;
  sortOrder: number;
  uploadedBy: string;
  communityId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
