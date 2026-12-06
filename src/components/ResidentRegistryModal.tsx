import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Link2,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  ActivityRecord,
  CustomTariffRule,
  FamilyStatus,
  LoginRole,
  PengurusPosition,
  RbacPermission,
  ResidentPublic,
  ResidentRegistryEntry,
  ResidentStatus,
  SheetDbInfo,
  VerificationStatus,
} from '../types';
import {
  FAMILY_STATUS_LABELS,
  formatMonthLabel,
  formatNominalInput,
  formatRupiah,
  getCurrentYearMonth,
  getRequiredTariff,
  isCustomTariffActiveForMonth,
  parseNominalInput,
} from '../utils/format';
import {
  DEFAULT_PERMISSIONS_BY_POSITION,
  getCoordinatorAccountForPosition,
  getCoordinatorActivityMeta,
  getCoordinatorPositionOptions,
  getLoginRoleLabel,
  getPositionDescription,
  getPositionLabel,
  isCoordinatorPosition,
  isNonParticipantResident,
  isNonParticipantStatus,
  normalizePengurusPermissions,
  PENGURUS_RT_POSITION_OPTIONS,
  RBAC_PERMISSION_META,
  RESIDENT_STATUS_LABELS,
} from '../utils/rbac';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { CancelButton } from './CancelButton';
import { DownwardSelect } from './DownwardSelect';

interface ResidentRegistryModalProps {
  isOpen: boolean;
  onClose: () => void;
  canManageRbac: boolean;
  currentUserUid?: string;
  activities?: ActivityRecord[];
  registryEntries: ResidentRegistryEntry[];
  existingResidents: ResidentPublic[];
  onAddEntry: (data: {
    fullName: string;
    houseBlock: string;
    role: LoginRole;
    pengurusPosition?: PengurusPosition;
    permissions?: RbacPermission[];
    residentStatus: ResidentStatus;
    familyStatus: FamilyStatus;
    customTariff?: CustomTariffRule | null;
  }) => Promise<void>;
  onBulkImport: (
    items: Array<{
      fullName: string;
      houseBlock: string;
      role: LoginRole;
      pengurusPosition?: PengurusPosition;
      permissions?: RbacPermission[];
      residentStatus: ResidentStatus;
      familyStatus: FamilyStatus;
    }>
  ) => Promise<number>;
  onSyncExistingResidents: () => Promise<number>;
  onUpdateEntryDetails?: (
    entry: ResidentRegistryEntry,
    next: {
      fullName: string;
      houseBlock: string;
      residentStatus: ResidentStatus;
      familyStatus: FamilyStatus;
      customTariff?: CustomTariffRule | null;
    }
  ) => Promise<void>;
  onUpdateRbac: (
    entry: ResidentRegistryEntry,
    next: {
      role: LoginRole;
      pengurusPosition?: PengurusPosition;
      permissions?: RbacPermission[];
    }
  ) => Promise<void>;
  onResetClaim: (entry: ResidentRegistryEntry) => Promise<void>;
  onDeleteEntry: (entry: ResidentRegistryEntry) => Promise<void>;
  sheetInfo?: SheetDbInfo | null;
  onSetVerificationStatus?: (
    entry: ResidentRegistryEntry,
    nextStatus: VerificationStatus
  ) => Promise<void>;
}

const SHORT_PERM_LABEL = new Map(RBAC_PERMISSION_META.map((m) => [m.id, m.shortLabel]));

