import type {
  ActivityRecord,
  AdminRoleRecord,
  CoordinatorAccountId,
  KasTransaction,
  LoginRole,
  PengurusPosition,
  RbacContext,
  RbacPermission,
  ResidentPublic,
  ResidentStatus,
} from '../types';
import { normalizeTransferAccount, slugifyIdentifier } from './format';

export const ALL_RBAC_PERMISSIONS: RbacPermission[] = [
  'manage_residents',
  'manage_announcements',
  'manage_kas',
  'manage_reports',
  'manage_emergencies',
  'manage_settings',
];

export const PENGURUS_RT_POSITION_OPTIONS: PengurusPosition[] = [
  'ketua_rt',
  'sekretaris',
  'bendahara',
  'pengurus_lain',
];

export const RESIDENT_STATUS_LABELS: Record<ResidentStatus, string> = {
  tetap: 'Warga Tetap',
  kontrak: 'Warga Kontrak',
  pengurus: 'Pengurus RT',
  non_partisipan: 'Non-Partisipan',
};

export const LOGIN_ROLE_LABELS: Record<LoginRole, string> = {
  warga: 'Warga',
  pengurus: 'Pengurus RT',
  koordinator: 'Koordinator',
};

export function getLoginRoleLabel(role?: LoginRole | string | null): string {
  if (role === 'pengurus') return LOGIN_ROLE_LABELS.pengurus;
  if (role === 'koordinator') return LOGIN_ROLE_LABELS.koordinator;
  return LOGIN_ROLE_LABELS.warga;
}

export const CORE_PENGURUS_POSITION_LABELS: Record<string, string> = {
  ketua_rt: 'Ketua RT',
  sekretaris: 'Sekretaris',
  bendahara: 'Bendahara',
  pengurus_lain: 'Pengurus Lain',
};

export const CORE_PENGURUS_POSITION_DESCRIPTIONS: Record<string, string> = {
  ketua_rt: 'Akses administrator penuh (kas, warga, pengumuman, darurat, pengaturan & hak akses).',
  sekretaris: 'Akses administrasi lingkungan, pengumuman, slideshow kegiatan & pengelolaan data warga.',
  bendahara:
    'Akses pengelolaan kas RT, saldo awal, akun keuangan & kegiatan, verifikasi iuran bulanan, dan laporan keuangan.',
  pengurus_lain: 'Akses terbatas sesuai kewenangan spesifik yang diberikan oleh Ketua RT.',
};

export interface CoordinatorActivityMeta {
  activityId: string;
  position: PengurusPosition;
  activityName: string;
  accountId: CoordinatorAccountId;
  accountLabel: string;
  koordLabel: string;
  categoryId: string;
  relatedCategoryIds: string[];
  keywords: string[];
}

// Dynamic registries synced from ActivityRecord[]
let dynamicActivities: ActivityRecord[] = [];
let dynamicCoordPositionToAccount = new Map<string, CoordinatorAccountId>();
let dynamicCoordActivityMetaByAccount = new Map<string, CoordinatorActivityMeta>();
let dynamicPositionLabels: Record<string, string> = { ...CORE_PENGURUS_POSITION_LABELS };
let dynamicPositionDescriptions: Record<string, string> = { ...CORE_PENGURUS_POSITION_DESCRIPTIONS };

// Mutable live-synced exports for compatibility
export const PENGURUS_POSITION_LABELS: Record<string, string> = {
  ...CORE_PENGURUS_POSITION_LABELS,
};
export const PENGURUS_POSITION_DESCRIPTIONS: Record<string, string> = {
  ...CORE_PENGURUS_POSITION_DESCRIPTIONS,
};
export const COORDINATOR_POSITION_OPTIONS: PengurusPosition[] = [];
export const COORDINATOR_ACTIVITY_META: Record<string, CoordinatorActivityMeta> = {};

