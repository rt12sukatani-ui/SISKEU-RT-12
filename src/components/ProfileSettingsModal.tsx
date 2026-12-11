import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Bell,
  CalendarPlus,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  ImagePlus,
  Images,
  Link2,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sun,
  Tags,
  Trash2,
  Unlink,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { compressBannerSlideImage } from '../lib/crypto';
import type {
  ActivityRecord,
  BannerSlide,
  FamilyStatus,
  FinancialAccountKind,
  FinancialAccountRecord,
  KasTransaction,
  RbacContext,
  ResidentPublic,
  ResidentStatus,
  RtSettings,
  SheetDbInfo,
  TransactionCategoryRecord,
} from '../types';
import {
  CANONICAL_CATEGORY_IDS,
  computeFinancialAccountSummaries,
  CORE_LOCKED_CATEGORY_IDS,
  FAMILY_STATUS_LABELS,
  formatMonthLabel,
  formatNominalInput,
  formatRupiah,
  getCurrentYearMonth,
  getDefaultTransactionCategoryRecords,
  getEffectiveFamilyStatusChangeMonth,
  getRequiredTariff,
  isBrowserPushEnabled,
  LEGACY_DROPDOWN_EXCLUDED_CATEGORY_IDS,
  normalizeTransactionCategoryRecord,
  parseFamilyStatusLog,
  parseNominalInput,
  requestBrowserPushPermission,
  setBrowserPushEnabled,
  slugifyIdentifier,
} from '../utils/format';
import { getPositionDescription, RBAC_PERMISSION_META } from '../utils/rbac';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { CancelButton } from './CancelButton';
import { DownwardSelect } from './DownwardSelect';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: ResidentPublic;
  userEmail: string;
  rbac: RbacContext;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  elderlyMode: boolean;
  onToggleElderlyMode: () => void;
  rtSettings: RtSettings;
  financialAccounts?: FinancialAccountRecord[];
  activities?: ActivityRecord[];
  categories?: TransactionCategoryRecord[];
  transactions?: KasTransaction[];
  bannerSlides?: BannerSlide[];
  registryCount?: number;
  onOpenResidentRegistry?: () => void;
  onSaveProfile: (data: {
    displayName: string;
    houseBlock: string;
    residentStatus: ResidentStatus;
    familyStatus: FamilyStatus;
  }) => Promise<void>;
  onSaveRtSettings: (data: Omit<RtSettings, 'updatedBy' | 'updatedAt'>) => Promise<void>;
  onAddFinancialAccount?: (data: {
    label: string;
    kind: FinancialAccountKind;
  }) => Promise<void>;
  onDeleteFinancialAccount?: (accountId: string) => Promise<void>;
  onAddActivity?: (data: { name: string }) => Promise<void>;
  onDeleteActivity?: (activityId: string) => Promise<void>;
  onSaveCategories?: (
    nextCategories: TransactionCategoryRecord[],
    deletedIds?: string[]
  ) => Promise<void>;
  onResetDefaultCategories?: () => Promise<void>;
  onAddBannerSlide?: (data: {
    title: string;
    subtitle: string;
    imageData: string;
  }) => Promise<void>;
  onUpdateBannerSlide?: (
    id: string,
    data: { title: string; subtitle: string }
  ) => Promise<void>;
  onMoveBannerSlide?: (id: string, direction: 'up' | 'down') => Promise<void>;
  onDeleteBannerSlide?: (id: string) => Promise<void>;
  onLogout: () => Promise<void>;
  sheetInfo?: SheetDbInfo | null;
  categoriesCount?: number;
  isSyncing?: boolean;
  isConnectingSheet?: boolean;
  onSyncNow?: () => void;
  onSyncSchemaAndCategories?: () => Promise<{
    addedCategories: number;
    totalCategories: number;
  }>;
  onCreateSpreadsheet?: () => Promise<void>;
  onConnectSpreadsheetById?: (idOrUrl: string) => Promise<void>;
  onDisconnectGoogle?: () => Promise<void>;
}

interface PendingLocalSlide {
  name: string;
  imageData: string;
}