export const ResidentRegistryModal: React.FC<ResidentRegistryModalProps> = ({
  isOpen,
  onClose,
  canManageRbac,
  currentUserUid,
  activities = [],
  registryEntries,
  existingResidents,
  onAddEntry,
  onBulkImport,
  onSyncExistingResidents,
  onUpdateEntryDetails,
  onUpdateRbac,
  onResetClaim,
  onDeleteEntry,
  sheetInfo,
  onSetVerificationStatus,
}) => {
  useBodyScrollLock(isOpen);
  const coordinatorPositionOptions = useMemo<PengurusPosition[]>(
    () =>
      activities.length > 0
        ? activities.map((a) => a.positionId)
        : getCoordinatorPositionOptions(),
    [activities]
  );
  const allPositionOptions = useMemo<PengurusPosition[]>(
    () => [...PENGURUS_RT_POSITION_OPTIONS, ...coordinatorPositionOptions],
    [coordinatorPositionOptions]
  );
  const [fullName, setFullName] = useState('');
  const [houseBlock, setHouseBlock] = useState('');
  const [role, setRole] = useState<LoginRole>('warga');
  const [pengurusPosition, setPengurusPosition] = useState<PengurusPosition>('sekretaris');
  const [selectedPermissions, setSelectedPermissions] = useState<RbacPermission[]>(
    DEFAULT_PERMISSIONS_BY_POSITION.sekretaris
  );
  const [residentStatus, setResidentStatus] = useState<ResidentStatus>('tetap');
  const [familyStatus, setFamilyStatus] = useState<FamilyStatus>('umum');

  // Inline RBAC Editor state per row
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<LoginRole>('warga');
  const [editPosition, setEditPosition] = useState<PengurusPosition>('pengurus_lain');
  const [editPermissions, setEditPermissions] = useState<RbacPermission[]>([]);

  // Inline Resident Details Editor state per row
  const [editingDetailsId, setEditingDetailsId] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editHouseBlock, setEditHouseBlock] = useState('');
  const [editResidentStatus, setEditResidentStatus] = useState<ResidentStatus>('tetap');
  const [editFamilyStatus, setEditFamilyStatus] = useState<FamilyStatus>('umum');
  const [editCustomTariffEnabled, setEditCustomTariffEnabled] = useState(false);
  const [editCustomTariffAmount, setEditCustomTariffAmount] = useState('');
  const [editCustomTariffFrom, setEditCustomTariffFrom] = useState(getCurrentYearMonth());
  const [editCustomTariffTo, setEditCustomTariffTo] = useState('');
  const [editCustomTariffReason, setEditCustomTariffReason] = useState('');

  const [showBulkImport, setShowBulkImport] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [participantFilter, setParticipantFilter] = useState<
    'all' | 'partisipan' | 'non_partisipan'
  >('all');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...registryEntries].sort((a, b) =>
      a.houseBlock.localeCompare(b.houseBlock)
    );
    if (!q) return sorted;
    return sorted.filter((entry) => {
      const posLabel = entry.pengurusPosition
        ? getPositionLabel(entry.pengurusPosition)
        : '';
      const roleLabel = getLoginRoleLabel(entry.role);
      const statusLabel = RESIDENT_STATUS_LABELS[entry.residentStatus] || entry.residentStatus;
      const groupLabel = isNonParticipantResident(entry) ? 'non partisipan non-partisipan' : 'partisipan';
      return `${entry.fullName} ${entry.houseBlock} ${entry.role} ${roleLabel} ${posLabel} ${statusLabel} ${groupLabel} ${
        entry.claimedUsername || ''
      }`
        .toLowerCase()
        .includes(q);
    });
  }, [registryEntries, searchQuery]);

  const totalParticipantCount = useMemo(
    () => registryEntries.filter((e) => !isNonParticipantResident(e)).length,
    [registryEntries]
  );
  const totalNonParticipantCount = useMemo(
    () => registryEntries.filter((e) => isNonParticipantResident(e)).length,
    [registryEntries]
  );
  const filteredParticipants = useMemo(
    () => filteredEntries.filter((e) => !isNonParticipantResident(e)),
    [filteredEntries]
  );
  const filteredNonParticipants = useMemo(
    () => filteredEntries.filter((e) => isNonParticipantResident(e)),
    [filteredEntries]
  );

  if (!isOpen) return null;

  const claimedCount = registryEntries.filter((e) => Boolean(e.claimedUid)).length;
  const verifiedCount = registryEntries.filter(
    (e) => (e.verificationStatus || 'verified') === 'verified'
  ).length;
  const pendingCount = registryEntries.filter(
    (e) => e.verificationStatus === 'pending'
  ).length;
  const inviteLink =
    sheetInfo?.mode === 'webapp' && sheetInfo.webAppUrl && typeof window !== 'undefined'
      ? `${window.location.origin}/?webapp=${encodeURIComponent(sheetInfo.webAppUrl)}`
      : null;

  const handleCopyInviteLink = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 3000);
    } catch {
      setErrorMsg('Browser menolak salin otomatis. Salin URL langsung dari kotak tautan.');
    }
  };

  const handlePositionChange = (nextPos: PengurusPosition) => {
    setPengurusPosition(nextPos);
    const preset = DEFAULT_PERMISSIONS_BY_POSITION[nextPos];
    setSelectedPermissions(preset ? [...preset] : ['manage_kas']);
  };

  const toggleCreatePermission = (perm: RbacPermission) => {
    if (pengurusPosition === 'ketua_rt') return;
    setSelectedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
  };

  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !houseBlock.trim()) return;
    const effectiveRole: LoginRole = canManageRbac ? role : 'warga';
    if (effectiveRole === 'koordinator' && coordinatorPositionOptions.length === 0) {
      setErrorMsg(
        'Belum ada Kegiatan terdaftar. Buat Kegiatan terlebih dahulu di menu Pengaturan agar role Koordinator tersedia.'
      );
      return;
    }
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const normalizedPos: PengurusPosition | undefined =
        effectiveRole === 'pengurus'
          ? PENGURUS_RT_POSITION_OPTIONS.includes(pengurusPosition)
            ? pengurusPosition
            : 'sekretaris'
          : effectiveRole === 'koordinator'
          ? coordinatorPositionOptions.includes(pengurusPosition)
            ? pengurusPosition
            : coordinatorPositionOptions[0]
          : undefined;
      await onAddEntry({
        fullName: fullName.trim(),
        houseBlock: houseBlock.trim(),
        role: effectiveRole,
        ...(normalizedPos
          ? {
              pengurusPosition: normalizedPos,
              permissions:
                effectiveRole === 'koordinator'
                  ? ['manage_kas']
                  : normalizePengurusPermissions(normalizedPos, selectedPermissions),
            }
          : {}),
        residentStatus:
          residentStatus === 'non_partisipan'
            ? 'non_partisipan'
            : effectiveRole === 'pengurus'
            ? 'pengurus'
            : residentStatus,
        familyStatus,
      });
      setFeedback(
        `Data "${fullName.trim()}" (${houseBlock.trim()}) berhasil disimpan ke Database.`
      );
      setFullName('');
      setHouseBlock('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan data warga.');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const items: Array<{
      fullName: string;
      houseBlock: string;
      role: LoginRole;
      pengurusPosition?: PengurusPosition;
      permissions?: RbacPermission[];
      residentStatus: ResidentStatus;
      familyStatus: FamilyStatus;
    }> = [];

    for (const line of lines) {
      const parts = line.split(/[|,;]/).map((p) => p.trim());
      if (parts.length < 2 || !parts[0] || !parts[1]) continue;
      const rawRole = (parts[2] || '').toLowerCase().replace(/[\s-]+/g, '_');
      const rawPos = (parts[4] || '').toLowerCase() as PengurusPosition;
      const isValidPos = allPositionOptions.includes(rawPos) || isCoordinatorPosition(rawPos);
      const parsedRole: LoginRole = !canManageRbac
        ? 'warga'
        : rawRole === 'koordinator' || rawRole === 'koord'
        ? 'koordinator'
        : rawRole === 'pengurus' || rawRole === 'pengurus_rt'
        ? isValidPos && isCoordinatorPosition(rawPos)
          ? 'koordinator'
          : 'pengurus'
        : 'warga';
      const rawFamily = (parts[3] || '').toLowerCase();
      const parsedFamily: FamilyStatus = rawFamily === 'khusus' ? 'khusus' : 'umum';
      const parsedPos: PengurusPosition =
        parsedRole === 'koordinator'
          ? coordinatorPositionOptions.includes(rawPos) || isCoordinatorPosition(rawPos)
            ? rawPos
            : coordinatorPositionOptions[0] || 'pengurus_lain'
          : PENGURUS_RT_POSITION_OPTIONS.includes(rawPos)
          ? rawPos
          : 'pengurus_lain';
      const rawStatusToken = (parts[5] || parts[4] || parts[3] || '')
        .toLowerCase()
        .replace(/[\s-]+/g, '_');
      const parsedStatus: ResidentStatus =
        rawStatusToken === 'non_partisipan' || rawStatusToken === 'nonpartisipan'
          ? 'non_partisipan'
          : parsedRole === 'koordinator'
          ? 'non_partisipan'
          : parsedRole === 'pengurus'
          ? 'pengurus'
          : rawStatusToken === 'kontrak'
          ? 'kontrak'
          : 'tetap';

      const defaultPerms = DEFAULT_PERMISSIONS_BY_POSITION[parsedPos] || ['manage_kas'];
      items.push({
        fullName: parts[0],
        houseBlock: parts[1],
        role: parsedRole,
        ...(parsedRole === 'pengurus' || parsedRole === 'koordinator'
          ? {
              pengurusPosition: parsedPos,
              permissions: parsedRole === 'koordinator' ? ['manage_kas'] : [...defaultPerms],
            }
          : {}),
        residentStatus: parsedStatus,
        familyStatus: parsedFamily,
      });
    }

    if (items.length === 0) {
      setErrorMsg(
        'Format tidak valid. Gunakan format: Nama Lengkap, Blok Rumah, warga/pengurus_rt/koordinator, umum/khusus'
      );
      return;
    }

    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const count = await onBulkImport(items);
      setFeedback(`${count} data warga berhasil diimpor ke Database Warga.`);
      setBulkText('');
      setShowBulkImport(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengimpor data warga.');
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const count = await onSyncExistingResidents();
      setFeedback(
        count > 0
          ? `${count} warga aktif berhasil disinkronkan ke Database Warga.`
          : 'Semua warga aktif sudah ada di Database Warga.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyinkronkan data warga.');
    } finally {
      setBusy(false);
    }
  };

  const startEditRbac = (entry: ResidentRegistryEntry) => {
    setEditingDetailsId(null);
    if (editingEntryId === entry.registryId) {
      setEditingEntryId(null);
      return;
    }
    const inferredRole: LoginRole =
      entry.role === 'koordinator' ||
      (entry.role === 'pengurus' && isCoordinatorPosition(entry.pengurusPosition))
        ? 'koordinator'
        : entry.role;
    const pos: PengurusPosition =
      inferredRole === 'koordinator'
        ? entry.pengurusPosition &&
          (coordinatorPositionOptions.includes(entry.pengurusPosition) ||
            isCoordinatorPosition(entry.pengurusPosition))
          ? entry.pengurusPosition
          : coordinatorPositionOptions[0] || 'pengurus_lain'
        : entry.pengurusPosition && PENGURUS_RT_POSITION_OPTIONS.includes(entry.pengurusPosition)
        ? entry.pengurusPosition
        : 'pengurus_lain';
    setEditingEntryId(entry.registryId);
    setEditRole(inferredRole);
    setEditPosition(pos);
    setEditPermissions(
      inferredRole === 'pengurus'
        ? normalizePengurusPermissions(pos, entry.permissions)
        : inferredRole === 'koordinator'
        ? ['manage_kas']
        : [...DEFAULT_PERMISSIONS_BY_POSITION.pengurus_lain]
    );
  };

  const startEditDetails = (entry: ResidentRegistryEntry) => {
    setEditingEntryId(null);
    if (editingDetailsId === entry.registryId) {
      setEditingDetailsId(null);
      return;
    }
    setEditingDetailsId(entry.registryId);
    setEditFullName(entry.fullName);
    setEditHouseBlock(entry.houseBlock);
    setEditResidentStatus(
      entry.residentStatus === 'pengurus'
        ? isNonParticipantResident(entry)
          ? 'non_partisipan'
          : 'tetap'
        : entry.residentStatus
    );
    setEditFamilyStatus(entry.familyStatus);
    if (entry.customTariff) {
      setEditCustomTariffEnabled(true);
      setEditCustomTariffAmount(
        entry.customTariff.amount === 0
          ? '0'
          : formatNominalInput(entry.customTariff.amount)
      );
      setEditCustomTariffFrom(entry.customTariff.effectiveFrom || getCurrentYearMonth());
      setEditCustomTariffTo(entry.customTariff.effectiveTo || '');
      setEditCustomTariffReason(entry.customTariff.reason || '');
    } else {
      setEditCustomTariffEnabled(false);
      setEditCustomTariffAmount('');
      setEditCustomTariffFrom(getCurrentYearMonth());
      setEditCustomTariffTo('');
      setEditCustomTariffReason('');
    }
  };

  const handleSaveInlineDetails = async (entry: ResidentRegistryEntry) => {
    if (!onUpdateEntryDetails || !editFullName.trim() || !editHouseBlock.trim()) return;
    setFeedback(null);
    setErrorMsg(null);

    let customTariffPayload: CustomTariffRule | null = null;
    if (editCustomTariffEnabled && editResidentStatus !== 'non_partisipan') {
      const trimmedAmt = editCustomTariffAmount.trim();
      if (!trimmedAmt) {
        setErrorMsg(
          'Masukkan nominal Tarif Iuran Khusus (isi 0 jika warga dibebaskan sementara).'
        );
        return;
      }
      const parsedAmount = trimmedAmt === '0' ? 0 : parseNominalInput(trimmedAmt);
      if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
        setErrorMsg('Nominal Tarif Iuran Khusus tidak valid.');
        return;
      }
      if (!/^\d{4}-\d{2}$/.test(editCustomTariffFrom)) {
        setErrorMsg('Pilih bulan mulai berlaku Tarif Iuran Khusus.');
        return;
      }
      const trimmedTo = editCustomTariffTo.trim();
      if (trimmedTo && (!/^\d{4}-\d{2}$/.test(trimmedTo) || trimmedTo < editCustomTariffFrom)) {
        setErrorMsg('Bulan akhir berlaku tidak boleh lebih awal dari bulan mulai berlaku.');
        return;
      }
      customTariffPayload = {
        amount: parsedAmount,
        effectiveFrom: editCustomTariffFrom,
        ...(trimmedTo ? { effectiveTo: trimmedTo } : {}),
        ...(editCustomTariffReason.trim()
          ? { reason: editCustomTariffReason.trim().slice(0, 120) }
          : {}),
      };
    }

    setBusy(true);
    try {
      await onUpdateEntryDetails(entry, {
        fullName: editFullName.trim(),
        houseBlock: editHouseBlock.trim(),
        residentStatus: editResidentStatus,
        familyStatus: editFamilyStatus,
        customTariff: customTariffPayload,
      });
      setEditingDetailsId(null);
      setFeedback(
        customTariffPayload
          ? `Data "${editFullName.trim()}" (${editHouseBlock.trim()}) diperbarui dengan Tarif Pengecualian ${formatRupiah(
              customTariffPayload.amount
            )}/bln.`
          : `Data "${editFullName.trim()}" (${editHouseBlock.trim()}) berhasil diperbarui di Database Warga.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui data warga.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveInlineRbac = async (entry: ResidentRegistryEntry) => {
    if (editRole === 'koordinator' && coordinatorPositionOptions.length === 0) {
      setErrorMsg(
        'Belum ada Kegiatan terdaftar. Buat Kegiatan terlebih dahulu di menu Pengaturan agar role Koordinator tersedia.'
      );
      return;
    }
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const normalizedPos: PengurusPosition | undefined =
        editRole === 'pengurus'
          ? PENGURUS_RT_POSITION_OPTIONS.includes(editPosition)
            ? editPosition
            : 'pengurus_lain'
          : editRole === 'koordinator'
          ? coordinatorPositionOptions.includes(editPosition) ||
            isCoordinatorPosition(editPosition)
            ? editPosition
            : coordinatorPositionOptions[0]
          : undefined;
      await onUpdateRbac(entry, {
        role: editRole,
        ...(normalizedPos
          ? {
              pengurusPosition: normalizedPos,
              permissions:
                editRole === 'koordinator'
                  ? ['manage_kas']
                  : normalizePengurusPermissions(normalizedPos, editPermissions),
            }
          : {}),
      });
      setEditingEntryId(null);
      setFeedback(
        normalizedPos
          ? `Role & kewenangan "${entry.fullName}" diperbarui menjadi ${getLoginRoleLabel(editRole)} (${getPositionLabel(normalizedPos)}).`
          : `Role "${entry.fullName}" diperbarui menjadi Warga.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui role & kewenangan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kelola Database"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden touch-auto"
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                Database Warga &amp; RBAC RT 12 / RW 20
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {canManageRbac
                  ? 'Validasi pendaftaran warga serta pengaturan jabatan & kewenangan Pengurus RT dan Koordinator'
                  : 'Pengelolaan data warga untuk validasi pendaftaran akun'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup database warga"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar overscroll-contain touch-pan-y p-4 sm:p-6 pb-safe space-y-5">
          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Database</p>
              <p className="font-mono-num text-xl font-extrabold text-slate-900 dark:text-slate-100 mt-0.5">
                {registryEntries.length}
              </p>
            </div>
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3">
              <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">Terverifikasi</p>
              <p className="font-mono-num text-xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-0.5">
                {verifiedCount}
              </p>
            </div>
            <div className="rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 p-3">
              <p className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">Sudah Daftar Akun</p>
              <p className="font-mono-num text-xl font-extrabold text-sky-700 dark:text-sky-400 mt-0.5">
                {claimedCount}
              </p>
            </div>
            <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3">
              <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Menunggu / Belum</p>
              <p className="font-mono-num text-xl font-extrabold text-amber-700 dark:text-amber-400 mt-0.5">
                {pendingCount > 0 ? pendingCount : Math.max(0, registryEntries.length - claimedCount)}
              </p>
            </div>
          </div>

          {inviteLink && (
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Tautan Koneksi Otomatis Spreadsheet Warga</span>
                </p>
                <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-0.5 leading-relaxed">
                  Bagikan tautan ini ke grup RT agar seluruh pengguna terverifikasi langsung terhubung otomatis ke Google Spreadsheet tanpa tempel URL manual.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyInviteLink()}
                className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedInvite ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Tautan Disalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Salin Link Otomatis</span>
                  </>
                )}
              </button>
            </div>
          )}

          {feedback && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
              {feedback}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 p-3 text-xs font-semibold text-red-800 dark:text-red-200">
              {errorMsg}
            </div>
          )}

          {/* Add Resident Form */}
          <form
            onSubmit={(e) => void handleAddSingle(e)}
            className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>
                  {canManageRbac
                    ? 'Tambah Warga / Pengurus RT / Koordinator ke Database'
                    : 'Tambah Data Warga ke Database'}
                </span>
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {existingResidents.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSync()}
                    className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Sinkron Warga Aktif</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowBulkImport((v) => !v)}
                  className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Impor Massal</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  maxLength={75}
                  placeholder="Firman Mahameru"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1">Blok Rumah</label>
                <input
                  type="text"
                  required
                  maxLength={25}
                  placeholder="FF2/2"
                  value={houseBlock}
                  onChange={(e) => setHouseBlock(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1">Role Akun</label>
                <DownwardSelect
                  value={canManageRbac ? role : 'warga'}
                  disabled={!canManageRbac}
                  ariaLabel="Role Akun"
                  onChange={(val) => {
                    const next = val as LoginRole;
                    setRole(next);
                    if (next === 'pengurus') {
                      if (!PENGURUS_RT_POSITION_OPTIONS.includes(pengurusPosition)) {
                        setPengurusPosition('sekretaris');
                        setSelectedPermissions([...DEFAULT_PERMISSIONS_BY_POSITION.sekretaris]);
                      }
                      if (residentStatus !== 'non_partisipan') {
                        setResidentStatus('pengurus');
                      }
                    } else if (next === 'koordinator') {
                      const nextCoordPos: PengurusPosition = coordinatorPositionOptions.includes(
                        pengurusPosition
                      )
                        ? pengurusPosition
                        : coordinatorPositionOptions[0] || 'pengurus_lain';
                      setPengurusPosition(nextCoordPos);
                      setSelectedPermissions(['manage_kas']);
                      setResidentStatus('non_partisipan');
                    } else if (residentStatus === 'pengurus') {
                      setResidentStatus('tetap');
                    }
                  }}
                  options={[
                    { value: 'warga', label: 'Warga' },
                    ...(canManageRbac
                      ? [
                          { value: 'pengurus', label: 'Pengurus RT' },
                          { value: 'koordinator', label: 'Koordinator' },
                        ]
                      : []),
                  ]}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm disabled:opacity-60"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1">Status Hunian</label>
                <DownwardSelect
                  value={residentStatus}
                  ariaLabel="Status Hunian"
                  onChange={(val) => setResidentStatus(val as ResidentStatus)}
                  options={
                    canManageRbac && role === 'pengurus'
                      ? [
                          { value: 'pengurus', label: 'Pengurus RT' },
                          { value: 'non_partisipan', label: 'Non-Partisipan (Bebas Iuran)' },
                        ]
                      : [
                          { value: 'tetap', label: 'Warga Tetap' },
                          { value: 'kontrak', label: 'Warga Kontrak' },
                          { value: 'non_partisipan', label: 'Non-Partisipan (Bebas Iuran)' },
                        ]
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold mb-1">Status Keluarga</label>
                <DownwardSelect
                  value={familyStatus}
                  ariaLabel="Status Keluarga"
                  onChange={(val) => setFamilyStatus(val as FamilyStatus)}
                  options={[
                    { value: 'umum', label: 'Umum (Suami Istri)' },
                    { value: 'khusus', label: 'Khusus (Ortu Tunggal)' },
                  ]}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>

            {!canManageRbac && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Pengaturan jabatan Pengurus RT, Koordinator &amp; hak akses RBAC hanya dapat ditetapkan oleh Ketua RT.
              </p>
            )}

            {/* RBAC Configuration when adding Pengurus RT */}
            {canManageRbac && role === 'pengurus' && (
              <div className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900 p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                  <div>
                    <label className="block text-xs font-semibold mb-1 text-emerald-800 dark:text-emerald-300">
                      Jabatan Pengurus RT (RBAC)
                    </label>
                    <DownwardSelect
                      value={
                        PENGURUS_RT_POSITION_OPTIONS.includes(pengurusPosition)
                          ? pengurusPosition
                          : 'sekretaris'
                      }
                      ariaLabel="Jabatan Pengurus RT"
                      onChange={(val) => handlePositionChange(val as PengurusPosition)}
                      options={PENGURUS_RT_POSITION_OPTIONS.map((pos) => ({
                        value: pos,
                        label: getPositionLabel(pos),
                      }))}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
                    />
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 sm:pt-5 leading-relaxed">
                    {getPositionDescription(pengurusPosition)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2">
                    Kewenangan Akses {pengurusPosition === 'pengurus_lain' ? '(Pilih sesuai tugas)' : '(Preset Jabatan — dapat disesuaikan)'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {RBAC_PERMISSION_META.map((perm) => {
                      const checked =
                        pengurusPosition === 'ketua_rt' || selectedPermissions.includes(perm.id);
                      const locked = pengurusPosition === 'ketua_rt';
                      return (
                        <label
                          key={perm.id}
                          className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs transition-colors ${
                            checked
                              ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                              : 'bg-slate-50 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800'
                          } ${locked ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => toggleCreatePermission(perm.id)}
                            className="mt-0.5 w-4 h-4 accent-emerald-700 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 dark:text-slate-100">
                              {perm.label}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                              {perm.description}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Activity-Scoped Configuration when adding Koordinator */}
            {canManageRbac && role === 'koordinator' && (() => {
              if (coordinatorPositionOptions.length === 0) {
                return (
                  <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    <p className="font-bold">Belum Ada Kegiatan Terdaftar</p>
                    <p className="mt-0.5 text-[11px]">
                      Buat Kegiatan terlebih dahulu di menu <strong>Pengaturan → Kelola Kegiatan</strong> (oleh Admin atau Bendahara). Setiap Kegiatan baru otomatis membuat Akun Keuangan (<code className="font-mono">Keu. &lt;Nama&gt;</code>), Kategori penerimaan, dan role <code className="font-mono">Koord. &lt;Nama&gt;</code> di sini.
                    </p>
                  </div>
                );
              }
              const activeCoordPos: PengurusPosition = coordinatorPositionOptions.includes(
                pengurusPosition
              )
                ? pengurusPosition
                : coordinatorPositionOptions[0];
              const coordAccountId = getCoordinatorAccountForPosition(activeCoordPos);
              const coordMeta = coordAccountId ? getCoordinatorActivityMeta(coordAccountId) : null;
              const activityName = coordMeta?.activityName || 'Kegiatan';
              return (
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                    <div>
                      <label className="block text-xs font-semibold mb-1 text-indigo-800 dark:text-indigo-300">
                        Koordinator Kegiatan
                      </label>
                      <DownwardSelect
                        value={activeCoordPos}
                        ariaLabel="Koordinator Kegiatan"
                        onChange={(val) => handlePositionChange(val as PengurusPosition)}
                        options={coordinatorPositionOptions.map((pos) => ({
                          value: pos,
                          label: getPositionLabel(pos),
                        }))}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-950 text-xs font-semibold"
                      />
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 sm:pt-5 leading-relaxed">
                      {getPositionDescription(activeCoordPos)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/70 p-2.5 text-[11px] text-indigo-900 dark:text-indigo-200 leading-relaxed">
                    <p className="font-bold">
                      Lingkup Kewenangan Khusus {getPositionLabel(activeCoordPos)}:
                    </p>
                    <p className="mt-0.5 text-indigo-800/90 dark:text-indigo-300/90">
                      Hanya dapat melihat dan mengelola Akun Keuangan ({coordMeta?.accountLabel || `Keu. ${activityName}`}), Kategori, transaksi Pengeluaran, serta Pindah Buku 1 arah ke <strong>Keu. RT</strong> untuk kegiatan <strong>{activityName}</strong>.
                    </p>
                  </div>
                </div>
              );
            })()}

            <button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {busy ? 'Menyimpan...' : 'Simpan'}
            </button>
          </form>

          {showBulkImport && (
            <form
              onSubmit={(e) => void handleBulkSubmit(e)}
              className="rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 p-4 space-y-3"
            >
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  Impor Banyak Data Warga Sekaligus
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  {canManageRbac ? (
                    <>
                      Format per baris: <code className="font-mono">Nama Lengkap, Blok Rumah, warga/pengurus_rt/koordinator, umum/khusus, ketua_rt/sekretaris/bendahara/pengurus_lain/koord_&lt;kegiatan&gt;</code>
                    </>
                  ) : (
                    <>
                      Format per baris: <code className="font-mono">Nama Lengkap, Blok Rumah, warga, umum/khusus</code>
                    </>
                  )}
                </p>
              </div>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={
                  canManageRbac
                    ? 'Firman Mahameru, FF3/5, pengurus_rt, khusus, bendahara\nIbu Rina, FF2/8, koordinator, umum, koord_arisan\nLuky Sanjaya, FF3/5, warga, umum'
                    : 'Firman Mahameru, FF3/5, warga, umum'
                }
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
              />
              <div className="flex justify-end gap-2">
                <CancelButton
                  onClick={() => setShowBulkImport(false)}
                  className="min-h-[38px] px-3.5 rounded-xl text-xs"
                >
                  Batal
                </CancelButton>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Impor Sekarang
                </button>
              </div>
            </form>
          )}

          {/* Search, Group Filter Tabs & Grouped List */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 w-full sm:w-fit shrink-0">
                {(
                  [
                    { id: 'all', label: `Semua (${registryEntries.length})` },
                    { id: 'partisipan', label: `Partisipan (${totalParticipantCount})` },
                    { id: 'non_partisipan', label: `Non-Partisipan (${totalNonParticipantCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setParticipantFilter(tab.id)}
                    className={`min-h-[34px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      participantFilter === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, blok, status hunian, atau username..."
                  className="w-full min-h-[40px] pl-10 pr-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
            </div>

            {(() => {
              const renderEntryRow = (entry: ResidentRegistryEntry) => {
                const isKoordinator =
                  entry.role === 'koordinator' ||
                  (entry.role === 'pengurus' && isCoordinatorPosition(entry.pengurusPosition));
                const isPengurusRt = entry.role === 'pengurus' && !isKoordinator;
                const pos: PengurusPosition = isKoordinator
                  ? entry.pengurusPosition &&
                    (coordinatorPositionOptions.includes(entry.pengurusPosition) ||
                      isCoordinatorPosition(entry.pengurusPosition))
                    ? entry.pengurusPosition
                    : coordinatorPositionOptions[0] || 'pengurus_lain'
                  : entry.pengurusPosition || 'pengurus_lain';
                const coordAccountId = isKoordinator ? getCoordinatorAccountForPosition(pos) : null;
                const coordActivityName = coordAccountId
                  ? getCoordinatorActivityMeta(coordAccountId)?.activityName || null
                  : null;
                const effectivePerms = isPengurusRt
                  ? normalizePengurusPermissions(pos, entry.permissions)
                  : [];
                const isEditingThis = editingEntryId === entry.registryId;
                const isEditingDetailsThis = editingDetailsId === entry.registryId;
                const canEditEntryRow = canManageRbac || entry.role === 'warga';
                const isSelf = Boolean(currentUserUid && entry.claimedUid === currentUserUid);
                const verStatus: VerificationStatus = entry.verificationStatus || 'verified';
                const isNonPart = isNonParticipantResident(entry);
                const isNonPartStatus = isNonParticipantStatus(entry.residentStatus);

                return (
                  <div
                    key={entry.registryId}
                    className="p-3.5 sm:px-4 bg-white dark:bg-slate-900 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {entry.fullName}
                          </p>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 ${
                              isPengurusRt
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                : isKoordinator
                                ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {isPengurusRt || isKoordinator ? (
                              <ShieldCheck className="w-3 h-3" />
                            ) : (
                              <Users className="w-3 h-3" />
                            )}
                            <span>
                              {isPengurusRt
                                ? `Pengurus RT · ${getPositionLabel(pos)}`
                                : isKoordinator
                                ? getPositionLabel(pos)
                                : 'Warga'}
                            </span>
                          </span>
                          {isNonPart && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              Non-Partisipan
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 ${
                              verStatus === 'verified'
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : verStatus === 'pending'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800'
                            }`}
                          >
                            {verStatus === 'verified' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : verStatus === 'pending' ? (
                              <Clock className="w-3 h-3" />
                            ) : (
                              <Ban className="w-3 h-3" />
                            )}
                            <span>
                              {verStatus === 'verified'
                                ? 'Terverifikasi'
                                : verStatus === 'pending'
                                ? 'Menunggu Verifikasi'
                                : 'Ditolak / Nonaktif'}
                            </span>
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {entry.houseBlock} ·{' '}
                          {RESIDENT_STATUS_LABELS[entry.residentStatus] || 'Warga Tetap'} ·{' '}
                          {isNonPart
                            ? isNonPartStatus
                              ? 'Status Hunian Non-Partisipan (Bebas Iuran)'
                              : 'Koordinator Non-Partisipan (Bebas Iuran)'
                            : FAMILY_STATUS_LABELS[entry.familyStatus]}{' '}
                          ·{' '}
                          {entry.claimedUid ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Akun aktif (@{entry.claimedUsername || 'terdaftar'})
                            </span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">
                              Belum mendaftar akun
                            </span>
                          )}
                        </p>
                        {isPengurusRt && (
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-1">
                            Kewenangan:{' '}
                            {pos === 'ketua_rt' || effectivePerms.includes('manage_settings')
                              ? 'Administrator Penuh (Semua Akses)'
                              : effectivePerms.length > 0
                              ? effectivePerms
                                  .map((p) => SHORT_PERM_LABEL.get(p) || p)
                                  .join(', ')
                              : 'Belum diberi kewenangan khusus'}
                          </p>
                        )}
                        {isKoordinator && (
                          <p className="text-[11px] text-indigo-700 dark:text-indigo-400 mt-1">
                            Kewenangan Khusus Kegiatan {coordActivityName || 'Terkait'}: Akun Keuangan, Kategori &amp; Transaksi {coordActivityName || 'Terkait'}
                          </p>
                        )}
                        {entry.customTariff && !isNonPart && (() => {
                          const ct = entry.customTariff;
                          const nowYm = getCurrentYearMonth();
                          const isActiveNow = isCustomTariffActiveForMonth(ct, nowYm);
                          const isFuture = ct.effectiveFrom > nowYm;
                          const periodText = ct.effectiveTo
                            ? `${formatMonthLabel(ct.effectiveFrom)} – ${formatMonthLabel(ct.effectiveTo)}`
                            : `mulai ${formatMonthLabel(ct.effectiveFrom)} – seterusnya`;
                          return (
                            <p className="text-[11px] text-violet-700 dark:text-violet-300 mt-1 leading-snug">
                              <span className="font-bold">
                                Tarif Pengecualian{isActiveNow ? '' : isFuture ? ' (Terjadwal)' : ' (Berakhir)'}:
                              </span>{' '}
                              <span className="font-mono-num font-bold">{formatRupiah(ct.amount)}/bln</span>{' '}
                              <span className="text-violet-600/90 dark:text-violet-400/90">
                                ({periodText})
                              </span>
                              {ct.reason ? ` · ${ct.reason}` : ''}
                            </p>
                          );
                        })()}
                      </div>

                      <div className="flex flex-wrap items-center justify-start sm:justify-end gap-1.5 w-full sm:w-auto shrink-0 pt-2 sm:pt-0 border-t border-slate-100 dark:border-slate-800 sm:border-t-0">
                        {canEditEntryRow && !isSelf && onSetVerificationStatus && (
                          <>
                            {verStatus !== 'verified' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  setErrorMsg(null);
                                  try {
                                    await onSetVerificationStatus(entry, 'verified');
                                  } catch (err) {
                                    setErrorMsg(
                                      err instanceof Error ? err.message : 'Gagal memverifikasi pengguna.'
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                className="min-h-[40px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Verifikasi</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  setErrorMsg(null);
                                  try {
                                    await onSetVerificationStatus(entry, 'pending');
                                  } catch (err) {
                                    setErrorMsg(
                                      err instanceof Error ? err.message : 'Gagal mengubah status verifikasi.'
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                title="Tangguhkan verifikasi pengguna"
                                className="min-h-[40px] px-2.5 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>Tangguhkan</span>
                              </button>
                            )}

                            {verStatus !== 'rejected' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={async () => {
                                  setBusy(true);
                                  setErrorMsg(null);
                                  try {
                                    await onSetVerificationStatus(entry, 'rejected');
                                  } catch (err) {
                                    setErrorMsg(
                                      err instanceof Error ? err.message : 'Gagal menonaktifkan pengguna.'
                                    );
                                  } finally {
                                    setBusy(false);
                                  }
                                }}
                                title="Tolak / nonaktifkan verifikasi pengguna"
                                aria-label={`Nonaktifkan ${entry.fullName}`}
                                className="min-h-[40px] min-w-[40px] rounded-lg border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer disabled:opacity-50"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}

                        {canEditEntryRow && onUpdateEntryDetails && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => startEditDetails(entry)}
                            aria-label={`Edit data ${entry.fullName}`}
                            className={`min-h-[40px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                              isEditingDetailsThis
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}

                        {canManageRbac && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => startEditRbac(entry)}
                            className={`min-h-[40px] px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer ${
                              isEditingThis
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>Atur Role</span>
                          </button>
                        )}

                        {canEditEntryRow && entry.claimedUid && !isSelf && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onResetClaim(entry)}
                            title="Reset klaim akun agar warga dapat mendaftar ulang"
                            className="min-h-[40px] px-2.5 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Reset</span>
                          </button>
                        )}

                        {canEditEntryRow && !isSelf && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void onDeleteEntry(entry)}
                            aria-label={`Hapus ${entry.fullName}`}
                            className="min-h-[40px] min-w-[40px] rounded-lg border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Inline Resident Details Editor (Admin authority for Status Hunian termasuk Non-Partisipan) */}
                    {canEditEntryRow && isEditingDetailsThis && onUpdateEntryDetails && (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold mb-1">
                              Nama Lengkap
                            </label>
                            <input
                              type="text"
                              maxLength={75}
                              value={editFullName}
                              onChange={(e) => setEditFullName(e.target.value)}
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold mb-1">
                              Blok Rumah
                            </label>
                            <input
                              type="text"
                              maxLength={25}
                              value={editHouseBlock}
                              onChange={(e) => setEditHouseBlock(e.target.value)}
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold mb-1">
                              Status Hunian
                            </label>
                            <DownwardSelect
                              value={editResidentStatus}
                              ariaLabel="Edit Status Hunian"
                              onChange={(val) =>
                                setEditResidentStatus(val as ResidentStatus)
                              }
                              options={[
                                { value: 'tetap', label: 'Warga Tetap' },
                                { value: 'kontrak', label: 'Warga Kontrak' },
                                {
                                  value: 'non_partisipan',
                                  label: 'Non-Partisipan (Bebas Iuran)',
                                },
                              ]}
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold mb-1">
                              Status Keluarga (Tarif)
                            </label>
                            <DownwardSelect
                              value={editFamilyStatus}
                              ariaLabel="Edit Status Keluarga"
                              onChange={(val) =>
                                setEditFamilyStatus(val as FamilyStatus)
                              }
                              options={[
                                { value: 'umum', label: 'Umum (Suami Istri)' },
                                { value: 'khusus', label: 'Khusus (Ortu Tunggal)' },
                              ]}
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            />
                          </div>
                        </div>
                        {editResidentStatus === 'non_partisipan' ? (
                          <p className="text-[11px] text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/80 rounded-lg px-2.5 py-1.5">
                            Warga dengan status hunian <strong>Non-Partisipan</strong> masuk ke Kelompok Non-Partisipan dan tidak memiliki kewajiban iuran bulanan RT.
                          </p>
                        ) : (
                          <div className="rounded-lg border border-violet-200/85 dark:border-violet-800/70 bg-violet-50/50 dark:bg-violet-950/20 p-3 space-y-2.5">
                            <label className="flex items-start gap-2 cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={editCustomTariffEnabled}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setEditCustomTariffEnabled(checked);
                                  if (checked && !editCustomTariffFrom) {
                                    setEditCustomTariffFrom(getCurrentYearMonth());
                                  }
                                }}
                                className="mt-0.5 h-4 w-4 rounded border-violet-300 text-violet-700 focus:ring-violet-600 accent-violet-700 cursor-pointer shrink-0"
                              />
                              <span className="min-w-0">
                                <span className="block text-xs font-bold text-violet-900 dark:text-violet-200">
                                  Gunakan Tarif Iuran Khusus (Pengecualian)
                                </span>
                                <span className="block text-[11px] text-slate-600 dark:text-slate-400 leading-snug mt-0.5">
                                  Menentukan tarif tersendiri hanya untuk warga ini (tarif standar:{' '}
                                  <span className="font-mono-num font-semibold">
                                    {formatRupiah(getRequiredTariff(editFamilyStatus))}/bln
                                  </span>
                                  ). Tagihan bulan-bulan sebelumnya tetap aman.
                                </span>
                              </span>
                            </label>

                            {editCustomTariffEnabled && (
                              <div className="space-y-2.5 pt-1 border-t border-violet-200/70 dark:border-violet-800/50">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                                      Nominal Tarif Khusus (Rp/bln)
                                    </label>
                                    <div className="relative">
                                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-400 select-none">
                                        Rp
                                      </span>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        placeholder="0 atau mis. 50.000"
                                        value={editCustomTariffAmount}
                                        onChange={(e) => {
                                          const raw = e.target.value.replace(/\D/g, '');
                                          if (!raw) {
                                            setEditCustomTariffAmount('');
                                          } else if (/^0+$/.test(raw)) {
                                            setEditCustomTariffAmount('0');
                                          } else {
                                            setEditCustomTariffAmount(formatNominalInput(raw));
                                          }
                                        }}
                                        className="w-full min-h-[38px] pl-8 pr-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono-num font-semibold"
                                      />
                                    </div>
                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                      Isi 0 jika dibebaskan sementara.
                                    </p>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                                      Berlaku Mulai Bulan
                                    </label>
                                    <input
                                      type="month"
                                      value={editCustomTariffFrom}
                                      onChange={(e) => setEditCustomTariffFrom(e.target.value)}
                                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                                    />
                                  </div>
                                  <div>
                                    <div className="flex items-center justify-between mb-1">
                                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                                        Sampai Bulan (Opsional)
                                      </label>
                                      {editCustomTariffTo && (
                                        <button
                                          type="button"
                                          onClick={() => setEditCustomTariffTo('')}
                                          className="text-[10px] font-semibold text-violet-700 dark:text-violet-300 hover:underline cursor-pointer"
                                        >
                                          Seterusnya
                                        </button>
                                      )}
                                    </div>
                                    <input
                                      type="month"
                                      min={editCustomTariffFrom || undefined}
                                      value={editCustomTariffTo}
                                      onChange={(e) => setEditCustomTariffTo(e.target.value)}
                                      className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                                    />
                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                      Kosongkan jika berlaku seterusnya.
                                    </p>
                                  </div>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                                    Alasan / Keterangan Pengecualian (Opsional)
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={120}
                                    placeholder="Contoh: Keringanan hasil musyawarah pengurus RT"
                                    value={editCustomTariffReason}
                                    onChange={(e) => setEditCustomTariffReason(e.target.value)}
                                    className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                        <div className="flex justify-end gap-2">
                          <CancelButton
                            onClick={() => setEditingDetailsId(null)}
                            className="min-h-[34px] px-3 rounded-lg text-xs"
                          >
                            Batal
                          </CancelButton>
                          <button
                            type="button"
                            disabled={busy || !editFullName.trim() || !editHouseBlock.trim()}
                            onClick={() => void handleSaveInlineDetails(entry)}
                            className="min-h-[34px] px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                          >
                            {busy ? 'Menyimpan...' : 'Simpan Data'}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline RBAC Editor (Ketua RT / Full Admin only) */}
                    {canManageRbac && isEditingThis && (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold mb-1">Role Akun</label>
                            <DownwardSelect
                              value={editRole}
                              ariaLabel="Edit Role Akun"
                              onChange={(val) => {
                                const nextRole = val as LoginRole;
                                setEditRole(nextRole);
                                if (nextRole === 'pengurus') {
                                  const nextPos: PengurusPosition =
                                    PENGURUS_RT_POSITION_OPTIONS.includes(editPosition)
                                      ? editPosition
                                      : 'sekretaris';
                                  setEditPosition(nextPos);
                                  setEditPermissions([...DEFAULT_PERMISSIONS_BY_POSITION[nextPos]]);
                                } else if (nextRole === 'koordinator') {
                                  const nextPos: PengurusPosition =
                                    coordinatorPositionOptions.includes(editPosition)
                                      ? editPosition
                                      : coordinatorPositionOptions[0] || 'pengurus_lain';
                                  setEditPosition(nextPos);
                                  setEditPermissions(['manage_kas']);
                                }
                              }}
                              options={[
                                { value: 'warga', label: 'Warga' },
                                { value: 'pengurus', label: 'Pengurus RT' },
                                { value: 'koordinator', label: 'Koordinator' },
                              ]}
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                            />
                          </div>

                          {editRole === 'pengurus' && (
                            <div>
                              <label className="block text-[11px] font-semibold mb-1">
                                Jabatan Pengurus RT
                              </label>
                              <DownwardSelect
                                value={
                                  PENGURUS_RT_POSITION_OPTIONS.includes(editPosition)
                                    ? editPosition
                                    : 'pengurus_lain'
                                }
                                ariaLabel="Edit Jabatan Pengurus RT"
                                onChange={(val) => {
                                  const nextPos = val as PengurusPosition;
                                  setEditPosition(nextPos);
                                  const preset = DEFAULT_PERMISSIONS_BY_POSITION[nextPos];
                                  setEditPermissions(preset ? [...preset] : []);
                                }}
                                options={PENGURUS_RT_POSITION_OPTIONS.map((p) => ({
                                  value: p,
                                  label: getPositionLabel(p),
                                }))}
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                              />
                            </div>
                          )}

                          {editRole === 'koordinator' && coordinatorPositionOptions.length > 0 && (
                            <div>
                              <label className="block text-[11px] font-semibold mb-1 text-indigo-800 dark:text-indigo-300">
                                Koordinator Kegiatan
                              </label>
                              <DownwardSelect
                                value={
                                  coordinatorPositionOptions.includes(editPosition)
                                    ? editPosition
                                    : coordinatorPositionOptions[0]
                                }
                                ariaLabel="Edit Koordinator Kegiatan"
                                onChange={(val) => {
                                  const nextPos = val as PengurusPosition;
                                  setEditPosition(nextPos);
                                  setEditPermissions(['manage_kas']);
                                }}
                                options={coordinatorPositionOptions.map((p) => ({
                                  value: p,
                                  label: getPositionLabel(p),
                                }))}
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                              />
                            </div>
                          )}
                        </div>

                        {editRole === 'pengurus' && (
                          <div className="space-y-2">
                            <p className="text-[11px] text-slate-600 dark:text-slate-400">
                              {getPositionDescription(editPosition)}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {RBAC_PERMISSION_META.map((perm) => {
                                const checked =
                                  editPosition === 'ketua_rt' ||
                                  editPermissions.includes(perm.id);
                                const locked = editPosition === 'ketua_rt';
                                return (
                                  <label
                                    key={perm.id}
                                    className={`flex items-center gap-2 p-2 rounded-lg border text-xs ${
                                      checked
                                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-slate-900 dark:text-slate-100'
                                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                                    } ${locked ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      disabled={locked}
                                      onChange={() =>
                                        setEditPermissions((prev) =>
                                          prev.includes(perm.id)
                                            ? prev.filter((p) => p !== perm.id)
                                            : [...prev, perm.id]
                                        )
                                      }
                                      className="w-3.5 h-3.5 accent-emerald-700 shrink-0"
                                    />
                                    <span className="font-semibold truncate">{perm.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {editRole === 'koordinator' && (() => {
                          if (coordinatorPositionOptions.length === 0) {
                            return (
                              <div className="rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-2.5 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                                Belum ada Kegiatan terdaftar. Buat Kegiatan terlebih dahulu di menu <strong>Pengaturan → Kelola Kegiatan</strong> agar role Koordinator tersedia.
                              </div>
                            );
                          }
                          const activePos: PengurusPosition = coordinatorPositionOptions.includes(
                            editPosition
                          )
                            ? editPosition
                            : coordinatorPositionOptions[0];
                          const coordId = getCoordinatorAccountForPosition(activePos);
                          const coordMeta = coordId ? getCoordinatorActivityMeta(coordId) : null;
                          const actName = coordMeta?.activityName || 'Kegiatan';
                          return (
                            <div className="rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 p-2.5 text-[11px] text-indigo-900 dark:text-indigo-200 leading-relaxed">
                              <p className="font-bold">
                                Kewenangan Khusus {getPositionLabel(activePos)}
                              </p>
                              <p className="mt-0.5 text-indigo-800/90 dark:text-indigo-300/90">
                                Terbatas hanya pada Akun Keuangan ({coordMeta?.accountLabel || `Keu. ${actName}`}), Kategori, transaksi Pengeluaran &amp; Pindah Buku 1 arah ke <strong>Keu. RT</strong> untuk kegiatan <strong>{actName}</strong>.
                              </p>
                            </div>
                          );
                        })()}

                        <div className="flex justify-end gap-2">
                          <CancelButton
                            onClick={() => setEditingEntryId(null)}
                            className="min-h-[34px] px-3 rounded-lg text-xs"
                          >
                            Batal
                          </CancelButton>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveInlineRbac(entry)}
                            className="min-h-[34px] px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                          >
                            {busy ? 'Menyimpan...' : 'Simpan Kewenangan'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              };

              if (registryEntries.length === 0) {
                return (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    Belum ada data warga di database. Tambahkan warga terlebih dahulu agar warga bisa mendaftarkan akun.
                  </div>
                );
              }

              return (
                <div className="space-y-4">
                  {(participantFilter === 'all' || participantFilter === 'partisipan') && (
                    <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/70 overflow-hidden">
                      <div className="px-3.5 sm:px-4 py-2.5 bg-emerald-50/80 dark:bg-emerald-950/35 border-b border-emerald-200/70 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200">
                            Kelompok Partisipan ({filteredParticipants.length})
                          </h4>
                          <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                            Warga tetap, kontrak, dan Pengurus RT yang terhitung wajib iuran bulanan RT
                          </p>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredParticipants.length === 0 ? (
                          <div className="p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900">
                            Tidak ada data warga pada Kelompok Partisipan sesuai pencarian.
                          </div>
                        ) : (
                          filteredParticipants.map(renderEntryRow)
                        )}
                      </div>
                    </div>
                  )}

                  {(participantFilter === 'all' || participantFilter === 'non_partisipan') && (
                    <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/70 overflow-hidden">
                      <div className="px-3.5 sm:px-4 py-2.5 bg-indigo-50/80 dark:bg-indigo-950/35 border-b border-indigo-200/70 dark:border-indigo-900/60 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs sm:text-sm font-bold text-indigo-900 dark:text-indigo-200">
                            Kelompok Non-Partisipan ({filteredNonParticipants.length})
                          </h4>
                          <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
                            Status hunian Non-Partisipan atau Panitia/Koordinator · Bebas iuran bulanan RT
                          </p>
                        </div>
                      </div>
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredNonParticipants.length === 0 ? (
                          <div className="p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900">
                            Belum ada data pada Kelompok Non-Partisipan. Admin dapat mengubah Status Hunian menjadi Non-Partisipan melalui tombol Edit.
                          </div>
                        ) : (
                          filteredNonParticipants.map(renderEntryRow)
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
};