export function syncDynamicActivitiesRbac(activities?: ActivityRecord[] | null): void {
  const safe = Array.isArray(activities)
    ? activities.filter((a) => Boolean(a && a.id && a.accountId && a.positionId))
    : [];
  dynamicActivities = safe;
  dynamicCoordPositionToAccount = new Map();
  dynamicCoordActivityMetaByAccount = new Map();
  dynamicPositionLabels = { ...CORE_PENGURUS_POSITION_LABELS };
  dynamicPositionDescriptions = { ...CORE_PENGURUS_POSITION_DESCRIPTIONS };

  // Reset mutable exports in-place
  COORDINATOR_POSITION_OPTIONS.length = 0;
  for (const key of Object.keys(COORDINATOR_ACTIVITY_META)) {
    delete COORDINATOR_ACTIVITY_META[key];
  }
  for (const key of Object.keys(PENGURUS_POSITION_LABELS)) {
    if (!Object.prototype.hasOwnProperty.call(CORE_PENGURUS_POSITION_LABELS, key)) {
      delete PENGURUS_POSITION_LABELS[key];
    }
  }
  for (const key of Object.keys(PENGURUS_POSITION_DESCRIPTIONS)) {
    if (!Object.prototype.hasOwnProperty.call(CORE_PENGURUS_POSITION_DESCRIPTIONS, key)) {
      delete PENGURUS_POSITION_DESCRIPTIONS[key];
    }
  }

  for (const act of safe) {
    const posId = act.positionId;
    const accId = act.accountId;
    const koordLabel = act.positionLabel || `Koord. ${act.name}`;
    const accLabel = act.accountLabel || `Keu. ${act.name}`;
    const slug = slugifyIdentifier(act.name);

    const meta: CoordinatorActivityMeta = {
      activityId: act.id,
      position: posId,
      activityName: act.name,
      accountId: accId,
      accountLabel: accLabel,
      koordLabel,
      categoryId: act.categoryId,
      relatedCategoryIds: Array.from(
        new Set([act.categoryId, accId, slug, `panitia_${slug}`].filter(Boolean))
      ),
      keywords: Array.from(
        new Set([act.name.toLowerCase(), accLabel.toLowerCase()].filter((v) => v.length >= 2))
      ),
    };

    COORDINATOR_POSITION_OPTIONS.push(posId);
    dynamicCoordPositionToAccount.set(posId, accId);
    dynamicCoordActivityMetaByAccount.set(accId, meta);
    COORDINATOR_ACTIVITY_META[accId] = meta;

    const desc = `Kewenangan khusus hanya pada seluruh aspek kegiatan ${act.name} (akun ${accLabel}, kategori ${act.categoryLabel}, pengeluaran & pindah buku 1 arah ke Keu. RT).`;
    dynamicPositionLabels[posId] = koordLabel;
    dynamicPositionDescriptions[posId] = desc;
    PENGURUS_POSITION_LABELS[posId] = koordLabel;
    PENGURUS_POSITION_DESCRIPTIONS[posId] = desc;
  }
}

export function getDynamicActivities(): ActivityRecord[] {
  return dynamicActivities;
}

export function getCoordinatorPositionOptions(): PengurusPosition[] {
  return dynamicActivities.map((a) => a.positionId);
}

export function getPositionLabel(position?: string | null): string {
  if (!position) return 'Pengurus RT';
  if (dynamicPositionLabels[position]) return dynamicPositionLabels[position];
  if (position.startsWith('koord_')) {
    const raw = position.slice('koord_'.length).replace(/_/g, ' ').trim();
    return raw ? `Koord. ${raw.toUpperCase()}` : 'Koordinator';
  }
  return position;
}

export function getPositionDescription(position?: string | null): string {
  if (!position) return CORE_PENGURUS_POSITION_DESCRIPTIONS.pengurus_lain;
  if (dynamicPositionDescriptions[position]) return dynamicPositionDescriptions[position];
  if (position.startsWith('koord_')) {
    const label = getPositionLabel(position);
    return `Kewenangan khusus ${label} pada akun keuangan & kategori kegiatannya.`;
  }
  return CORE_PENGURUS_POSITION_DESCRIPTIONS.pengurus_lain;
}