interface SettingsPopupNotice {
  id: number;
  title: string;
  message: string;
  tone: 'success' | 'error';
}

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  isOpen,
  onClose,
  profile,
  userEmail,
  rbac,
  darkMode,
  onToggleDarkMode,
  elderlyMode,
  onToggleElderlyMode,
  rtSettings,
  financialAccounts = [],
  activities = [],
  categories = [],
  transactions = [],
  bannerSlides = [],
  registryCount = 0,
  onOpenResidentRegistry,
  onSaveProfile,
  onSaveRtSettings,
  onAddFinancialAccount,
  onDeleteFinancialAccount,
  onAddActivity,
  onDeleteActivity,
  onSaveCategories,
  onResetDefaultCategories,
  onAddBannerSlide,
  onUpdateBannerSlide,
  onMoveBannerSlide,
  onDeleteBannerSlide,
  onLogout: _onLogout,
  sheetInfo,
  categoriesCount = 0,
  isSyncing = false,
  isConnectingSheet = false,
  onSyncNow,
  onSyncSchemaAndCategories,
  onCreateSpreadsheet,
  onConnectSpreadsheetById,
  onDisconnectGoogle,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [houseBlock, setHouseBlock] = useState(profile.houseBlock);
  const [residentStatus, setResidentStatus] = useState<ResidentStatus>(
    profile.residentStatus === 'pengurus' ? 'tetap' : profile.residentStatus
  );
  const [familyStatus, setFamilyStatus] = useState<FamilyStatus>(profile.familyStatus || 'umum');

  // Admin & Bendahara: Kelola Akun Keuangan & Kelola Kegiatan
  const [newAccountLabel, setNewAccountLabel] = useState('');
  const [newAccountKind, setNewAccountKind] = useState<FinancialAccountKind>('asset');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  const [newActivityName, setNewActivityName] = useState('');
  const [activityBusy, setActivityBusy] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);

  // Admin & Bendahara: Kelola Kategori Transaksi
  const [activeCatType, setActiveCatType] = useState<'income' | 'expense'>('income');
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [newCatGroup, setNewCatGroup] = useState('Penerimaan');
  const [newCatShowInResident, setNewCatShowInResident] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatLabel, setEditCatLabel] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');
  const [editCatGroup, setEditCatGroup] = useState('');
  const [editCatShowInResident, setEditCatShowInResident] = useState(false);
  const [confirmResetCats, setConfirmResetCats] = useState(false);

  const workingCategories = useMemo(() => {
    const base =
      categories.length > 0
        ? categories.map((c) => normalizeTransactionCategoryRecord(c))
        : getDefaultTransactionCategoryRecords();
    return base
      .filter((c) => c.id && !LEGACY_DROPDOWN_EXCLUDED_CATEGORY_IDS.has(c.id))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, 'id'));
  }, [categories]);

  const usedCategoryIds = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      if (tx.category) set.add(String(tx.category));
    }
    return set;
  }, [transactions]);

  const activityCategoryIds = useMemo(
    () => new Set(activities.map((a) => a.categoryId).filter(Boolean)),
    [activities]
  );

  const incomeCategories = useMemo(
    () => workingCategories.filter((c) => c.type === 'income'),
    [workingCategories]
  );
  const expenseCategories = useMemo(
    () => workingCategories.filter((c) => c.type === 'expense'),
    [workingCategories]
  );
  const activeCategoryList = activeCatType === 'income' ? incomeCategories : expenseCategories;

  const accountSummaries = useMemo(
    () => computeFinancialAccountSummaries(transactions, financialAccounts, activities),
    [transactions, financialAccounts, activities]
  );

  // Admin RT settings
  const [rtName, setRtName] = useState(rtSettings.rtName);
  const [rwName, setRwName] = useState(rtSettings.rwName);
  const [kelurahan, setKelurahan] = useState(rtSettings.kelurahan);
  const [duesAmount, setDuesAmount] = useState(formatNominalInput(rtSettings.monthlyDuesAmount));
  const [dueDay, setDueDay] = useState(String(rtSettings.dueDayOfMonth));
  const [bankName, setBankName] = useState(rtSettings.bankName || '');
  const [bankNumber, setBankNumber] = useState(rtSettings.bankAccountNumber || '');
  const [bankHolder, setBankHolder] = useState(rtSettings.bankAccountHolder || '');
  const [phoneRT, setPhoneRT] = useState(rtSettings.emergencyPhoneRT || '112');
  const [phoneMed, setPhoneMed] = useState(rtSettings.emergencyPhoneMedical || '118');

  const [saving, setSaving] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [saveUserClicked, setSaveUserClicked] = useState(false);
  const saveUserTimerRef = useRef<number | null>(null);
  const [popupNotice, setPopupNotice] = useState<SettingsPopupNotice | null>(null);
  const popupTimerRef = useRef<number | null>(null);
  const [pushStatus, setPushStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [pushEnabled, setPushEnabled] = useState<boolean>(() => isBrowserPushEnabled());

  // Admin Slideshow state
  const slideFileInputRef = useRef<HTMLInputElement | null>(null);
  const [slideTitle, setSlideTitle] = useState('');
  const [slideSubtitle, setSlideSubtitle] = useState('');
  const [pendingSlides, setPendingSlides] = useState<PendingLocalSlide[]>([]);
  const [slideBusy, setSlideBusy] = useState(false);
  const [slideError, setSlideError] = useState<string | null>(null);
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [clickedSlideAction, setClickedSlideAction] = useState<'upload' | 'submit' | null>(null);
  const slideActionTimerRef = useRef<number | null>(null);
  const [sheetIdInput, setSheetIdInput] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);

  const triggerSlideButtonFeedback = (action: 'upload' | 'submit') => {
    setClickedSlideAction(action);
    if (slideActionTimerRef.current !== null) {
      window.clearTimeout(slideActionTimerRef.current);
    }
    slideActionTimerRef.current = window.setTimeout(() => {
      setClickedSlideAction(null);
      slideActionTimerRef.current = null;
    }, 450);
  };

  const showSettingsPopup = (
    title: string,
    message: string,
    tone: 'success' | 'error' = 'success'
  ) => {
    if (popupTimerRef.current !== null) {
      window.clearTimeout(popupTimerRef.current);
    }
    const nextId = Date.now();
    setPopupNotice({ id: nextId, title, message, tone });
    popupTimerRef.current = window.setTimeout(() => {
      setPopupNotice((prev) => (prev?.id === nextId ? null : prev));
      popupTimerRef.current = null;
    }, 3600);
  };

  useEffect(() => {
    return () => {
      if (popupTimerRef.current !== null) {
        window.clearTimeout(popupTimerRef.current);
      }
      if (saveUserTimerRef.current !== null) {
        window.clearTimeout(saveUserTimerRef.current);
      }
      if (slideActionTimerRef.current !== null) {
        window.clearTimeout(slideActionTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(profile.displayName);
      setHouseBlock(profile.houseBlock);
      setResidentStatus(
        profile.residentStatus === 'pengurus' ? 'tetap' : profile.residentStatus
      );
      setFamilyStatus(profile.familyStatus || 'umum');
      setRtName(rtSettings.rtName);
      setRwName(rtSettings.rwName);
      setKelurahan(rtSettings.kelurahan);
      setDuesAmount(formatNominalInput(rtSettings.monthlyDuesAmount));
      setDueDay(String(rtSettings.dueDayOfMonth));
      setBankName(rtSettings.bankName || '');
      setBankNumber(rtSettings.bankAccountNumber || '');
      setBankHolder(rtSettings.bankAccountHolder || '');
      setPhoneRT(rtSettings.emergencyPhoneRT || '112');
      setPhoneMed(rtSettings.emergencyPhoneMedical || '118');
      setSaveUserClicked(false);
      setClickedSlideAction(null);
      setPopupNotice(null);
      setSlideError(null);
      setEditingSlideId(null);
    }
  }, [isOpen, profile, rtSettings]);

  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  const currentYm = getCurrentYearMonth();
  const savedFamilyStatus: FamilyStatus = profile.familyStatus || 'umum';
  const isFamilyStatusChanging = familyStatus !== savedFamilyStatus;
  const effectiveChangeMonth = getEffectiveFamilyStatusChangeMonth(
    transactions,
    profile.uid,
    currentYm
  );
  const scheduledEntry = parseFamilyStatusLog(profile.familyStatusLog).find(
    (entry) => entry.effectiveMonth > currentYm
  );

  const handleToggleDarkModeClick = () => {
    const next = !darkMode;
    onToggleDarkMode();
    showSettingsPopup(
      next ? 'Mode Gelap Diaktifkan' : 'Mode Gelap Dinonaktifkan',
      next ? 'Tampilan beralih ke tema gelap.' : 'Tampilan kembali ke tema terang.'
    );
  };

  const handleToggleElderlyModeClick = () => {
    const next = !elderlyMode;
    onToggleElderlyMode();
    showSettingsPopup(
      next ? 'Mode Ramah Lansia Diaktifkan' : 'Mode Ramah Lansia Dinonaktifkan',
      next
        ? 'Ukuran teks & kontras disesuaikan agar lebih nyaman.'
        : 'Ukuran tampilan kembali ke standar.'
    );
  };

  const handleEnablePush = async () => {
    if (pushStatus === 'granted' && pushEnabled) {
      setBrowserPushEnabled(false);
      setPushEnabled(false);
      showSettingsPopup(
        'Push Notifikasi Dinonaktifkan',
        'Notifikasi push di perangkat ini dimatikan.'
      );
      return;
    }

    const perm = await requestBrowserPushPermission();
    setPushStatus(perm);
    if (perm === 'granted') {
      setBrowserPushEnabled(true);
      setPushEnabled(true);
      showSettingsPopup(
        'Push Notifikasi Diaktifkan',
        'Pengumuman dan notifikasi dari admin akan muncul otomatis.'
      );
    } else if (perm === 'denied') {
      setPushEnabled(false);
      showSettingsPopup(
        'Izin Notifikasi Diblokir',
        'Aktifkan izin notifikasi di pengaturan browser Anda.',
        'error'
      );
    } else {
      setPushEnabled(false);
      showSettingsPopup(
        'Push Notifikasi Belum Aktif',
        'Browser belum mendukung atau izin notifikasi belum diberikan.',
        'error'
      );
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavingUser(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim() || profile.displayName,
        houseBlock: houseBlock.trim() || profile.houseBlock,
        residentStatus,
        familyStatus,
      });
      showSettingsPopup(
        'Identitas Warga Diperbarui',
        isFamilyStatusChanging
          ? `Tarif ${FAMILY_STATUS_LABELS[familyStatus]} berlaku mulai ${formatMonthLabel(
              effectiveChangeMonth
            )}; riwayat sebelumnya tetap terkunci.`
          : 'Nama lengkap, blok rumah, dan status warga berhasil disimpan.'
      );
    } catch (err) {
      showSettingsPopup(
        'Gagal Menyimpan Identitas',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan profil warga.',
        'error'
      );
    } finally {
      setSaving(false);
      setSavingUser(false);
    }
  };

  const handleSaveAdminConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveRtSettings({
        rtName: rtName.trim() || 'RT 12',
        rwName: rwName.trim() || 'RW 20',
        kelurahan: kelurahan.trim() || 'Kelurahan Sukatani',
        monthlyDuesAmount: Math.max(0, parseNominalInput(duesAmount) || 150000),
        dueDayOfMonth: Math.min(28, Math.max(1, Number(dueDay) || 10)),
        bankName: bankName.trim(),
        bankAccountNumber: bankNumber.trim(),
        bankAccountHolder: bankHolder.trim(),
        emergencyPhoneRT: phoneRT.trim(),
        emergencyPhoneMedical: phoneMed.trim(),
      });
      showSettingsPopup(
        'Pengaturan RT Disimpan',
        'Identitas RT, nominal iuran, rekening, dan nomor darurat diperbarui.'
      );
    } catch (err) {
      showSettingsPopup(
        'Gagal Menyimpan Pengaturan RT',
        err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan pengaturan RT.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSelectLocalSlides = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setSlideError(null);
    setSlideBusy(true);
    try {
      const processed: PendingLocalSlide[] = [];
      for (const file of files.slice(0, 8)) {
        const compressed = await compressBannerSlideImage(file);
        processed.push({
          name: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 60),
          imageData: compressed,
        });
      }
      setPendingSlides((prev) => [...prev, ...processed].slice(0, 8));
      showSettingsPopup(
        'Foto Siap Diunggah',
        `${processed.length} foto dipilih. Tekan Tambahkan Foto ke Slideshow untuk menyimpan.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memproses foto dari penyimpanan lokal.';
      setSlideError(msg);
      showSettingsPopup('Gagal Memproses Foto', msg, 'error');
    } finally {
      setSlideBusy(false);
      if (slideFileInputRef.current) {
        slideFileInputRef.current.value = '';
      }
    }
  };

  const handleUploadSlides = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddBannerSlide || pendingSlides.length === 0) return;

    setSlideBusy(true);
    setSlideError(null);
    try {
      for (let i = 0; i < pendingSlides.length; i++) {
        const item = pendingSlides[i];
        const fallbackTitle = item.name || `Kegiatan Warga ${bannerSlides.length + i + 1}`;
        const finalTitle = slideTitle.trim()
          ? pendingSlides.length > 1
            ? `${slideTitle.trim().slice(0, 72)} (${i + 1})`
            : slideTitle.trim()
          : fallbackTitle;
        await onAddBannerSlide({
          title: finalTitle.slice(0, 80),
          subtitle:
            slideSubtitle.trim().slice(0, 160) ||
            'Dokumentasi kegiatan warga RT 12 / RW 20 Sukatani',
          imageData: item.imageData,
        });
      }
      const uploadedCount = pendingSlides.length;
      setPendingSlides([]);
      setSlideTitle('');
      setSlideSubtitle('');
      showSettingsPopup(
        'Slideshow Ditambahkan',
        `${uploadedCount} foto kegiatan ditambahkan ke slideshow halaman login.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan foto kegiatan ke cloud.';
      setSlideError(msg);
      showSettingsPopup('Gagal Mengunggah Foto', msg, 'error');
    } finally {
      setSlideBusy(false);
    }
  };

  const handleStartEditSlide = (slide: BannerSlide) => {
    setEditingSlideId(slide.id);
    setEditTitle(slide.title);
    setEditSubtitle(slide.subtitle);
  };

  const handleSaveEditSlide = async (id: string) => {
    if (!onUpdateBannerSlide) return;
    setSlideBusy(true);
    setSlideError(null);
    try {
      await onUpdateBannerSlide(id, {
        title: editTitle.trim() || 'Kegiatan Warga RT',
        subtitle: editSubtitle.trim(),
      });
      setEditingSlideId(null);
      showSettingsPopup(
        'Slideshow Diperbarui',
        'Judul dan keterangan foto slideshow berhasil disimpan.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui keterangan foto.';
      setSlideError(msg);
      showSettingsPopup('Gagal Memperbarui Foto', msg, 'error');
    } finally {
      setSlideBusy(false);
    }
  };

  const handleMoveSlide = async (id: string, direction: 'up' | 'down') => {
    if (!onMoveBannerSlide) return;
    setSlideBusy(true);
    setSlideError(null);
    try {
      await onMoveBannerSlide(id, direction);
      showSettingsPopup(
        'Urutan Slideshow Diubah',
        `Foto berhasil digeser ke ${direction === 'up' ? 'atas' : 'bawah'}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengubah urutan foto.';
      setSlideError(msg);
      showSettingsPopup('Gagal Mengubah Urutan', msg, 'error');
    } finally {
      setSlideBusy(false);
    }
  };

  const handleRemoveSlide = async (id: string) => {
    if (!onDeleteBannerSlide) return;
    setSlideBusy(true);
    setSlideError(null);
    try {
      await onDeleteBannerSlide(id);
      if (editingSlideId === id) setEditingSlideId(null);
      showSettingsPopup(
        'Foto Slideshow Dihapus',
        'Foto kegiatan dihapus dari slideshow halaman login.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghapus foto.';
      setSlideError(msg);
      showSettingsPopup('Gagal Menghapus Foto', msg, 'error');
    } finally {
      setSlideBusy(false);
    }
  };

  return (
    <>
      {popupNotice && (
        <div
          role="status"
          aria-live="polite"
          onClick={(e) => e.stopPropagation()}
          className={`fixed top-3 right-3 left-3 sm:left-auto sm:top-5 sm:right-5 sm:w-[340px] z-[70] rounded-2xl px-3.5 py-3 shadow-2xl border flex items-start gap-2.5 transition-all ${
            popupNotice.tone === 'error'
              ? 'bg-red-600 text-white border-red-400/60'
              : 'bg-slate-900/95 dark:bg-slate-800/95 text-white border-emerald-500/40'
          }`}
        >
          {popupNotice.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-100" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" />
          )}
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold leading-snug">{popupNotice.title}</p>
            <p className="text-[11px] leading-snug opacity-90 mt-0.5">{popupNotice.message}</p>
          </div>
          <button
            type="button"
            onClick={() => setPopupNotice(null)}
            aria-label="Tutup notifikasi pengaturan"
            className="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg hover:bg-white/15 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pengaturan Akun dan Tampilan"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden touch-auto"
        >
          <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
            <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
          </div>

          <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                Pengaturan Akun & Aksesibilitas
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {profile.username ? `@${profile.username}` : userEmail} ·{' '}
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {rbac.positionLabel}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pengaturan"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar overscroll-contain touch-pan-y p-4 sm:p-6 pb-safe space-y-5 sm:space-y-6">

          {rbac.isPengurus && rbac.position !== 'warga' && (
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    Jabatan: {rbac.positionLabel}
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                  {rbac.isFullAdmin ? 'Admin Penuh' : `${rbac.permissions.length} Kewenangan`}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {getPositionDescription(rbac.position)}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {RBAC_PERMISSION_META.map((perm) => {
                  const granted = rbac.isFullAdmin || rbac.permissions.includes(perm.id);
                  return (
                    <span
                      key={perm.id}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                        granted
                          ? 'bg-white dark:bg-slate-900 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 line-through'
                      }`}
                    >
                      {perm.shortLabel}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Appearance & Accessibility Toggles */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Kenyamanan Tampilan &amp; Kemudahan Lansia
            </h3>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleToggleDarkModeClick}
                aria-pressed={darkMode}
                className={`w-full min-h-[52px] px-3.5 sm:px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-all duration-150 cursor-pointer touch-manipulation select-none active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                  darkMode
                    ? 'border-emerald-600/80 bg-emerald-50/80 dark:bg-emerald-950/40 text-slate-900 dark:text-white shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      darkMode
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold truncate">Mode Gelap</span>
                </span>
                <span className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`text-[11px] font-semibold ${
                      darkMode
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {darkMode ? 'Aktif' : 'Nonaktif'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                      darkMode ? 'bg-emerald-700' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                        darkMode ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleElderlyModeClick}
                aria-pressed={elderlyMode}
                className={`w-full min-h-[52px] px-3.5 sm:px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-all duration-150 cursor-pointer touch-manipulation select-none active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                  elderlyMode
                    ? 'border-emerald-600/80 bg-emerald-50/80 dark:bg-emerald-950/40 text-slate-900 dark:text-white shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      elderlyMode
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Accessibility className="w-4 h-4" />
                  </span>
                  <span className="text-xs sm:text-sm font-semibold truncate">Mode Ramah Lansia</span>
                </span>
                <span className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`text-[11px] font-semibold ${
                      elderlyMode
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {elderlyMode ? 'Aktif' : 'Nonaktif'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                      elderlyMode ? 'bg-emerald-700' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                        elderlyMode ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleEnablePush()}
                aria-pressed={pushStatus === 'granted' && pushEnabled}
                className={`w-full min-h-[52px] px-3.5 sm:px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-left transition-all duration-150 cursor-pointer touch-manipulation select-none active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                  pushStatus === 'granted' && pushEnabled
                    ? 'border-emerald-600/80 bg-emerald-50/80 dark:bg-emerald-950/40 text-slate-900 dark:text-white shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/80'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                      pushStatus === 'granted' && pushEnabled
                        ? 'bg-emerald-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                  </span>
                  <span className="text-xs sm:text-sm font-semibold truncate">Push Notifikasi</span>
                </span>
                <span className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`text-[11px] font-semibold ${
                      pushStatus === 'granted' && pushEnabled
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {pushStatus === 'granted' && pushEnabled ? 'Aktif' : 'Nonaktif'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                      pushStatus === 'granted' && pushEnabled
                        ? 'bg-emerald-700'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                        pushStatus === 'granted' && pushEnabled ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <PWAInstallButton compact />
            </div>
          </div>

          {/* Kelola Akun Keuangan (Khusus Admin & Bendahara) */}
          {rbac.canManageFinanceConfig && onAddFinancialAccount && onDeleteFinancialAccount && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                  <Wallet className="w-4 h-4 shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Kelola Akun Keuangan (Admin &amp; Bendahara)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Tambah atau hapus akun keuangan tambahan selain akun bawaan Keu. RT, Piutang RT &amp; Hutang / Talangan.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono-num font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  {accountSummaries.accounts.length} akun
                </span>
              </div>

              {accountError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
                  {accountError}
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setAccountError(null);
                  const clean = newAccountLabel.trim();
                  if (!clean) {
                    setAccountError('Masukkan nama akun keuangan terlebih dahulu.');
                    return;
                  }
                  setAccountBusy(true);
                  try {
                    await onAddFinancialAccount({ label: clean, kind: newAccountKind });
                    setNewAccountLabel('');
                    setNewAccountKind('asset');
                    showSettingsPopup(
                      'Akun Keuangan Ditambahkan',
                      `Akun "${clean}" berhasil ditambahkan.`
                    );
                  } catch (err) {
                    const msg =
                      err instanceof Error ? err.message : 'Gagal menambah akun keuangan.';
                    setAccountError(msg);
                    showSettingsPopup('Gagal Menambah Akun', msg, 'error');
                  } finally {
                    setAccountBusy(false);
                  }
                }}
                className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-6">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nama Akun Keuangan Baru
                    </label>
                    <input
                      type="text"
                      maxLength={48}
                      value={newAccountLabel}
                      onChange={(e) => {
                        setNewAccountLabel(e.target.value);
                        setAccountError(null);
                      }}
                      placeholder="Contoh: Dana Cadangan / Kas Bank"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Jenis Akun
                    </label>
                    <DownwardSelect
                      value={newAccountKind}
                      ariaLabel="Jenis Akun Keuangan"
                      onChange={(val) => setNewAccountKind(val as FinancialAccountKind)}
                      options={[
                        { value: 'asset', label: 'Kas / Aset' },
                        { value: 'receivable', label: 'Pinjaman / Piutang' },
                        { value: 'liability', label: 'Kewajiban / Hutang' },
                      ]}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={accountBusy || !newAccountLabel.trim()}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 shrink-0" />
                      <span>Tambah</span>
                    </button>
                  </div>
                </div>
              </form>

              <div className="space-y-2">
                {accountSummaries.accounts.map((acc) => {
                  const isDefault =
                    Boolean(acc.meta.isSystemDefault) ||
                    acc.meta.id === 'keu_rt' ||
                    acc.meta.id === 'pinjaman' ||
                    acc.meta.id === 'pihak_ketiga_lainnya';
                  const hasBalance = Math.round(acc.balance) !== 0;
                  return (
                    <div
                      key={acc.meta.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 px-3.5 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {acc.meta.label}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {acc.meta.kindBadge}
                          </span>
                          {isDefault && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                              Bawaan
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono-num text-slate-600 dark:text-slate-400 mt-0.5">
                          Saldo: <strong className="text-slate-900 dark:text-slate-100">{formatRupiah(acc.balance)}</strong>
                        </p>
                      </div>
                      {!isDefault && (
                        <button
                          type="button"
                          disabled={accountBusy || hasBalance}
                          title={
                            hasBalance
                              ? 'Saldo harus Rp 0 sebelum akun keuangan dapat dihapus'
                              : `Hapus akun ${acc.meta.label}`
                          }
                          onClick={async () => {
                            setAccountError(null);
                            setAccountBusy(true);
                            try {
                              await onDeleteFinancialAccount(acc.meta.id);
                              showSettingsPopup(
                                'Akun Keuangan Dihapus',
                                `Akun "${acc.meta.label}" telah dihapus.`
                              );
                            } catch (err) {
                              const msg =
                                err instanceof Error
                                  ? err.message
                                  : 'Gagal menghapus akun keuangan.';
                              setAccountError(msg);
                              showSettingsPopup('Gagal Menghapus Akun', msg, 'error');
                            } finally {
                              setAccountBusy(false);
                            }
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Kelola Kegiatan (Khusus Admin & Bendahara) */}
          {rbac.canManageFinanceConfig && onAddActivity && onDeleteActivity && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-400">
                  <CalendarPlus className="w-4 h-4 shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Kelola Kegiatan (Admin &amp; Bendahara)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Menambah kegiatan otomatis membuat Akun Keuangan, Kategori Penerimaan, dan Role Koordinatornya. Kegiatan hanya bisa dihapus jika saldo akunnya Rp 0.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono-num font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  {activities.length} kegiatan
                </span>
              </div>

              {activityError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
                  {activityError}
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setActivityError(null);
                  const clean = newActivityName.trim();
                  if (!clean) {
                    setActivityError('Masukkan nama kegiatan terlebih dahulu.');
                    return;
                  }
                  setActivityBusy(true);
                  try {
                    await onAddActivity({ name: clean });
                    setNewActivityName('');
                    showSettingsPopup(
                      'Kegiatan Baru Dibuat',
                      `Kegiatan "${clean}" berhasil dibuat beserta akun Keu. ${clean}, kategori ${clean}, dan role Koord. ${clean}.`
                    );
                  } catch (err) {
                    const msg =
                      err instanceof Error ? err.message : 'Gagal membuat kegiatan baru.';
                    setActivityError(msg);
                    showSettingsPopup('Gagal Membuat Kegiatan', msg, 'error');
                  } finally {
                    setActivityBusy(false);
                  }
                }}
                className="rounded-2xl bg-indigo-50/50 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-900/70 p-3.5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
                  <div className="flex-1 min-w-0">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Nama Kegiatan Baru
                    </label>
                    <input
                      type="text"
                      maxLength={48}
                      value={newActivityName}
                      onChange={(e) => {
                        setNewActivityName(e.target.value);
                        setActivityError(null);
                      }}
                      placeholder="Contoh: ARISAN / DASOLIN / 17an RT / PKK"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={activityBusy || !newActivityName.trim()}
                    className="min-h-[42px] px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>{activityBusy ? 'Membuat...' : 'Buat Kegiatan'}</span>
                  </button>
                </div>

                {newActivityName.trim() && (
                  <div className="rounded-xl bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-800/70 p-2.5 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
                    <p className="font-semibold text-indigo-800 dark:text-indigo-300">
                      Otomatis dibuat saat disimpan:
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-1">
                      <span>
                        Akun Keuangan: <strong className="text-slate-900 dark:text-slate-100">Keu. {newActivityName.trim()}</strong>
                      </span>
                      <span>
                        Kategori Penerimaan: <strong className="text-slate-900 dark:text-slate-100">{newActivityName.trim()}</strong>
                      </span>
                      <span>
                        Role Pejabat: <strong className="text-slate-900 dark:text-slate-100">Koord. {newActivityName.trim()}</strong>
                      </span>
                    </div>
                  </div>
                )}
              </form>

              {activities.length > 0 ? (
                <div className="space-y-2">
                  {activities.map((act) => {
                    const balance = accountSummaries.coordinatorById[act.accountId]?.balance || 0;
                    const canDelete = Math.round(balance) === 0;
                    return (
                      <div
                        key={act.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                              {act.name}
                            </span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                              {act.accountLabel}
                            </span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                              Kategori: {act.categoryLabel}
                            </span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              Role: {act.positionLabel}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-mono-num text-slate-600 dark:text-slate-400">
                              Saldo {act.accountLabel}:{' '}
                              <strong
                                className={
                                  canDelete
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }
                              >
                                {formatRupiah(balance)}
                              </strong>
                            </span>
                            {!canDelete && (
                              <span className="text-[10.5px] font-medium text-amber-700 dark:text-amber-400">
                                (Saldo harus Rp 0 untuk menghapus kegiatan)
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={activityBusy || !canDelete}
                          title={
                            canDelete
                              ? `Hapus kegiatan ${act.name}`
                              : `Saldo ${act.accountLabel} masih ${formatRupiah(balance)} — nolkan saldo terlebih dahulu`
                          }
                          onClick={async () => {
                            setActivityError(null);
                            setActivityBusy(true);
                            try {
                              await onDeleteActivity(act.id);
                              showSettingsPopup(
                                'Kegiatan Dihapus',
                                `Kegiatan "${act.name}" beserta akun ${act.accountLabel}, kategori, dan role ${act.positionLabel} telah dihapus.`
                              );
                            } catch (err) {
                              const msg =
                                err instanceof Error ? err.message : 'Gagal menghapus kegiatan.';
                              setActivityError(msg);
                              showSettingsPopup('Gagal Menghapus Kegiatan', msg, 'error');
                            } finally {
                              setActivityBusy(false);
                            }
                          }}
                          className="min-h-[36px] px-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada kegiatan terdaftar. Tambahkan kegiatan baru di atas (misal: ARISAN) untuk otomatis membuat akun keuangan, kategori penerimaan, dan role Koordinatornya.
                </p>
              )}
            </div>
          )}

          {rbac.canManageFinanceConfig && onSaveCategories && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2 text-emerald-700 dark:text-emerald-400 min-w-0 flex-1">
                  <Tags className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Kelola Kategori Transaksi (Admin &amp; Bendahara)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Atur nama singkat (Title Case), keterangan tambahan di dalam menu dropdown, urutan tampil, atau aktif/nonaktifkan kategori tanpa merusak riwayat transaksi.
                    </p>
                  </div>
                </div>
                {onResetDefaultCategories && (
                  <div className="shrink-0">
                    {!confirmResetCats ? (
                      <button
                        type="button"
                        disabled={catBusy}
                        onClick={() => setConfirmResetCats(true)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Bawaan</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={catBusy}
                          onClick={async () => {
                            setCatError(null);
                            setCatBusy(true);
                            try {
                              await onResetDefaultCategories();
                              setConfirmResetCats(false);
                              setEditingCatId(null);
                              showSettingsPopup(
                                'Kategori Bawaan Dipulihkan',
                                'Nama singkat, keterangan, dan urutan kategori standar berhasil dipulihkan.'
                              );
                            } catch (err) {
                              const msg =
                                err instanceof Error ? err.message : 'Gagal memulihkan kategori bawaan.';
                              setCatError(msg);
                              showSettingsPopup('Gagal Reset Kategori', msg, 'error');
                            } finally {
                              setCatBusy(false);
                            }
                          }}
                          className="min-h-[34px] px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          Ya, Reset
                        </button>
                        <button
                          type="button"
                          disabled={catBusy}
                          onClick={() => setConfirmResetCats(false)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Batal
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {catError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
                  {catError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCatType('income');
                      setNewCatGroup('Penerimaan');
                      setNewCatShowInResident(false);
                      setEditingCatId(null);
                      setCatError(null);
                    }}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      activeCatType === 'income'
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Penerimaan ({incomeCategories.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCatType('expense');
                      setNewCatGroup('Rutin');
                      setNewCatShowInResident(false);
                      setEditingCatId(null);
                      setCatError(null);
                    }}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      activeCatType === 'expense'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Pengeluaran ({expenseCategories.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNewCatOpen((prev) => !prev);
                    setCatError(null);
                    setNewCatGroup(activeCatType === 'income' ? 'Penerimaan' : 'Rutin');
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{newCatOpen ? 'Tutup Form' : 'Tambah Kategori'}</span>
                </button>
              </div>

              {newCatOpen && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setCatError(null);
                    const cleanLabel = newCatLabel.trim();
                    if (!cleanLabel) {
                      setCatError('Nama singkat kategori wajib diisi.');
                      return;
                    }
                    if (
                      workingCategories.some(
                        (c) =>
                          c.type === activeCatType &&
                          c.label.trim().toLowerCase() === cleanLabel.toLowerCase()
                      )
                    ) {
                      setCatError(`Kategori "${cleanLabel}" sudah ada.`);
                      return;
                    }
                    const baseSlug = slugifyIdentifier(cleanLabel) || `kat_${Date.now()}`;
                    const existingIds = new Set(workingCategories.map((c) => c.id));
                    let nextId = baseSlug;
                    let suffix = 2;
                    while (
                      existingIds.has(nextId) ||
                      CANONICAL_CATEGORY_IDS.has(nextId) ||
                      LEGACY_DROPDOWN_EXCLUDED_CATEGORY_IDS.has(nextId)
                    ) {
                      nextId = `${baseSlug}_${suffix++}`;
                    }
                    const cleanGroup =
                      newCatGroup.trim() || (activeCatType === 'income' ? 'Penerimaan' : 'Rutin');
                    const newRecord: TransactionCategoryRecord = {
                      id: nextId,
                      type: activeCatType,
                      groupLabel: cleanGroup,
                      label: cleanLabel,
                      description: newCatDesc.trim() || undefined,
                      showInResidentForm: activeCatType === 'income' ? newCatShowInResident : false,
                      active: true,
                      sortOrder: workingCategories.length + 1,
                    };
                    setCatBusy(true);
                    try {
                      await onSaveCategories([...workingCategories, newRecord]);
                      setNewCatLabel('');
                      setNewCatDesc('');
                      setNewCatShowInResident(false);
                      setNewCatOpen(false);
                      showSettingsPopup(
                        'Kategori Ditambahkan',
                        `Kategori "${cleanLabel}" berhasil ditambahkan ke daftar ${
                          activeCatType === 'income' ? 'Penerimaan' : 'Pengeluaran'
                        }.`
                      );
                    } catch (err) {
                      const msg =
                        err instanceof Error ? err.message : 'Gagal menambahkan kategori baru.';
                      setCatError(msg);
                      showSettingsPopup('Gagal Menambah Kategori', msg, 'error');
                    } finally {
                      setCatBusy(false);
                    }
                  }}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Nama Singkat Kategori
                      </label>
                      <input
                        type="text"
                        maxLength={48}
                        required
                        value={newCatLabel}
                        onChange={(e) => {
                          setNewCatLabel(e.target.value);
                          setCatError(null);
                        }}
                        placeholder="Misal: Keamanan Lingkungan"
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Kelompok Menu
                      </label>
                      {activeCatType === 'income' ? (
                        <input
                          type="text"
                          maxLength={40}
                          value={newCatGroup}
                          onChange={(e) => setNewCatGroup(e.target.value)}
                          placeholder="Penerimaan"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                        />
                      ) : (
                        <DownwardSelect
                          value={newCatGroup}
                          ariaLabel="Kelompok Menu Kategori"
                          onChange={setNewCatGroup}
                          options={[
                            { value: 'Rutin', label: 'Rutin' },
                            { value: 'Kegiatan / Insidentil', label: 'Kegiatan / Insidentil' },
                          ]}
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                        />
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Keterangan Tambahan (Opsional · tampil saat dropdown dibuka)
                    </label>
                    <input
                      type="text"
                      maxLength={140}
                      value={newCatDesc}
                      onChange={(e) => setNewCatDesc(e.target.value)}
                      placeholder="Contoh: Biaya ronda, lampu jalan, atau perlengkapan pos"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                    />
                  </div>
                  {activeCatType === 'income' && (
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newCatShowInResident}
                        onChange={(e) => setNewCatShowInResident(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Tampilkan kategori ini di form Bayar Iuran warga</span>
                    </label>
                  )}
                  <div className="flex justify-end gap-2">
                    <CancelButton
                      onClick={() => {
                        setNewCatOpen(false);
                        setCatError(null);
                      }}
                    >
                      Batal
                    </CancelButton>
                    <button
                      type="submit"
                      disabled={catBusy || !newCatLabel.trim()}
                      className="min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer transition-colors"
                    >
                      {catBusy ? 'Menyimpan...' : 'Simpan Kategori'}
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {activeCategoryList.map((cat, idx) => {
                  const isLockedCore = CORE_LOCKED_CATEGORY_IDS.has(cat.id);
                  const isCanonical = CANONICAL_CATEGORY_IDS.has(cat.id);
                  const isUsedInTx = usedCategoryIds.has(cat.id);
                  const isLinkedActivity = activityCategoryIds.has(cat.id);
                  const canDelete = !isLockedCore && !isCanonical && !isUsedInTx && !isLinkedActivity;
                  const isEditingThis = editingCatId === cat.id;

                  const moveWithinType = async (direction: 'up' | 'down') => {
                    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
                    if (swapIdx < 0 || swapIdx >= activeCategoryList.length) return;
                    const reorderedTypeList = [...activeCategoryList];
                    const [moved] = reorderedTypeList.splice(idx, 1);
                    reorderedTypeList.splice(swapIdx, 0, moved);
                    const nextAll =
                      activeCatType === 'income'
                        ? [...reorderedTypeList, ...expenseCategories]
                        : [...incomeCategories, ...reorderedTypeList];
                    setCatError(null);
                    setCatBusy(true);
                    try {
                      await onSaveCategories(nextAll);
                    } catch (err) {
                      const msg =
                        err instanceof Error ? err.message : 'Gagal mengubah urutan kategori.';
                      setCatError(msg);
                    } finally {
                      setCatBusy(false);
                    }
                  };

                  if (isEditingThis) {
                    return (
                      <form
                        key={cat.id}
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setCatError(null);
                          const cleanLabel = editCatLabel.trim();
                          if (!cleanLabel) {
                            setCatError('Nama singkat kategori tidak boleh kosong.');
                            return;
                          }
                          const nextAll = workingCategories.map((c) =>
                            c.id === cat.id
                              ? {
                                  ...c,
                                  label: cleanLabel,
                                  description: editCatDesc.trim() || undefined,
                                  groupLabel: editCatGroup.trim() || c.groupLabel,
                                  showInResidentForm:
                                    c.type === 'income' ? editCatShowInResident : false,
                                }
                              : c
                          );
                          setCatBusy(true);
                          try {
                            await onSaveCategories(nextAll);
                            setEditingCatId(null);
                            showSettingsPopup(
                              'Kategori Diperbarui',
                              `Perubahan pada kategori "${cleanLabel}" berhasil disimpan.`
                            );
                          } catch (err) {
                            const msg =
                              err instanceof Error ? err.message : 'Gagal menyimpan perubahan kategori.';
                            setCatError(msg);
                            showSettingsPopup('Gagal Menyimpan Kategori', msg, 'error');
                          } finally {
                            setCatBusy(false);
                          }
                        }}
                        className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/25 p-3 space-y-2.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Nama Singkat
                            </label>
                            <input
                              type="text"
                              maxLength={48}
                              required
                              value={editCatLabel}
                              onChange={(e) => setEditCatLabel(e.target.value)}
                              className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Kelompok Menu
                            </label>
                            {cat.type === 'income' ? (
                              <input
                                type="text"
                                maxLength={40}
                                value={editCatGroup}
                                onChange={(e) => setEditCatGroup(e.target.value)}
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                              />
                            ) : (
                              <DownwardSelect
                                value={editCatGroup}
                                ariaLabel="Edit Kelompok Menu"
                                onChange={setEditCatGroup}
                                options={[
                                  { value: 'Rutin', label: 'Rutin' },
                                  { value: 'Kegiatan / Insidentil', label: 'Kegiatan / Insidentil' },
                                ]}
                                className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                              />
                            )}
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Keterangan Tambahan (Opsional)
                          </label>
                          <input
                            type="text"
                            maxLength={140}
                            value={editCatDesc}
                            onChange={(e) => setEditCatDesc(e.target.value)}
                            placeholder="Kosongkan jika tidak perlu keterangan tambahan"
                            className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm"
                          />
                        </div>
                        {cat.type === 'income' && (
                          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={editCatShowInResident}
                              disabled={isLockedCore}
                              onChange={(e) => setEditCatShowInResident(e.target.checked)}
                              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                            <span>Tampil di form Bayar Iuran warga</span>
                          </label>
                        )}
                        <div className="flex justify-end gap-2">
                          <CancelButton onClick={() => setEditingCatId(null)}>Batal</CancelButton>
                          <button
                            type="submit"
                            disabled={catBusy || !editCatLabel.trim()}
                            className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{catBusy ? 'Menyimpan...' : 'Simpan'}</span>
                          </button>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={cat.id}
                      className={`rounded-xl border px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                        cat.active
                          ? 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40'
                          : 'border-slate-200/70 dark:border-slate-800/60 bg-slate-50/80 dark:bg-slate-900/50 opacity-75'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-mono-num text-slate-400 dark:text-slate-500 w-5 shrink-0">
                            {idx + 1}.
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                            {cat.label}
                          </span>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {cat.groupLabel}
                          </span>
                          {cat.type === 'income' && cat.showInResidentForm && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                              Menu Warga
                            </span>
                          )}
                          {!cat.active && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        {cat.description && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-6 break-words">
                            {cat.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1 shrink-0 pl-6 sm:pl-0">
                        <button
                          type="button"
                          disabled={catBusy || idx === 0}
                          onClick={() => void moveWithinType('up')}
                          title="Geser ke atas"
                          className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={catBusy || idx === activeCategoryList.length - 1}
                          onClick={() => void moveWithinType('down')}
                          title="Geser ke bawah"
                          className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={catBusy}
                          onClick={() => {
                            setEditingCatId(cat.id);
                            setEditCatLabel(cat.label);
                            setEditCatDesc(cat.description || '');
                            setEditCatGroup(cat.groupLabel);
                            setEditCatShowInResident(cat.showInResidentForm);
                            setCatError(null);
                          }}
                          title="Edit nama & keterangan"
                          className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={catBusy || isLockedCore}
                          title={
                            isLockedCore
                              ? 'Kategori Iuran RT wajib aktif'
                              : cat.active
                              ? 'Nonaktifkan dari dropdown input baru'
                              : 'Aktifkan kembali di dropdown'
                          }
                          onClick={async () => {
                            if (isLockedCore) return;
                            setCatError(null);
                            setCatBusy(true);
                            try {
                              const nextAll = workingCategories.map((c) =>
                                c.id === cat.id ? { ...c, active: !c.active } : c
                              );
                              await onSaveCategories(nextAll);
                            } catch (err) {
                              const msg =
                                err instanceof Error ? err.message : 'Gagal mengubah status kategori.';
                              setCatError(msg);
                            } finally {
                              setCatBusy(false);
                            }
                          }}
                          className={`min-h-[32px] px-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                            cat.active
                              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70'
                              : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
                          }`}
                        >
                          {cat.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                        {!isCanonical && !isLockedCore && (
                          <button
                            type="button"
                            disabled={catBusy || !canDelete}
                            title={
                              canDelete
                                ? `Hapus kategori ${cat.label}`
                                : isLinkedActivity
                                ? 'Terhubung ke Kegiatan — hapus melalui menu Kelola Kegiatan'
                                : 'Kategori sudah dipakai di transaksi — gunakan Nonaktif sebagai gantinya'
                            }
                            onClick={async () => {
                              if (!canDelete) return;
                              setCatError(null);
                              setCatBusy(true);
                              try {
                                const nextAll = workingCategories.filter((c) => c.id !== cat.id);
                                await onSaveCategories(nextAll, [cat.id]);
                                showSettingsPopup(
                                  'Kategori Dihapus',
                                  `Kategori "${cat.label}" telah dihapus.`
                                );
                              } catch (err) {
                                const msg =
                                  err instanceof Error ? err.message : 'Gagal menghapus kategori.';
                                setCatError(msg);
                                showSettingsPopup('Gagal Menghapus Kategori', msg, 'error');
                              } finally {
                                setCatBusy(false);
                              }
                            }}
                            className="w-8 h-8 rounded-lg border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Full Admin RT Settings (Ketua RT / manage_settings) */}
          {rbac.canManageSettings && (
            <form
              onSubmit={(e) => void handleSaveAdminConfig(e)}
              className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4"
            >
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Pengaturan Kas & Nomor Darurat RT (Admin)
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nama RT</label>
                  <input
                    type="text"
                    value={rtName}
                    onChange={(e) => setRtName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Nama RW</label>
                  <input
                    type="text"
                    value={rwName}
                    onChange={(e) => setRwName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Kelurahan</label>
                  <input
                    type="text"
                    value={kelurahan}
                    onChange={(e) => setKelurahan(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Nominal Iuran Bulanan (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={duesAmount}
                    onChange={(e) => setDuesAmount(formatNominalInput(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Tanggal Jatuh Tempo (1-28)</label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Bank</label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">No. Rekening</label>
                  <input
                    type="text"
                    value={bankNumber}
                    onChange={(e) => setBankNumber(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Atas Nama</label>
                  <input
                    type="text"
                    value={bankHolder}
                    onChange={(e) => setBankHolder(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">No. Darurat</label>
                  <input
                    type="tel"
                    value={phoneRT}
                    onChange={(e) => setPhoneRT(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">No. Ambulans / Medis</label>
                  <input
                    type="tel"
                    value={phoneMed}
                    onChange={(e) => setPhoneMed(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className={`w-full sm:w-auto sm:min-w-[140px] min-h-[44px] px-5 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs transition-all duration-150 cursor-pointer touch-manipulation select-none enabled:active:scale-[0.98] disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                    saving
                      ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800/60 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white enabled:hover:bg-emerald-700 dark:enabled:hover:bg-emerald-700 enabled:hover:border-emerald-700 dark:enabled:hover:border-emerald-700 enabled:hover:text-white dark:enabled:hover:text-white enabled:active:bg-emerald-700 dark:enabled:active:bg-emerald-700 enabled:active:border-emerald-700 dark:enabled:active:border-emerald-700 enabled:active:text-white dark:enabled:active:text-white'
                  }`}
                >
                  Simpan
                </button>
              </div>
            </form>
          )}

          {/* Resident Identity Form */}
          <form onSubmit={(e) => void handleSaveUser(e)} className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Identitas Rumah Warga
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  maxLength={75}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Blok / Nomor Rumah</label>
                <input
                  type="text"
                  required
                  maxLength={25}
                  placeholder="FF2/2"
                  value={houseBlock}
                  onChange={(e) => setHouseBlock(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Status Hunian</label>
                {(() => {
                  const canAdminEditNonParticipant = rbac.canManageResidents || rbac.isFullAdmin;
                  const isLockedNonParticipant =
                    !canAdminEditNonParticipant && profile.residentStatus === 'non_partisipan';
                  const statusOptions: Array<{ value: ResidentStatus; label: string }> =
                    isLockedNonParticipant
                      ? [{ value: 'non_partisipan', label: 'Non-Partisipan (Diatur Admin)' }]
                      : [
                          { value: 'tetap', label: 'Warga Tetap' },
                          { value: 'kontrak', label: 'Warga Kontrak/Sewa' },
                          ...(canAdminEditNonParticipant
                            ? [
                                {
                                  value: 'non_partisipan' as const,
                                  label: 'Non-Partisipan (Bebas Iuran)',
                                },
                              ]
                            : []),
                        ];
                  return (
                    <>
                      <DownwardSelect
                        value={residentStatus}
                        disabled={isLockedNonParticipant}
                        onChange={(val) => setResidentStatus(val as ResidentStatus)}
                        ariaLabel="Status Hunian"
                        options={statusOptions}
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm disabled:opacity-60"
                      />
                      {isLockedNonParticipant && (
                        <p className="text-[11px] text-indigo-700 dark:text-indigo-300 mt-1">
                          Status hunian Non-Partisipan hanya dapat diubah oleh Admin.
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Status Keluarga (Tarif Iuran)</label>
                <DownwardSelect
                  value={familyStatus}
                  onChange={(val) => setFamilyStatus(val as FamilyStatus)}
                  ariaLabel="Status Keluarga (Tarif Iuran)"
                  options={[
                    { value: 'umum', label: 'Umum (Suami Istri — Rp 120.000)' },
                    { value: 'khusus', label: 'Khusus (Ortu Tunggal — Rp 60.000)' },
                  ]}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                />
              </div>
            </div>

            {isFamilyStatusChanging ? (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed space-y-1">
                <p className="font-bold">
                  Perubahan Tarif Iuran: {FAMILY_STATUS_LABELS[savedFamilyStatus]} (
                  {formatRupiah(getRequiredTariff(savedFamilyStatus))}) →{' '}
                  {FAMILY_STATUS_LABELS[familyStatus]} (
                  {formatRupiah(getRequiredTariff(familyStatus))})
                </p>
                <p>
                  Tarif baru berlaku mulai{' '}
                  <strong>{formatMonthLabel(effectiveChangeMonth)}</strong>
                  {effectiveChangeMonth > currentYm
                    ? ` (karena bulan ${formatMonthLabel(currentYm)} sudah memiliki catatan iuran). `
                    : '. '}
                  Seluruh data pembayaran iuran sebelum bulan tersebut tetap{' '}
                  <strong>terkunci dan tidak terpengaruh</strong>.
                </p>
              </div>
            ) : (
              scheduledEntry && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                  Status baru <strong>{FAMILY_STATUS_LABELS[scheduledEntry.status]}</strong> (
                  {formatRupiah(getRequiredTariff(scheduledEntry.status))}/bln) akan mulai berlaku pada{' '}
                  <strong>{formatMonthLabel(scheduledEntry.effectiveMonth)}</strong>. Pembayaran hingga{' '}
                  {formatMonthLabel(currentYm)} tetap terkunci pada tarif sebelumnya.
                </div>
              )
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                onClick={() => {
                  setSaveUserClicked(true);
                  if (saveUserTimerRef.current !== null) {
                    window.clearTimeout(saveUserTimerRef.current);
                  }
                  saveUserTimerRef.current = window.setTimeout(() => {
                    setSaveUserClicked(false);
                  }, 450);
                }}
                className={`w-full sm:w-auto sm:min-w-[140px] min-h-[44px] px-5 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs transition-all duration-150 cursor-pointer touch-manipulation select-none enabled:active:scale-[0.98] disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                  saveUserClicked || savingUser
                    ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                    : 'bg-white dark:bg-slate-800/60 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white enabled:hover:bg-emerald-700 dark:enabled:hover:bg-emerald-700 enabled:hover:border-emerald-700 dark:enabled:hover:border-emerald-700 enabled:hover:text-white dark:enabled:hover:text-white enabled:active:bg-emerald-700 dark:enabled:active:bg-emerald-700 enabled:active:border-emerald-700 dark:enabled:active:border-emerald-700 enabled:active:text-white dark:enabled:active:text-white'
                }`}
              >
                Simpan
              </button>
            </div>
          </form>

          {/* Database Warga Shortcut (Ketua RT & Sekretaris) */}
          {rbac.canManageResidents && onOpenResidentRegistry && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800">
              <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                    <Database className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Database Warga ({registryCount} data)
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {rbac.isFullAdmin
                        ? 'Kelola data warga, jabatan pengurus (Ketua RT, Sekretaris, Bendahara, Pengurus Lain) & kewenangan RBAC.'
                        : 'Kelola daftar Nama Lengkap & Blok Rumah warga yang diizinkan mendaftar akun.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenResidentRegistry();
                  }}
                  className="w-full sm:w-auto sm:min-w-[152px] min-h-[44px] px-5 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-xs transition-all duration-150 cursor-pointer touch-manipulation select-none enabled:active:scale-[0.98] disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 bg-white dark:bg-slate-800/60 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white enabled:hover:bg-emerald-700 dark:enabled:hover:bg-emerald-700 enabled:hover:border-emerald-700 dark:enabled:hover:border-emerald-700 enabled:hover:text-white dark:enabled:hover:text-white enabled:active:bg-emerald-700 dark:enabled:active:bg-emerald-700 enabled:active:border-emerald-700 dark:enabled:active:border-emerald-700 enabled:active:text-white dark:enabled:active:text-white"
                >
                  Kelola Database
                </button>
              </div>
            </div>
          )}

          {rbac.isPengurus && (sheetInfo || rbac.isFullAdmin) && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        Database Google Spreadsheet
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {sheetInfo
                          ? `${sheetInfo.spreadsheetTitle} (${
                              sheetInfo.mode === 'webapp'
                                ? 'Apps Script Web App'
                                : sheetInfo.spreadsheetId.slice(0, 12) + '…'
                            })`
                          : 'Belum ada database Google Spreadsheet terhubung'}
                      </p>
                      {sheetInfo && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                          Tab kategori_transaksi: {categoriesCount > 0 ? `${categoriesCount} kategori tersinkron` : 'siap disinkronkan'}
                        </p>
                      )}
                    </div>
                  </div>
                  {sheetInfo && (
                    <a
                      href={sheetInfo.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:border-emerald-300 dark:hover:border-emerald-800 transition-colors"
                    >
                      <span>Buka Sheet</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  )}
                </div>

                {rbac.isFullAdmin && (onCreateSpreadsheet || onConnectSpreadsheetById) && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    {onCreateSpreadsheet && (
                      <button
                        type="button"
                        disabled={isConnectingSheet}
                        onClick={async () => {
                          try {
                            await onCreateSpreadsheet();
                            showSettingsPopup(
                              'Spreadsheet Baru Dibuat',
                              'Database Google Spreadsheet baru siap digunakan.'
                            );
                          } catch (err) {
                            showSettingsPopup(
                              'Gagal Membuat Spreadsheet',
                              err instanceof Error
                                ? err.message
                                : 'Terjadi kesalahan saat membuat Spreadsheet.',
                              'error'
                            );
                          }
                        }}
                        className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs transition-all duration-150 cursor-pointer active:scale-[0.98]"
                      >
                        <FolderPlus className="w-4 h-4 shrink-0" />
                        <span>
                          {isConnectingSheet
                            ? 'Menyiapkan Spreadsheet...'
                            : 'Buat Database Spreadsheet Baru'}
                        </span>
                      </button>
                    )}

                    {onConnectSpreadsheetById && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={sheetIdInput}
                          onChange={(e) => setSheetIdInput(e.target.value)}
                          placeholder="Tempel URL / ID Google Spreadsheet..."
                          className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        <button
                          type="button"
                          disabled={isConnectingSheet || !sheetIdInput.trim()}
                          onClick={async () => {
                            try {
                              await onConnectSpreadsheetById(sheetIdInput);
                              setSheetIdInput('');
                              showSettingsPopup(
                                'Spreadsheet Terhubung',
                                'Database Google Spreadsheet berhasil dihubungkan.'
                              );
                            } catch (err) {
                              showSettingsPopup(
                                'Gagal Menghubungkan Spreadsheet',
                                err instanceof Error
                                  ? err.message
                                  : 'Periksa kembali URL atau ID Spreadsheet.',
                                'error'
                              );
                            }
                          }}
                          className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 transition-all duration-150 cursor-pointer active:scale-[0.98]"
                        >
                          <Link2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Hubungkan</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {sheetInfo && onSyncNow && (
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => {
                        onSyncNow();
                        showSettingsPopup(
                          'Sinkronisasi Spreadsheet',
                          'Memperbarui data terbaru dari Google Spreadsheet.'
                        );
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs transition-all duration-150 cursor-pointer active:scale-[0.98] disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span className="truncate">
                        {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Spreadsheet'}
                      </span>
                    </button>
                  )}
                  {sheetInfo && onSyncSchemaAndCategories && (
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={async () => {
                        try {
                          const res = await onSyncSchemaAndCategories();
                          showSettingsPopup(
                            'Skema & Kategori Tersinkron',
                            res.addedCategories > 0
                              ? `${res.addedCategories} kategori baru ditambahkan ke tab kategori_transaksi (total ${res.totalCategories} kategori aktif tersinkron).`
                              : `Struktur tab & ${res.totalCategories} kategori di Spreadsheet sudah sesuai terbaru.`
                          );
                        } catch (err) {
                          showSettingsPopup(
                            'Gagal Sinkronisasi Skema',
                            err instanceof Error
                              ? err.message
                              : 'Terjadi kesalahan saat menyinkronkan skema dan kategori.',
                            'error'
                          );
                        }
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950 text-blue-800 dark:text-blue-300 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs transition-all duration-150 cursor-pointer active:scale-[0.98] disabled:opacity-50"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Skema & Kategori'}
                      </span>
                    </button>
                  )}
                  {sheetInfo?.mode === 'webapp' && sheetInfo.webAppUrl && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const inviteUrl = `${window.location.origin}/?webapp=${encodeURIComponent(
                            sheetInfo.webAppUrl || ''
                          )}`;
                          await navigator.clipboard.writeText(inviteUrl);
                          setCopiedInvite(true);
                          window.setTimeout(() => setCopiedInvite(false), 3000);
                          showSettingsPopup(
                            'Link Terhubung Disalin',
                            'Tautan koneksi otomatis berhasil disalin ke papan klip.'
                          );
                        } catch {
                          showSettingsPopup(
                            'Gagal Menyalin Link',
                            'Browser menolak salin otomatis ke papan klip.',
                            'error'
                          );
                        }
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs transition-all duration-150 cursor-pointer active:scale-[0.98]"
                    >
                      {copiedInvite ? (
                        <>
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Link Terhubung Disalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Salin Link Otomatis</span>
                        </>
                      )}
                    </button>
                  )}
                  {onDisconnectGoogle && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await onDisconnectGoogle();
                          showSettingsPopup(
                            'Koneksi Database Diputus',
                            'Koneksi Google Spreadsheet telah diputuskan.'
                          );
                        } catch (err) {
                          showSettingsPopup(
                            'Gagal Memutus Koneksi',
                            err instanceof Error
                              ? err.message
                              : 'Terjadi kesalahan saat memutus koneksi.',
                            'error'
                          );
                        }
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-red-200/80 dark:border-red-900/70 bg-white dark:bg-slate-900 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-xs transition-all duration-150 cursor-pointer active:scale-[0.98]"
                    >
                      <Unlink className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Putuskan Koneksi Database</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Admin Slideshow Manager (manage_announcements or manage_settings) */}
          {(rbac.canManageAnnouncements || rbac.canManageSettings) && onAddBannerSlide && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                  <Images className="w-4 h-4 shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Foto Kegiatan Slideshow Halaman Login (Admin)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Unggah foto Full HD (hingga 1920px) agar tampil tajam di slideshow setiap 5 detik.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono-num font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                  {bannerSlides.length} foto
                </span>
              </div>

              {slideError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-800 dark:text-red-200">
                  {slideError}
                </div>
              )}

              <form
                onSubmit={(e) => void handleUploadSlides(e)}
                className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3"
              >
                <div>
                  <input
                    ref={slideFileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => void handleSelectLocalSlides(e)}
                    className="hidden"
                    id="slideshow-local-file-input"
                  />
                  <label
                    htmlFor="slideshow-local-file-input"
                    onClick={() => triggerSlideButtonFeedback('upload')}
                    className={`min-h-[48px] w-full px-3.5 sm:px-4 rounded-xl border border-dashed font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all duration-150 touch-manipulation select-none active:scale-[0.98] ${
                      clickedSlideAction === 'upload'
                        ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800/40 border-slate-400 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                    }`}
                  >
                    <Upload className="w-4 h-4 shrink-0" />
                    <span>Unggah Foto</span>
                  </label>
                </div>

                {pendingSlides.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {pendingSlides.map((item, idx) => (
                      <div
                        key={`${item.name}-${idx}`}
                        className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-[4/3] bg-slate-200 dark:bg-slate-800"
                      >
                        <img
                          src={item.imageData}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPendingSlides((prev) => prev.filter((_, pIdx) => pIdx !== idx))
                          }
                          aria-label={`Hapus pratinjau ${item.name}`}
                          className="absolute top-1 right-1 w-7 h-7 rounded-lg bg-slate-950/75 text-white flex items-center justify-center hover:bg-red-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Judul Kegiatan (opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      placeholder="Kerja Bakti Blok A & B"
                      value={slideTitle}
                      onChange={(e) => setSlideTitle(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Keterangan Singkat (opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      placeholder="Minggu pagi bersama warga RT 12"
                      value={slideSubtitle}
                      onChange={(e) => setSlideSubtitle(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={slideBusy || pendingSlides.length === 0}
                  onClick={() => triggerSlideButtonFeedback('submit')}
                  className={`min-h-[48px] w-full px-3.5 sm:px-4 rounded-xl border border-dashed font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-all duration-150 touch-manipulation select-none enabled:active:scale-[0.98] disabled:opacity-55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 ${
                    clickedSlideAction === 'submit' || slideBusy
                      ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800/40 border-slate-400 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                  }`}
                >
                  <ImagePlus className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {slideBusy
                      ? 'Mengunggah Foto...'
                      : pendingSlides.length > 0
                      ? `Tambahkan ${pendingSlides.length} Foto ke Slideshow`
                      : 'Unggah Foto Terlebih Dahulu'}
                  </span>
                </button>
              </form>

              {bannerSlides.length > 0 ? (
                <div className="space-y-2.5">
                  {bannerSlides.map((slide, idx) => {
                    const isEditing = editingSlideId === slide.id;
                    return (
                      <div
                        key={slide.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                      >
                        <img
                          src={slide.imageData}
                          alt={slide.title}
                          className="w-full sm:w-24 h-28 sm:h-16 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                        />

                        <div className="flex-1 min-w-0">
                          {isEditing ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                maxLength={80}
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                placeholder="Judul kegiatan"
                                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold"
                              />
                              <input
                                type="text"
                                maxLength={160}
                                value={editSubtitle}
                                onChange={(e) => setEditSubtitle(e.target.value)}
                                placeholder="Keterangan singkat"
                                className="w-full min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                              />
                            </div>
                          ) : (
                            <>
                              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                #{idx + 1} · {slide.title || 'Kegiatan Warga'}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                                {slide.subtitle || 'Dokumentasi kegiatan warga'}
                              </p>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                disabled={slideBusy}
                                onClick={() => void handleSaveEditSlide(slide.id)}
                                aria-label="Simpan perubahan foto"
                                className="h-10 w-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center hover:bg-emerald-800 transition-colors cursor-pointer active:scale-[0.96]"
                              >
                                <Check className="w-4 h-4" />
                              </button>
                              <CancelButton
                                onClick={() => setEditingSlideId(null)}
                                aria-label="Batal ubah"
                                className="h-10 w-10 rounded-xl"
                              >
                                <X className="w-4 h-4" />
                              </CancelButton>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={slideBusy || idx === 0}
                                onClick={() => void handleMoveSlide(slide.id, 'up')}
                                aria-label="Geser ke atas"
                                className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors cursor-pointer active:scale-[0.96]"
                              >
                                <ArrowUp className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={slideBusy || idx === bannerSlides.length - 1}
                                onClick={() => void handleMoveSlide(slide.id, 'down')}
                                aria-label="Geser ke bawah"
                                className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 transition-colors cursor-pointer active:scale-[0.96]"
                              >
                                <ArrowDown className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={slideBusy}
                                onClick={() => handleStartEditSlide(slide)}
                                aria-label="Ubah judul foto"
                                className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer active:scale-[0.96]"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={slideBusy}
                                onClick={() => void handleRemoveSlide(slide.id)}
                                aria-label="Hapus foto dari slideshow"
                                className="h-10 w-10 rounded-xl border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 flex items-center justify-center hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer active:scale-[0.96]"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Belum ada foto kustom. Saat ini halaman login menampilkan banner default RT.
                </p>
              )}
            </div>
          )}


          </div>
        </div>
      </div>
    </>
  );
};