export function getCoordinatorActivityMeta(
  coordAccountId?: string | null
): CoordinatorActivityMeta | null {
  if (!coordAccountId) return null;
  const direct = dynamicCoordActivityMetaByAccount.get(coordAccountId);
  if (direct) return direct;
  if (coordAccountId.startsWith('keu_') && coordAccountId !== 'keu_rt') {
    const name = coordAccountId.slice(4).replace(/_/g, ' ').toUpperCase();
    return {
      activityId: `keg_${coordAccountId.slice(4)}`,
      position: `koord_${coordAccountId.slice(4)}`,
      activityName: name,
      accountId: coordAccountId,
      accountLabel: `Keu. ${name}`,
      koordLabel: `Koord. ${name}`,
      categoryId: `keg_${coordAccountId.slice(4)}`,
      relatedCategoryIds: [`keg_${coordAccountId.slice(4)}`, coordAccountId],
      keywords: [name.toLowerCase()],
    };
  }
  return null;
}

export function isCoordinatorPosition(position?: string | null): boolean {
  if (!position) return false;
  if (dynamicCoordPositionToAccount.has(position)) return true;
  if (position.startsWith('koord_')) return true;
  return false;
}

export function isCoordinatorRole(role?: string | null, position?: string | null): boolean {
  return role === 'koordinator' || isCoordinatorPosition(position);
}

export function isNonParticipantStatus(status?: string | null): boolean {
  return status === 'non_partisipan';
}

export function isDuesExemptCoordinator(
  person?: {
    pengurusPosition?: string | null;
    role?: string | null;
    accountRole?: string | null;
    residentStatus?: string | null;
  } | null
): boolean {
  if (!person) return false;
  return (
    isNonParticipantStatus(person.residentStatus) ||
    person.role === 'koordinator' ||
    person.accountRole === 'koordinator' ||
    isCoordinatorPosition(person.pengurusPosition) ||
    isCoordinatorPosition(person.role)
  );
}

export const isNonParticipantResident = isDuesExemptCoordinator;

export function getCoordinatorAccountForPosition(
  position?: string | null
): CoordinatorAccountId | null {
  if (!position) return null;
  const mapped = dynamicCoordPositionToAccount.get(position);
  if (mapped) return mapped;
  if (position.startsWith('koord_')) {
    const slug = position.slice('koord_'.length);
    return slug ? `keu_${slug}` : null;
  }
  return null;
}

export function isTransactionScopedToCoordinator(
  tx: Pick<
    KasTransaction,
    'paymentMethod' | 'category' | 'transferFromAccount' | 'transferToAccount'
  >,
  coordId: CoordinatorAccountId
): boolean {
  if (normalizeTransferAccount(tx.paymentMethod) === coordId) return true;
  if (tx.transferFromAccount && normalizeTransferAccount(tx.transferFromAccount) === coordId) {
    return true;
  }
  if (tx.transferToAccount && normalizeTransferAccount(tx.transferToAccount) === coordId) {
    return true;
  }
  const meta = getCoordinatorActivityMeta(coordId);
  if (!meta) return false;
  return meta.relatedCategoryIds.includes(String(tx.category || ''));
}

export function isCategoryAllowedForCoordinator(
  category: { id: string; label: string; groupLabel: string },
  coordId: CoordinatorAccountId
): boolean {
  const meta = getCoordinatorActivityMeta(coordId);
  if (!meta) return false;
  const groupUpper = category.groupLabel.trim().toUpperCase();
  const hay = `${category.id} ${category.label} ${category.groupLabel}`.toLowerCase();

  // Exclude categories explicitly belonging to another activity
  for (const [otherId, otherMeta] of dynamicCoordActivityMetaByAccount.entries()) {
    if (otherId === coordId) continue;
    if (otherMeta.relatedCategoryIds.includes(category.id)) return false;
    if (otherMeta.keywords.some((kw) => hay.includes(kw))) return false;
  }

  if (groupUpper === 'KEGIATAN/INSIDENTIL') return true;
  if (meta.relatedCategoryIds.includes(category.id)) return true;
  if (meta.keywords.some((kw) => hay.includes(kw))) return true;
  return false;
}

export function isPengurusPosition(value?: string | null): value is PengurusPosition {
  if (!value) return false;
  if (Object.prototype.hasOwnProperty.call(CORE_PENGURUS_POSITION_LABELS, value)) return true;
  return isCoordinatorPosition(value);
}

export const RBAC_PERMISSION_META: Array<{
  id: RbacPermission;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'manage_residents',
    label: 'Administrasi Data Warga',
    shortLabel: 'Data Warga',
    description: 'Tambah, impor, sinkronkan, dan kelola Database Warga.',
  },
  {
    id: 'manage_announcements',
    label: 'Administrasi & Pengumuman',
    shortLabel: 'Pengumuman',
    description: 'Buat/hapus pengumuman warga & kelola slideshow kegiatan.',
  },
  {
    id: 'manage_kas',
    label: 'Pengelolaan Kas & Verifikasi Iuran',
    shortLabel: 'Kelola Kas',
    description: 'Verifikasi bukti bayar warga serta catat pemasukan & pengeluaran RT.',
  },
  {
    id: 'manage_reports',
    label: 'Laporan Keuangan & Pengingat',
    shortLabel: 'Laporan',
    description: 'Kelola rekap laporan keuangan bulanan dan kirim pengingat iuran warga.',
  },
  {
    id: 'manage_emergencies',
    label: 'Respon Sinyal Darurat SOS',
    shortLabel: 'Darurat SOS',
    description: 'Tindak lanjuti dan selesaikan laporan darurat warga.',
  },
  {
    id: 'manage_settings',
    label: 'Pengaturan RT & Kewenangan RBAC',
    shortLabel: 'Admin Penuh',
    description: 'Ubah tarif iuran, rekening RT, serta atur jabatan & kewenangan pengurus.',
  },
];

export const DEFAULT_PERMISSIONS_BY_POSITION: Record<string, RbacPermission[]> = {
  ketua_rt: [...ALL_RBAC_PERMISSIONS],
  sekretaris: ['manage_residents', 'manage_announcements', 'manage_emergencies'],
  bendahara: ['manage_kas', 'manage_reports'],
  pengurus_lain: [],
};

export function normalizePengurusPermissions(
  position: PengurusPosition,
  customPermissions?: RbacPermission[]
): RbacPermission[] {
  if (position === 'ketua_rt') {
    return [...ALL_RBAC_PERMISSIONS];
  }
  if (isCoordinatorPosition(position)) {
    return ['manage_kas'];
  }
  const source =
    Array.isArray(customPermissions) && customPermissions.length > 0
      ? customPermissions
      : position === 'pengurus_lain' && Array.isArray(customPermissions)
      ? customPermissions
      : DEFAULT_PERMISSIONS_BY_POSITION[position] || [];

  const validSet = new Set<RbacPermission>(ALL_RBAC_PERMISSIONS);
  return Array.from(new Set(source.filter((p) => validSet.has(p))));
}

export function resolveUserRbac(params: {
  isBootstrappedAdmin: boolean;
  adminRecord: AdminRoleRecord | null;
  profile: ResidentPublic | null;
}): RbacContext {
  const { isBootstrappedAdmin, adminRecord, profile } = params;

  if (isBootstrappedAdmin) {
    return {
      isPengurus: true,
      isKoordinator: false,
      isFullAdmin: true,
      position: 'ketua_rt',
      positionLabel: getPositionLabel('ketua_rt'),
      permissions: [...ALL_RBAC_PERMISSIONS],
      canManageResidents: true,
      canManageAnnouncements: true,
      canManageKas: true,
      canManageKasIncomeAndVerify: true,
      canManageKasExpenseOnly: false,
      canManageFinanceConfig: true,
      assignedCoordinatorAccount: null,
      canManageReports: true,
      canManageEmergencies: true,
      canManageSettings: true,
    };
  }

  const isPrivilegedAccount = Boolean(
    adminRecord ||
      profile?.accountRole === 'pengurus' ||
      profile?.accountRole === 'koordinator' ||
      profile?.residentStatus === 'pengurus'
  );

  if (!isPrivilegedAccount) {
    return {
      isPengurus: false,
      isKoordinator: false,
      isFullAdmin: false,
      position: 'warga',
      positionLabel: 'Warga',
      permissions: [],
      canManageResidents: false,
      canManageAnnouncements: false,
      canManageKas: false,
      canManageKasIncomeAndVerify: false,
      canManageKasExpenseOnly: false,
      canManageFinanceConfig: false,
      assignedCoordinatorAccount: null,
      canManageReports: false,
      canManageEmergencies: false,
      canManageSettings: false,
    };
  }

  const firstCoordPos = getCoordinatorPositionOptions()[0] || 'pengurus_lain';
  let position: PengurusPosition =
    profile?.accountRole === 'koordinator' ? firstCoordPos : 'pengurus_lain';
  if (adminRecord?.role === 'admin' || adminRecord?.role === 'ketua_rt') {
    position = 'ketua_rt';
  } else if (isPengurusPosition(adminRecord?.role)) {
    position = adminRecord.role;
  } else if (isPengurusPosition(profile?.pengurusPosition)) {
    position = profile.pengurusPosition;
  } else if (profile?.residentStatus === 'pengurus' && !adminRecord) {
    position = 'ketua_rt';
  }

  const rawPerms =
    adminRecord?.permissions !== undefined
      ? adminRecord.permissions
      : profile?.permissions;

  const permissions = normalizePengurusPermissions(position, rawPerms);
  const permSet = new Set<RbacPermission>(permissions);
  const isFullAdmin = position === 'ketua_rt' || permSet.has('manage_settings');
  const assignedCoordinatorAccount = getCoordinatorAccountForPosition(position);
  const isKoordinator =
    !isFullAdmin &&
    (profile?.accountRole === 'koordinator' || isCoordinatorPosition(position));
  const isRestrictedKasRole = !isFullAdmin && isKoordinator;
  const canManageKas = isFullAdmin || permSet.has('manage_kas') || isKoordinator;
  const canManageKasIncomeAndVerify =
    isFullAdmin || (permSet.has('manage_kas') && !isRestrictedKasRole);
  const canManageKasExpenseOnly = canManageKas && !canManageKasIncomeAndVerify;
  // Strictly ONLY Admin (Ketua RT) and Bendahara can manage Financial Accounts, Activities, and Opening Balances
  const canManageFinanceConfig = isFullAdmin || position === 'bendahara';

  return {
    isPengurus: true,
    isKoordinator,
    isFullAdmin,
    position,
    positionLabel: getPositionLabel(position),
    permissions,
    canManageResidents: isFullAdmin || (!isKoordinator && permSet.has('manage_residents')),
    canManageAnnouncements: isFullAdmin || (!isKoordinator && permSet.has('manage_announcements')),
    canManageKas,
    canManageKasIncomeAndVerify,
    canManageKasExpenseOnly,
    canManageFinanceConfig,
    assignedCoordinatorAccount,
    canManageReports: isFullAdmin || (!isKoordinator && permSet.has('manage_reports')),
    canManageEmergencies: isFullAdmin || (!isKoordinator && permSet.has('manage_emergencies')),
    canManageSettings: isFullAdmin || (!isKoordinator && permSet.has('manage_settings')),
  };
}
