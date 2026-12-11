import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  BookOpen,
  FileSpreadsheet,
  FolderPlus,
  Link2,
  RefreshCw,
  WifiOff,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AnnouncementsView } from './components/AnnouncementsView';
import { CashflowAndDuesView } from './components/CashflowAndDuesView';
import { DashboardView } from './components/DashboardView';
import { HeaderNav } from './components/HeaderNav';
import { LoginScreen } from './components/LoginScreen';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MonthlyReportView } from './components/MonthlyReportView';
import { OnboardingTutorial } from './components/OnboardingTutorial';
import { ProfileSettingsModal } from './components/ProfileSettingsModal';
import { ResidentRegistryModal } from './components/ResidentRegistryModal';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  decryptSensitiveJson,
  encryptSensitiveJson,
  hashPassword,
  verifyPassword,
} from './lib/crypto';
import {
  clearGoogleAccessToken,
  formatGoogleAuthError,
  getGoogleAccessToken,
  googleWorkspaceSignIn,
  googleWorkspaceSignOut,
} from './lib/googleAuth';
import {
  enqueueOfflineAction,
  getCachedBannerSlides,
  getOfflineQueue,
  removeOfflineAction,
  saveCachedBannerSlides,
  saveOfflineSnapshot,
} from './lib/offlineSync';
import {
  activitiesConfigToRow,
  adminRecordToRow,
  announcementToRow,
  appendSheetRows,
  BUILTIN_SHEETS_WEBAPP_URL,
  categoryRecordToRow,
  clearCachedSheetData,
  clearSavedSpreadsheetId,
  clearSavedWebAppUrl,
  clearVerifiedSession,
  connectAndEnsureSchema,
  connectWebAppAndEnsureSchema,
  createAppDatabaseSpreadsheet,
  deleteSheetRowsByKey,
  emergencyToRow,
  extractAndSaveWebAppUrlFromLocation,
  extractSpreadsheetId,
  extractWebAppUrl,
  fetchAllSheetTables,
  fetchWebAppSnapshotAndInfo,
  financialAccountsConfigToRow,
  findAppDatabaseSpreadsheet,
  generateRecordId,
  getCachedSheetInfo,
  getCachedSheetSnapshot,
  getDefaultWebAppUrl,
  getSavedSpreadsheetId,
  getSavedVerifiedSession,
  notificationToRow,
  privateDataToRow,
  registryEntryToRow,
  saveCachedSheetInfo,
  saveCachedSheetSnapshot,
  saveVerifiedSession,
  settingsToRow,
  SheetsAuthExpiredError,
  SHEET_TABS,
  slideToRow,
  syncCategoriesToSheet,
  transactionToRow,
  upsertSheetRowsByKey,
  userAccountToRow,
  userProfileToRow,
  type SheetSnapshotData,
} from './lib/sheetsDb';
import type {
  ActivityRecord,
  AdminRoleRecord,
  Announcement,
  AnnouncementCategory,
  AppTab,
  AppUserSession,
  BannerSlide,
  CustomTariffRule,
  EmergencyAlert,
  EmergencyType,
  FamilyStatus,
  FinancialAccountId,
  FinancialAccountKind,
  FinancialAccountRecord,
  KasTransaction,
  LoginRole,
  PaymentMethod,
  PengurusPosition,
  PrivateDataRecord,
  PrivateHealthData,
  PrivateProfileData,
  RbacPermission,
  ResidentPublic,
  ResidentRegistryEntry,
  ResidentStatus,
  RtSettings,
  SheetConnection,
  SheetDbInfo,
  TransactionCategory,
  TransactionCategoryRecord,
  TransactionStatus,
  TransactionType,
  TransferAccountId,
  UserAccountLookup,
  UserNotification,
  VerificationStatus,
} from './types';
import {
  computeResidentRegistryId,
  findMatchingRegistryEntry,
  isValidUsername,
  normalizeUsername,
  usernameToAuthEmail,
} from './utils/authRegistry';
import {
  buildActivityRecordFromName,
  buildUpdatedFamilyStatusLog,
  calculateResidentLedger,
  CANONICAL_CATEGORY_IDS,
  computeFinancialAccountSummaries,
  DEFAULT_FINANCIAL_ACCOUNT_RECORDS,
  formatMonthLabel,
  formatRupiah,
  getCategoryLabel,
  getCurrentYearMonth,
  getDefaultTransactionCategoryRecords,
  getOpeningBalanceRecordId,
  getPaymentMethodLabel,
  getEffectiveFamilyStatusChangeMonth,
  getRequiredTariff,
  getResidentEffectiveTariffForMonth,
  getResidentFamilyStatusForMonth,
  getTransferAccountMeta,
  getTransferLegSpecs,
  getResidentPaidMonthsCoverage,
  getSingleTransferDetails,
  getTransactionPaymentChannel,
  isInternalTransferCategory,
  isResidentDuesCategory,
  isTransactionCancelledOrRejected,
  isTransactionForResident,
  isTransactionOwnedByUser,
  LEGACY_DROPDOWN_EXCLUDED_CATEGORY_IDS,
  normalizeCustomTariffRule,
  normalizeFinancialAccountRecords,
  normalizeTransferAccount,
  sendBrowserPush,
  slugifyIdentifier,
  syncCategoryLabelRegistry,
  syncDynamicAccountsRegistry,
  validateSourceAccountBalance,
  validateTransferDestinationBalance,
} from './utils/format';
import {
  ALL_RBAC_PERMISSIONS,
  getCoordinatorPositionOptions,
  getLoginRoleLabel,
  isCoordinatorPosition,
  isTransactionScopedToCoordinator,
  normalizePengurusPermissions,
  PENGURUS_RT_POSITION_OPTIONS,
  resolveUserRbac,
  syncDynamicActivitiesRbac,
} from './utils/rbac';

const DEFAULT_RT_SETTINGS: RtSettings = {
  rtName: 'RT 12',
  rwName: 'RW 20',
  kelurahan: 'Sukatani',
  monthlyDuesAmount: 120000,
  dueDayOfMonth: 10,
  bankName: 'Bank BJB',
  bankAccountNumber: '0139-2820-9410-0',
  bankAccountHolder: 'YEPIN ISKANDAR',
  emergencyPhoneRT: '112',
  emergencyPhoneMedical: '118',
  updatedBy: 'system',
};

const DEFAULT_PRIVATE_PROFILE: PrivateProfileData = {
  phone: '',
  nikMasked: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
};

const DEFAULT_HEALTH_PROFILE: PrivateHealthData = {
  bloodType: 'Belum diketahui',
  allergies: '',
  chronicConditions: '',
  medications: '',
  insuranceProvider: '',
  shareInEmergency: true,
};

const BOOTSTRAPPED_ADMIN_EMAILS = ['pinasta@gmail.com', 'retakanbumi@gmail.com'];

function sortByCreatedAtDesc<T extends { createdAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const getMs = (val: unknown): number => {
      if (!val) return 0;
      if (
        typeof val === 'object' &&
        val !== null &&
        'toMillis' in val &&
        typeof (val as { toMillis: () => number }).toMillis === 'function'
      ) {
        return (val as { toMillis: () => number }).toMillis();
      }
      if (typeof val === 'string' || typeof val === 'number') {
        const t = new Date(val).getTime();
        return Number.isNaN(t) ? 0 : t;
      }
      return 0;
    };
    return getMs(b.createdAt) - getMs(a.createdAt);
  });
}

function findRegistryForUser(
  entries: ResidentRegistryEntry[],
  opts: {
    uid?: string;
    registryId?: string;
    username?: string;
    fullName?: string;
    houseBlock?: string;
  }
): ResidentRegistryEntry | undefined {
  if (opts.registryId) {
    const byId = entries.find((e) => e.registryId === opts.registryId);
    if (byId) return byId;
  }
  if (opts.uid) {
    const byUid = entries.find((e) => e.claimedUid === opts.uid);
    if (byUid) return byUid;
  }
  if (opts.username) {
    const normU = normalizeUsername(opts.username);
    const byUser = entries.find(
      (e) => e.claimedUsername && normalizeUsername(e.claimedUsername) === normU
    );
    if (byUser) return byUser;
  }
  if (opts.fullName && opts.houseBlock) {
    return findMatchingRegistryEntry(entries, opts.fullName, opts.houseBlock);
  }
  return undefined;
}

function checkRegistryVerification(
  entries: ResidentRegistryEntry[],
  opts: {
    uid: string;
    registryId?: string;
    username?: string;
    fullName?: string;
    houseBlock?: string;
    expectedRole?: LoginRole;
  }
): { ok: true; entry: ResidentRegistryEntry } | { ok: false; reason: string } {
  if (entries.length === 0) {
    return {
      ok: false,
      reason:
        'Database Warga (tab "database_warga") masih kosong. Minta Ketua RT mengisi data warga',
    };
  }

  const matched = findRegistryForUser(entries, opts);
  if (!matched) {
    return {
      ok: false,
      reason:
        'Data akun Anda tidak ditemukan atau sudah dihapus dari Database Warga (tab "database_warga").',
    };
  }

  const status = matched.verificationStatus || 'verified';
  if (status === 'rejected') {
    return {
      ok: false,
      reason: `Akun "${matched.fullName}" (${matched.houseBlock}) dinonaktifkan di Database Warga. Hubungi Ketua RT.`,
    };
  }

  if (matched.claimedUid && matched.claimedUid !== opts.uid) {
    return {
      ok: false,
      reason:
        'Klaim akun Anda di Database Warga telah direset atau dialihkan. Silakan daftar ulang atau hubungi Pengurus RT.',
    };
  }

  const roleMatches =
    !opts.expectedRole ||
    matched.role === opts.expectedRole ||
    (opts.expectedRole === 'pengurus' && matched.role === 'koordinator') ||
    (opts.expectedRole === 'koordinator' &&
      matched.role === 'pengurus' &&
      isCoordinatorPosition(matched.pengurusPosition));
  if (!roleMatches) {
    return {
      ok: false,
      reason: `Role tidak sesuai Database Warga. Data "${matched.fullName}" terdaftar sebagai ${getLoginRoleLabel(
        matched.role
      )}.`,
    };
  }

  return { ok: true, entry: matched };
}

function buildInstantHydration() {
  const savedSession = getSavedVerifiedSession();
  const cachedInfo = getCachedSheetInfo();
  const cachedSnap = getCachedSheetSnapshot();

  const initialSheetInfo: SheetDbInfo | null =
    cachedInfo ||
    (savedSession?.webAppUrl
      ? {
          mode: 'webapp',
          spreadsheetId: savedSession.spreadsheetId || 'apps_script_db',
          spreadsheetTitle: 'DATABASE_SISKEU_RT12_RW20',
          spreadsheetUrl: savedSession.spreadsheetId
            ? `https://docs.google.com/spreadsheets/d/${savedSession.spreadsheetId}/edit`
            : '',
          webAppUrl: savedSession.webAppUrl,
        }
      : null);

  let initialUser: AppUserSession | null = null;
  let initialProfile: ResidentPublic | null = null;
  let initialAdmin: AdminRoleRecord | null = null;

  if (savedSession) {
    const normUser = normalizeUsername(savedSession.username);
    const matchedReg = cachedSnap?.registryEntries.find(
      (r) =>
        (savedSession.registryId && r.registryId === savedSession.registryId) ||
        (r.claimedUid && r.claimedUid === savedSession.uid)
    );
    const cachedActs = cachedSnap?.activities || [];
    const cachedAccs = normalizeFinancialAccountRecords(cachedSnap?.financialAccounts, cachedActs);
    syncDynamicAccountsRegistry(cachedAccs, cachedActs);
    syncDynamicActivitiesRbac(cachedActs);

    const matchedProf = cachedSnap?.users.find((u) => u.uid === savedSession.uid) || null;
    const matchedAdmin = cachedSnap?.admins.find((a) => a.uid === savedSession.uid) || null;
    const hydratedRole: LoginRole = matchedReg?.role || savedSession.role;
    const isKoordHydrated =
      hydratedRole === 'koordinator' ||
      (hydratedRole === 'pengurus' &&
        isCoordinatorPosition(matchedReg?.pengurusPosition || matchedProf?.pengurusPosition));
    const isPrivilegedHydrated = hydratedRole === 'pengurus' || isKoordHydrated;
    const effectiveHydratedRole: LoginRole = isKoordHydrated ? 'koordinator' : hydratedRole;
    const effectivePos: PengurusPosition = isKoordHydrated
      ? matchedReg?.pengurusPosition && isCoordinatorPosition(matchedReg.pengurusPosition)
        ? matchedReg.pengurusPosition
        : matchedProf?.pengurusPosition && isCoordinatorPosition(matchedProf.pengurusPosition)
        ? matchedProf.pengurusPosition
        : getCoordinatorPositionOptions()[0] || 'pengurus_lain'
      : isPrivilegedHydrated
      ? matchedReg?.pengurusPosition ||
        matchedProf?.pengurusPosition ||
        (matchedAdmin?.role && matchedAdmin.role !== 'admin' ? matchedAdmin.role : 'ketua_rt')
      : 'pengurus_lain';
    const effectivePerms = isPrivilegedHydrated
      ? normalizePengurusPermissions(
          effectivePos,
          matchedReg?.permissions || matchedProf?.permissions
        )
      : undefined;
    const nowIso = savedSession.verifiedAtIso || new Date().toISOString();

    initialUser = {
      uid: savedSession.uid,
      email: usernameToAuthEmail(normUser),
      displayName: matchedReg?.fullName || matchedProf?.displayName || savedSession.displayName,
      username: normUser,
      role: effectiveHydratedRole,
    };

    initialProfile = {
      ...(matchedProf || {
        uid: savedSession.uid,
        elderlyMode: false,
        communityId: 'warga_rt',
        createdAt: nowIso,
      }),
      uid: savedSession.uid,
      username: normUser,
      accountRole: effectiveHydratedRole,
      ...(isPrivilegedHydrated
        ? { pengurusPosition: effectivePos, permissions: effectivePerms }
        : {}),
      registryId: matchedReg?.registryId || savedSession.registryId || matchedProf?.registryId,
      displayName: matchedReg?.fullName || matchedProf?.displayName || savedSession.displayName,
      houseBlock: matchedReg?.houseBlock || matchedProf?.houseBlock || '-',
      residentStatus:
        matchedReg?.residentStatus ||
        matchedProf?.residentStatus ||
        (isKoordHydrated ? 'non_partisipan' : isPrivilegedHydrated ? 'pengurus' : 'tetap'),
      familyStatus: matchedReg?.familyStatus || matchedProf?.familyStatus || 'umum',
      familyStatusLog: matchedProf?.familyStatusLog?.length
        ? matchedProf.familyStatusLog
        : [`${getCurrentYearMonth()}:${matchedReg?.familyStatus || 'umum'}`],
      ...(matchedReg?.customTariff || matchedProf?.customTariff
        ? { customTariff: matchedReg?.customTariff ?? matchedProf?.customTariff }
        : {}),
      verificationStatus: 'verified',
      elderlyMode: matchedProf?.elderlyMode ?? false,
      communityId: matchedProf?.communityId || 'warga_rt',
      updatedAt: matchedProf?.updatedAt || nowIso,
    };

    initialAdmin = isPrivilegedHydrated
      ? matchedAdmin || {
          uid: savedSession.uid,
          email: usernameToAuthEmail(normUser),
          name: initialProfile.displayName,
          role: effectivePos,
          permissions: effectivePerms,
          registryId: initialProfile.registryId,
          createdAt: nowIso,
        }
      : null;
  }

  return {
    savedSession,
    initialSheetInfo,
    cachedSnap,
    initialUser,
    initialProfile,
    initialAdmin,
  };
}

export default function App() {
  const isOnline = useOnlineStatus();
  const initialHydrationRef = useRef<ReturnType<typeof buildInstantHydration> | null>(null);
  if (!initialHydrationRef.current) {
    initialHydrationRef.current = buildInstantHydration();
  }
  const initialData = initialHydrationRef.current;

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('kaswarga_dark_mode') === 'true';
  });
  const [elderlyMode, setElderlyMode] = useState<boolean>(() => {
    return localStorage.getItem('kaswarga_elderly_mode') === 'true';
  });

  // Google Workspace OAuth & Spreadsheet connection state
  const [googleConnected, setGoogleConnected] = useState(() => Boolean(initialData.initialSheetInfo));
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(() =>
    initialData.initialSheetInfo?.mode === 'webapp' ? 'Google Spreadsheet (Apps Script)' : null
  );
  const [googleDisplayName, setGoogleDisplayName] = useState<string | null>(null);
  const [googleUid, setGoogleUid] = useState<string | null>(null);
  const [sheetInfo, setSheetInfo] = useState<SheetDbInfo | null>(initialData.initialSheetInfo);
  const [hasSyncedSheetOnce, setHasSyncedSheetOnce] = useState(() => Boolean(initialData.cachedSnap));
  const [isConnectingSheet, setIsConnectingSheet] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Active SISKEU RT user session (Warga / Pengurus)
  const [currentUser, setCurrentUser] = useState<AppUserSession | null>(initialData.initialUser);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [isBootstrappedAdminUser, setIsBootstrappedAdminUser] = useState(false);
  const [adminRecord, setAdminRecord] = useState<AdminRoleRecord | null>(initialData.initialAdmin);
  const [profile, setProfile] = useState<ResidentPublic | null>(initialData.initialProfile);
  const [privateProfile, setPrivateProfile] = useState<PrivateProfileData>(DEFAULT_PRIVATE_PROFILE);
  const [healthProfile, setHealthProfile] = useState<PrivateHealthData>(DEFAULT_HEALTH_PROFILE);

  // Spreadsheet database tables cached in state
  const [rtSettings, setRtSettings] = useState<RtSettings>(
    () => initialData.cachedSnap?.rtSettings || DEFAULT_RT_SETTINGS
  );
  const [activities, setActivities] = useState<ActivityRecord[]>(() => {
    const initialActs = initialData.cachedSnap?.activities || [];
    syncDynamicActivitiesRbac(initialActs);
    return initialActs;
  });
  const [financialAccounts, setFinancialAccounts] = useState<FinancialAccountRecord[]>(() => {
    const initialActs = initialData.cachedSnap?.activities || [];
    const initialAccs = normalizeFinancialAccountRecords(
      initialData.cachedSnap?.financialAccounts || DEFAULT_FINANCIAL_ACCOUNT_RECORDS,
      initialActs
    );
    syncDynamicAccountsRegistry(initialAccs, initialActs);
    return initialAccs;
  });
  const [residents, setResidents] = useState<ResidentPublic[]>(
    () =>
      initialData.cachedSnap
        ? [...initialData.cachedSnap.users].sort((a, b) =>
            a.houseBlock.localeCompare(b.houseBlock)
          )
        : []
  );
  const [registryEntries, setRegistryEntries] = useState<ResidentRegistryEntry[]>(
    () =>
      initialData.cachedSnap
        ? [...initialData.cachedSnap.registryEntries].sort((a, b) =>
            a.houseBlock.localeCompare(b.houseBlock)
          )
        : []
  );
  const [userAccounts, setUserAccounts] = useState<UserAccountLookup[]>(
    () => initialData.cachedSnap?.userAccounts || []
  );
  const [adminRecords, setAdminRecords] = useState<AdminRoleRecord[]>(
    () => initialData.cachedSnap?.admins || []
  );
  const [privateDataRecords, setPrivateDataRecords] = useState<PrivateDataRecord[]>(
    () => initialData.cachedSnap?.privateData || []
  );
  const [transactions, setTransactions] = useState<KasTransaction[]>(
    () => (initialData.cachedSnap ? sortByCreatedAtDesc(initialData.cachedSnap.transactions) : [])
  );
  const [categories, setCategories] = useState<TransactionCategoryRecord[]>(() => {
    const cached = initialData.cachedSnap?.categories || [];
    syncCategoryLabelRegistry(cached);
    return cached;
  });
  const [announcements, setAnnouncements] = useState<Announcement[]>(
    () => (initialData.cachedSnap ? sortByCreatedAtDesc(initialData.cachedSnap.announcements) : [])
  );
  const [emergencies, setEmergencies] = useState<EmergencyAlert[]>(
    () => (initialData.cachedSnap ? sortByCreatedAtDesc(initialData.cachedSnap.emergencies) : [])
  );
  const [allNotifications, setAllNotifications] = useState<UserNotification[]>(
    () => (initialData.cachedSnap ? sortByCreatedAtDesc(initialData.cachedSnap.notifications) : [])
  );
  const [bannerSlides, setBannerSlides] = useState<BannerSlide[]>(() => getCachedBannerSlides());

  const [activeTab, setActiveTab] = useState<AppTab>('beranda');
  const [openPaymentModalOnKas, setOpenPaymentModalOnKas] = useState(false);
  const [kasInitialFilterTab, setKasInitialFilterTab] = useState<
    'all' | 'income' | 'pending' | 'kurang_bayar' | 'mine' | 'expense'
  >('all');
  const [focusKasTransactionsKey, setFocusKasTransactionsKey] = useState(0);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [showNewUserBanner, setShowNewUserBanner] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [registryOpen, setRegistryOpen] = useState(false);
  const [liveToast, setLiveToast] = useState<{
    title: string;
    body: string;
    urgent?: boolean;
  } | null>(null);
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(
    () => getOfflineQueue().length
  );
  const [adminSheetInput, setAdminSheetInput] = useState('');

  const initialAnnouncementIdsRef = useRef<Set<string> | null>(null);
  const initialNotificationIdsRef = useRef<Set<string> | null>(null);
  const initialEmergencyIdsRef = useRef<Set<string> | null>(null);
  const isMutatingRef = useRef(false);

  const notifications = useMemo(() => {
    if (!currentUser) return [];
    return sortByCreatedAtDesc(
      allNotifications.filter(
        (n) =>
          (n.targetUid === currentUser.uid ||
            (profile?.registryId && n.targetUid === profile.registryId)) &&
          n.type !== 'emergency'
      )
    );
  }, [allNotifications, currentUser, profile?.registryId]);

  const rbac = useMemo(() => {
    syncDynamicAccountsRegistry(financialAccounts, activities);
    syncDynamicActivitiesRbac(activities);
    return resolveUserRbac({
      isBootstrappedAdmin: isBootstrappedAdminUser,
      adminRecord,
      profile,
    });
  }, [isBootstrappedAdminUser, adminRecord, profile, financialAccounts, activities]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('kaswarga_dark_mode', String(darkMode));
  }, [darkMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('elderly-mode', elderlyMode);
    localStorage.setItem('kaswarga_elderly_mode', String(elderlyMode));
  }, [elderlyMode]);

  const scrollPageToTop = useCallback(() => {
    const html = document.documentElement;
    const prevScrollBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    html.scrollTop = 0;
    document.body.scrollTop = 0;
    window.requestAnimationFrame(() => {
      html.style.scrollBehavior = prevScrollBehavior;
    });
  }, []);

  useEffect(() => {
    scrollPageToTop();
  }, [activeTab, scrollPageToTop]);

  const showToast = useCallback((title: string, body: string, urgent = false, sendPush = false) => {
    setLiveToast({ title, body, urgent });
    if (sendPush) {
      sendBrowserPush(title, body);
    }
    window.setTimeout(() => {
      setLiveToast((prev) => (prev?.title === title && prev?.body === body ? null : prev));
    }, 6500);
  }, []);

  const handleExpiredToken = useCallback(() => {
    clearGoogleAccessToken();
    setGoogleConnected(false);
    setCurrentUser(null);
    setProfile(null);
    setAdminRecord(null);
    setIsBootstrappedAdminUser(false);
    setLoginError(
      'Sesi akses Google Spreadsheet telah berakhir. Silakan hubungkan ulang atau gunakan koneksi Apps Script Web App.'
    );
  }, []);

  const getActiveSheetConnection = useCallback((): SheetConnection | null => {
    if (!sheetInfo?.spreadsheetId) return null;
    if (sheetInfo.mode === 'webapp') {
      if (!sheetInfo.webAppUrl) return null;
      return {
        mode: 'webapp',
        spreadsheetId: sheetInfo.spreadsheetId,
        webAppUrl: sheetInfo.webAppUrl,
      };
    }
    const token = getGoogleAccessToken();
    if (!token) return null;
    return {
      mode: 'oauth',
      spreadsheetId: sheetInfo.spreadsheetId,
      accessToken: token,
    };
  }, [sheetInfo?.mode, sheetInfo?.spreadsheetId, sheetInfo?.webAppUrl]);

  const applySnapshotToState = useCallback(
    (snap: SheetSnapshotData) => {
      if (snap.rtSettings) setRtSettings(snap.rtSettings);
      const nextActivities = snap.activities || [];
      const nextFinancialAccounts = normalizeFinancialAccountRecords(
        snap.financialAccounts,
        nextActivities
      );
      syncDynamicAccountsRegistry(nextFinancialAccounts, nextActivities);
      syncDynamicActivitiesRbac(nextActivities);
      setActivities(nextActivities);
      setFinancialAccounts(nextFinancialAccounts);
      setRegistryEntries(
        [...snap.registryEntries].sort((a, b) => a.houseBlock.localeCompare(b.houseBlock))
      );
      setUserAccounts(snap.userAccounts);
      const regById = new Map(snap.registryEntries.map((e) => [e.registryId, e]));
      const regByUid = new Map(
        snap.registryEntries.filter((e) => e.claimedUid).map((e) => [e.claimedUid, e])
      );
      const syncedUsers: ResidentPublic[] = snap.users.map((u): ResidentPublic => {
        const matchedReg = (u.registryId ? regById.get(u.registryId) : undefined) || regByUid.get(u.uid);
        const resolvedCustomTariff = matchedReg ? matchedReg.customTariff : u.customTariff;
        if (resolvedCustomTariff) {
          return { ...u, customTariff: resolvedCustomTariff };
        }
        if (u.customTariff && matchedReg && !matchedReg.customTariff) {
          const { customTariff: _removed, ...rest } = u;
          return rest;
        }
        return u;
      });
      setResidents([...syncedUsers].sort((a, b) => a.houseBlock.localeCompare(b.houseBlock)));
      if (currentUser) {
        const matchedMe = syncedUsers.find((u) => u.uid === currentUser.uid);
        if (matchedMe) {
          setProfile((prev) => {
            if (!prev || prev.uid !== matchedMe.uid) return prev;
            const prevJson = JSON.stringify(prev.customTariff || null);
            const nextJson = JSON.stringify(matchedMe.customTariff || null);
            if (prevJson === nextJson) return prev;
            if (matchedMe.customTariff) {
              return { ...prev, customTariff: matchedMe.customTariff };
            }
            const { customTariff: _removed, ...rest } = prev;
            return rest;
          });
        }
      }
      setAdminRecords(snap.admins);
      setPrivateDataRecords(snap.privateData);
      const nextCategories = snap.categories || [];
      syncCategoryLabelRegistry(nextCategories);
      setCategories(nextCategories);
      setTransactions(sortByCreatedAtDesc(snap.transactions));

      const sortedAnnouncements = sortByCreatedAtDesc(snap.announcements);
      if (initialAnnouncementIdsRef.current === null) {
        initialAnnouncementIdsRef.current = new Set(sortedAnnouncements.map((a) => a.id));
      } else {
        const newest = sortedAnnouncements.find(
          (a) => !initialAnnouncementIdsRef.current?.has(a.id)
        );
        if (newest) {
          initialAnnouncementIdsRef.current.add(newest.id);
          showToast(
            `Pengumuman RT: ${newest.title}`,
            newest.body.slice(0, 120),
            newest.priority === 'urgent',
            true
          );
        }
      }
      setAnnouncements(sortedAnnouncements);

      const sortedEmergencies = sortByCreatedAtDesc(snap.emergencies);
      if (initialEmergencyIdsRef.current === null) {
        initialEmergencyIdsRef.current = new Set(sortedEmergencies.map((e) => e.id));
      } else {
        const newest = sortedEmergencies.find(
          (e) => e.status === 'active' && !initialEmergencyIdsRef.current?.has(e.id)
        );
        if (newest) {
          initialEmergencyIdsRef.current.add(newest.id);
          showToast(
            `DARURAT ${newest.emergencyType.toUpperCase()}: ${newest.houseBlock}`,
            `${newest.reporterName}: ${newest.description || 'Butuh bantuan segera!'}`,
            true,
            false
          );
        }
      }
      setEmergencies(sortedEmergencies);

      const sortedNotifs = sortByCreatedAtDesc(snap.notifications);
      if (currentUser) {
        const currentRegId =
          snap.users.find((u) => u.uid === currentUser.uid)?.registryId || profile?.registryId;
        const myNotifs = sortedNotifs.filter(
          (n) =>
            (n.targetUid === currentUser.uid ||
              (currentRegId && n.targetUid === currentRegId)) &&
            n.type !== 'emergency'
        );
        if (initialNotificationIdsRef.current === null) {
          initialNotificationIdsRef.current = new Set(myNotifs.map((n) => n.id));
        } else {
          const newest = myNotifs.find(
            (n) => !n.isRead && !initialNotificationIdsRef.current?.has(n.id)
          );
          if (newest) {
            initialNotificationIdsRef.current.add(newest.id);
            showToast(newest.title, newest.message, false, true);
          }
        }
      }
      setAllNotifications(sortedNotifs);

      setBannerSlides(snap.slides);
      saveCachedBannerSlides(snap.slides);
      saveCachedSheetSnapshot(snap);
      setHasSyncedSheetOnce(true);
      setSheetInfo((prev) =>
        prev
          ? {
              ...prev,
              lastSyncedAtIso: new Date().toISOString(),
            }
          : prev
      );
    },
    [currentUser, showToast]
  );

  const ensureDefaultSpreadsheetConnected = useCallback(async (): Promise<{
    conn: SheetConnection;
    info: SheetDbInfo;
    snap?: SheetSnapshotData;
  } | null> => {
    const existingConn = getActiveSheetConnection();
    if (existingConn && sheetInfo) {
      return { conn: existingConn, info: sheetInfo };
    }
    const candidateUrl = getDefaultWebAppUrl() || BUILTIN_SHEETS_WEBAPP_URL;
    let info: SheetDbInfo;
    let snapshot: SheetSnapshotData;
    try {
      const res = await fetchWebAppSnapshotAndInfo(candidateUrl, DEFAULT_RT_SETTINGS);
      info = res.info;
      snapshot = res.snapshot;
    } catch (err) {
      if (candidateUrl !== BUILTIN_SHEETS_WEBAPP_URL) {
        clearSavedWebAppUrl();
        const res = await fetchWebAppSnapshotAndInfo(BUILTIN_SHEETS_WEBAPP_URL, DEFAULT_RT_SETTINGS);
        info = res.info;
        snapshot = res.snapshot;
      } else {
        throw err;
      }
    }
    const conn: SheetConnection = {
      mode: 'webapp',
      spreadsheetId: info.spreadsheetId,
      webAppUrl: info.webAppUrl,
    };
    setSheetInfo(info);
    setGoogleConnected(true);
    setGoogleUserEmail('Google Spreadsheet (Apps Script)');
    applySnapshotToState(snapshot);
    return { conn, info, snap: snapshot };
  }, [applySnapshotToState, getActiveSheetConnection, sheetInfo]);

  const requireActiveSheet = useCallback((): SheetConnection | null => {
    if (!sheetInfo?.spreadsheetId) {
      showToast(
        'Database Spreadsheet Belum Terhubung',
        'Hubungkan URL Web App Apps Script Google Spreadsheet RT Anda terlebih dahulu.',
        true
      );
      return null;
    }
    if (sheetInfo.mode === 'oauth') {
      const token = getGoogleAccessToken();
      if (!token) {
        handleExpiredToken();
        return null;
      }
      return {
        mode: 'oauth',
        spreadsheetId: sheetInfo.spreadsheetId,
        accessToken: token,
      };
    }
    if (!sheetInfo.webAppUrl) {
      showToast(
        'URL Web App Belum Lengkap',
        'Tempel ulang URL Web App Google Apps Script di halaman koneksi.',
        true
      );
      return null;
    }
    return {
      mode: 'webapp',
      spreadsheetId: sheetInfo.spreadsheetId,
      webAppUrl: sheetInfo.webAppUrl,
    };
  }, [
    handleExpiredToken,
    sheetInfo?.mode,
    sheetInfo?.spreadsheetId,
    sheetInfo?.webAppUrl,
    showToast,
  ]);

  const refreshSpreadsheetData = useCallback(
    async (overrideConn?: SheetConnection, silent = false) => {
      const conn = overrideConn || getActiveSheetConnection();
      if (!conn) return null;

      if (!silent) setIsSyncing(true);
      try {
        const snap = await fetchAllSheetTables(conn);
        applySnapshotToState(snap);
        return snap;
      } catch (err) {
        if (err instanceof SheetsAuthExpiredError) {
          handleExpiredToken();
        } else if (!silent) {
          setLoginError(
            err instanceof Error
              ? `Gagal membaca Google Spreadsheet: ${err.message}`
              : 'Gagal membaca Google Spreadsheet.'
          );
        }
        return null;
      } finally {
        if (!silent) setIsSyncing(false);
      }
    },
    [applySnapshotToState, getActiveSheetConnection, handleExpiredToken]
  );

  const handleSyncSchemaAndCategories = useCallback(async (): Promise<{
    addedCategories: number;
    totalCategories: number;
  }> => {
    const conn = getActiveSheetConnection();
    if (!conn) {
      throw new Error('Database Google Spreadsheet belum terhubung.');
    }

    setIsSyncing(true);
    try {
      if (conn.mode === 'webapp') {
        if (!conn.webAppUrl) {
          throw new Error('URL Web App Apps Script belum terhubung.');
        }
        await connectWebAppAndEnsureSchema(conn.webAppUrl, rtSettings, { forceSchema: true });
      } else {
        if (!conn.accessToken) {
          handleExpiredToken();
          throw new Error('Sesi akses Google Spreadsheet telah berakhir.');
        }
        await connectAndEnsureSchema(conn.accessToken, conn.spreadsheetId, rtSettings);
      }

      const freshSnap = await fetchAllSheetTables(conn);
      const syncRes = await syncCategoriesToSheet(conn, freshSnap.categories || []);
      if (syncRes.addedCount > 0) {
        const updatedSnap = await fetchAllSheetTables(conn);
        applySnapshotToState(updatedSnap);
      } else {
        applySnapshotToState(freshSnap);
      }
      return {
        addedCategories: syncRes.addedCount,
        totalCategories: syncRes.totalCount,
      };
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        handleExpiredToken();
      }
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, [applySnapshotToState, getActiveSheetConnection, handleExpiredToken, rtSettings]);

  // Sync active user profile/admin changes from fresh sheet snapshots
  useEffect(() => {
    if (!currentUser) return;
    const latestProfile = residents.find((r) => r.uid === currentUser.uid);
    if (latestProfile) {
      setProfile(latestProfile);
      if (typeof latestProfile.elderlyMode === 'boolean') {
        setElderlyMode(latestProfile.elderlyMode);
      }
    }
    const latestAdmin = adminRecords.find((a) => a.uid === currentUser.uid) || null;
    if (latestAdmin) {
      setAdminRecord(latestAdmin);
    }
  }, [currentUser, residents, adminRecords]);

  // Decrypt private profile & health whenever privateDataRecords or currentUser updates
  useEffect(() => {
    if (!currentUser) {
      setPrivateProfile(DEFAULT_PRIVATE_PROFILE);
      setHealthProfile(DEFAULT_HEALTH_PROFILE);
      return;
    }

    let cancelled = false;
    const loadPrivate = async () => {
      const profRec = privateDataRecords.find(
        (p) => p.uid === currentUser.uid && p.docType === 'profile'
      );
      if (profRec?.encryptedPayload) {
        const decrypted = await decryptSensitiveJson<PrivateProfileData>(
          currentUser.uid,
          profRec.encryptedPayload
        );
        if (!cancelled && decrypted) setPrivateProfile(decrypted);
      } else if (!cancelled) {
        setPrivateProfile(DEFAULT_PRIVATE_PROFILE);
      }

      const healthRec = privateDataRecords.find(
        (p) => p.uid === currentUser.uid && p.docType === 'health'
      );
      if (healthRec?.encryptedPayload) {
        const decrypted = await decryptSensitiveJson<PrivateHealthData>(
          currentUser.uid,
          healthRec.encryptedPayload
        );
        if (!cancelled && decrypted) setHealthProfile(decrypted);
      } else if (!cancelled) {
        setHealthProfile(DEFAULT_HEALTH_PROFILE);
      }
    };

    void loadPrivate();
    return () => {
      cancelled = true;
    };
  }, [currentUser, privateDataRecords]);

  // Auto-connect & silently sync Google Spreadsheet in a single round-trip in the background
  useEffect(() => {
    const urlFromLink = extractAndSaveWebAppUrlFromLocation();
    const savedSession = getSavedVerifiedSession();
    const startupWebAppUrl =
      urlFromLink ||
      extractWebAppUrl(savedSession?.webAppUrl || '') ||
      getDefaultWebAppUrl() ||
      BUILTIN_SHEETS_WEBAPP_URL;

    if (!startupWebAppUrl || !isOnline) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        let result: { info: SheetDbInfo; snapshot: SheetSnapshotData };
        try {
          result = await fetchWebAppSnapshotAndInfo(startupWebAppUrl, DEFAULT_RT_SETTINGS);
        } catch (err) {
          if (startupWebAppUrl !== BUILTIN_SHEETS_WEBAPP_URL) {
            clearSavedWebAppUrl();
            result = await fetchWebAppSnapshotAndInfo(
              BUILTIN_SHEETS_WEBAPP_URL,
              DEFAULT_RT_SETTINGS
            );
          } else {
            throw err;
          }
        }
        if (cancelled) return;
        const { info, snapshot: snap } = result;
        setSheetInfo(info);
        setGoogleConnected(true);
        setGoogleUserEmail('Google Spreadsheet (Apps Script)');
        applySnapshotToState(snap);

        if (!savedSession) return;

        const normUser = normalizeUsername(savedSession.username);
        const accData = snap.userAccounts.find(
          (a) =>
            normalizeUsername(a.username) === normUser &&
            (!savedSession.uid || a.uid === savedSession.uid)
        );
        if (!accData) {
          clearVerifiedSession();
          setCurrentUser(null);
          setProfile(null);
          setAdminRecord(null);
          return;
        }

        const existingProf = snap.users.find((u) => u.uid === accData.uid) || null;
        const dbCheck = checkRegistryVerification(snap.registryEntries, {
          uid: accData.uid,
          registryId: accData.registryId || savedSession.registryId || existingProf?.registryId,
          username: normUser,
          fullName: existingProf?.displayName || savedSession.displayName,
          houseBlock: existingProf?.houseBlock,
          expectedRole: savedSession.role,
        });

        if (!dbCheck.ok) {
          clearVerifiedSession();
          setCurrentUser(null);
          setProfile(null);
          setAdminRecord(null);
          setLoginError(dbCheck.reason);
          return;
        }

        const reg = dbCheck.entry;
        const matchedAdmin = snap.admins.find((a) => a.uid === accData.uid) || null;
        const isKoordinator =
          reg.role === 'koordinator' ||
          (reg.role === 'pengurus' && isCoordinatorPosition(reg.pengurusPosition));
        const isPrivileged = reg.role === 'pengurus' || isKoordinator;
        const effectivePos: PengurusPosition = isKoordinator
          ? reg.pengurusPosition && isCoordinatorPosition(reg.pengurusPosition)
            ? reg.pengurusPosition
            : getCoordinatorPositionOptions()[0] || 'pengurus_lain'
          : isPrivileged
          ? reg.pengurusPosition || (matchedAdmin?.role === 'admin' ? 'ketua_rt' : 'pengurus_lain')
          : 'pengurus_lain';
        const effectivePerms = isPrivileged
          ? normalizePengurusPermissions(effectivePos, reg.permissions)
          : undefined;
        const nowIso = new Date().toISOString();

        const verifiedProfile: ResidentPublic = {
          ...(existingProf || {
            uid: accData.uid,
            elderlyMode: false,
            communityId: 'warga_rt',
            createdAt: accData.createdAt || nowIso,
          }),
          uid: accData.uid,
          username: normUser,
          accountRole: isKoordinator ? 'koordinator' : reg.role,
          ...(isPrivileged ? { pengurusPosition: effectivePos, permissions: effectivePerms } : {}),
          registryId: reg.registryId,
          displayName: reg.fullName || existingProf?.displayName || savedSession.displayName,
          houseBlock: reg.houseBlock || existingProf?.houseBlock || '-',
          residentStatus:
            reg.residentStatus ||
            (isKoordinator ? 'non_partisipan' : isPrivileged ? 'pengurus' : 'tetap'),
          familyStatus: reg.familyStatus || existingProf?.familyStatus || 'umum',
          familyStatusLog: existingProf?.familyStatusLog?.length
            ? existingProf.familyStatusLog
            : [`${getCurrentYearMonth()}:${reg.familyStatus || 'umum'}`],
          ...(reg.customTariff || existingProf?.customTariff
            ? { customTariff: reg.customTariff ?? existingProf?.customTariff }
            : {}),
          verificationStatus: 'verified',
          elderlyMode: existingProf?.elderlyMode ?? false,
          communityId: existingProf?.communityId || 'warga_rt',
          updatedAt: existingProf?.updatedAt || nowIso,
        };

        const effectiveAdmin: AdminRoleRecord | null = isPrivileged
          ? matchedAdmin || {
              uid: accData.uid,
              email: usernameToAuthEmail(normUser),
              name: verifiedProfile.displayName,
              role: effectivePos,
              permissions: effectivePerms,
              registryId: reg.registryId,
              createdAt: nowIso,
            }
          : null;

        setIsBootstrappedAdminUser(false);
        setAdminRecord(effectiveAdmin);
        setProfile(verifiedProfile);
        setElderlyMode(verifiedProfile.elderlyMode);
        setCurrentUser({
          uid: verifiedProfile.uid,
          email: usernameToAuthEmail(normUser),
          displayName: verifiedProfile.displayName,
          username: normUser,
          role: reg.role,
        });
        saveVerifiedSession({
          uid: verifiedProfile.uid,
          username: normUser,
          role: reg.role,
          registryId: reg.registryId,
          displayName: verifiedProfile.displayName,
          webAppUrl: info.webAppUrl,
          spreadsheetId: info.spreadsheetId,
          verifiedAtIso: savedSession.verifiedAtIso,
        });
      } catch (err) {
        if (!cancelled && !initialData.initialSheetInfo) {
          setSheetInfo(null);
          setHasSyncedSheetOnce(false);
          setLoginError(
            err instanceof Error
              ? err.message
              : 'Gagal menghubungkan ke Database Google Spreadsheet. Klik "Hubungkan Database" untuk mencoba lagi.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Continuous database verification guard for active verified sessions
  useEffect(() => {
    if (!currentUser || isBootstrappedAdminUser || !sheetInfo?.spreadsheetId) return;
    if (registryEntries.length === 0) return;

    const dbCheck = checkRegistryVerification(registryEntries, {
      uid: currentUser.uid,
      registryId: profile?.registryId,
      username: currentUser.username,
      fullName: profile?.displayName,
      houseBlock: profile?.houseBlock,
    });

    if (!dbCheck.ok) {
      clearVerifiedSession();
      setCurrentUser(null);
      setProfile(null);
      setAdminRecord(null);
      setIsBootstrappedAdminUser(false);
      setSettingsOpen(false);
      setRegistryOpen(false);
      setLoginError(dbCheck.reason);
      showToast('Verifikasi Akun Berubah', dbCheck.reason, true);
    }
  }, [
    currentUser,
    isBootstrappedAdminUser,
    sheetInfo?.spreadsheetId,
    registryEntries,
    profile?.registryId,
    profile?.displayName,
    profile?.houseBlock,
    showToast,
  ]);

  // Periodic background polling of Google Spreadsheet every 25s
  useEffect(() => {
    if (!sheetInfo?.spreadsheetId || !isOnline) return;
    if (sheetInfo.mode === 'oauth' && !googleConnected) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !isMutatingRef.current) {
        void refreshSpreadsheetData(undefined, true);
      }
    }, 25000);
    return () => window.clearInterval(timer);
  }, [googleConnected, sheetInfo?.mode, sheetInfo?.spreadsheetId, isOnline, refreshSpreadsheetData]);

  // Connect via Google Apps Script Web App URL (no Firebase, no OAuth verification errors)
  const handleConnectWebApp = useCallback(
    async (webAppUrlInput: string) => {
      setIsConnectingSheet(true);
      setLoginError(null);
      try {
        const targetUrl =
          extractWebAppUrl(webAppUrlInput || '') ||
          getDefaultWebAppUrl() ||
          BUILTIN_SHEETS_WEBAPP_URL;

        let info: SheetDbInfo;
        try {
          info = await connectWebAppAndEnsureSchema(targetUrl, DEFAULT_RT_SETTINGS, {
            forceSchema: true,
          });
        } catch (err) {
          if (targetUrl !== BUILTIN_SHEETS_WEBAPP_URL) {
            clearSavedWebAppUrl();
            info = await connectWebAppAndEnsureSchema(
              BUILTIN_SHEETS_WEBAPP_URL,
              DEFAULT_RT_SETTINGS,
              { forceSchema: true }
            );
          } else {
            throw err;
          }
        }

        setSheetInfo(info);
        saveCachedSheetInfo(info);
        setGoogleConnected(true);
        setGoogleUserEmail('Google Spreadsheet (Apps Script)');

        const snap = await refreshSpreadsheetData(
          {
            mode: 'webapp',
            spreadsheetId: info.spreadsheetId,
            webAppUrl: info.webAppUrl,
          },
          false
        );
        if (!snap) {
          setSheetInfo(null);
          setHasSyncedSheetOnce(false);
          throw new Error(
            'Berhasil terhubung ke Apps Script, tetapi gagal memuat isi tabel Spreadsheet. Silakan klik "Hubungkan Database" ulang.'
          );
        }

        showToast(
          'Google Spreadsheet Terhubung',
          `Berhasil terhubung ke "${info.spreadsheetTitle}" via Apps Script.`
        );
      } catch (err) {
        setLoginError(
          err instanceof Error
            ? err.message
            : 'Gagal menghubungkan URL Web App Google Apps Script.'
        );
      } finally {
        setIsConnectingSheet(false);
      }
    },
    [refreshSpreadsheetData, showToast]
  );

  // Optional direct GIS Google OAuth connection (requires VITE_GOOGLE_OAUTH_CLIENT_ID)
  const handleGoogleConnect = useCallback(async () => {
    setIsConnectingSheet(true);
    setLoginError(null);
    try {
      const { user, accessToken } = await googleWorkspaceSignIn();
      setGoogleConnected(true);
      setGoogleUserEmail(user.email || null);
      setGoogleDisplayName(user.displayName || null);
      setGoogleUid(user.uid);

      const savedId = getSavedSpreadsheetId();
      if (savedId) {
        try {
          const info = await connectAndEnsureSchema(accessToken, savedId, DEFAULT_RT_SETTINGS);
          setSheetInfo(info);
          saveCachedSheetInfo(info);
          await refreshSpreadsheetData(
            { mode: 'oauth', spreadsheetId: info.spreadsheetId, accessToken },
            true
          );
          return;
        } catch {
          clearSavedSpreadsheetId();
        }
      }

      const discovered = await findAppDatabaseSpreadsheet(accessToken);
      if (discovered) {
        const info = await connectAndEnsureSchema(
          accessToken,
          discovered.spreadsheetId,
          DEFAULT_RT_SETTINGS
        );
        setSheetInfo(info);
        saveCachedSheetInfo(info);
        await refreshSpreadsheetData(
          { mode: 'oauth', spreadsheetId: info.spreadsheetId, accessToken },
          true
        );
      } else {
        setSheetInfo(null);
      }
    } catch (err) {
      setLoginError(formatGoogleAuthError(err, 'connect'));
    } finally {
      setIsConnectingSheet(false);
    }
  }, [refreshSpreadsheetData]);

  const handleGoogleDisconnect = useCallback(async () => {
    setSettingsOpen(false);
    setRegistryOpen(false);
    clearVerifiedSession();
    clearCachedSheetData();
    clearSavedWebAppUrl();
    clearSavedSpreadsheetId();
    await googleWorkspaceSignOut();
    setGoogleConnected(false);
    setGoogleUserEmail(null);
    setGoogleDisplayName(null);
    setGoogleUid(null);
    setSheetInfo(null);
    setHasSyncedSheetOnce(false);
    setCurrentUser(null);
    setProfile(null);
    setAdminRecord(null);
    setIsBootstrappedAdminUser(false);
  }, []);

  const handleCreateSpreadsheet = useCallback(async () => {
    if (!currentUser || !rbac.isFullAdmin) {
      const msg =
        'Pembuatan database Google Spreadsheet hanya dapat dilakukan setelah Admin (Ketua RT) login ke aplikasi.';
      setLoginError(msg);
      showToast('Akses Ditolak', msg, true);
      return;
    }

    const token = getGoogleAccessToken();
    if (!token) {
      handleExpiredToken();
      return;
    }

    setIsConnectingSheet(true);
    setLoginError(null);
    try {
      const info = await createAppDatabaseSpreadsheet(token, DEFAULT_RT_SETTINGS);
      const conn: SheetConnection = {
        mode: 'oauth',
        spreadsheetId: info.spreadsheetId,
        accessToken: token,
      };
      const nowIso = new Date().toISOString();
      const adminToSeed: AdminRoleRecord = adminRecord || {
        uid: currentUser.uid,
        email: googleUserEmail || currentUser.email || 'admin@siskeurt12.id',
        name: profile?.displayName || googleDisplayName || 'Ketua RT',
        role: 'ketua_rt',
        permissions: [...ALL_RBAC_PERMISSIONS],
        createdAt: nowIso,
      };
      const profileToSeed: ResidentPublic = profile || {
        uid: currentUser.uid,
        accountRole: 'pengurus',
        pengurusPosition: 'ketua_rt',
        permissions: [...ALL_RBAC_PERMISSIONS],
        displayName: googleDisplayName || 'Ketua RT',
        houseBlock: 'FF2/2',
        residentStatus: 'pengurus',
        familyStatus: 'umum',
        familyStatusLog: [`${getCurrentYearMonth()}:umum`],
        elderlyMode: false,
        communityId: 'warga_rt',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      await Promise.all([
        upsertSheetRowsByKey(conn, SHEET_TABS.ADMINS, [adminRecordToRow(adminToSeed)]),
        upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [userProfileToRow(profileToSeed)]),
      ]);

      setSheetInfo(info);
      setAdminRecord(adminToSeed);
      setProfile(profileToSeed);
      await refreshSpreadsheetData(conn, true);
      showToast(
        'Google Spreadsheet Siap',
        `Database "${info.spreadsheetTitle}" berhasil dibuat dan terhubung.`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        handleExpiredToken();
      } else {
        const msg =
          err instanceof Error
            ? `Gagal membuat Spreadsheet: ${err.message}`
            : 'Gagal membuat Spreadsheet.';
        setLoginError(msg);
        showToast('Gagal Membuat Spreadsheet', msg, true);
      }
    } finally {
      setIsConnectingSheet(false);
    }
  }, [
    currentUser,
    rbac.isFullAdmin,
    adminRecord,
    profile,
    googleUserEmail,
    googleDisplayName,
    refreshSpreadsheetData,
    showToast,
    handleExpiredToken,
  ]);

  const handleConnectSpreadsheetById = useCallback(
    async (idOrUrl: string) => {
      const token = getGoogleAccessToken();
      if (!token) {
        const msg = 'Mode OAuth memerlukan login Google terlebih dahulu.';
        setLoginError(msg);
        showToast('Google Belum Terhubung', msg, true);
        return;
      }
      const spreadsheetId = extractSpreadsheetId(idOrUrl);
      if (!spreadsheetId) {
        const msg = 'Masukkan URL atau ID Google Spreadsheet yang valid.';
        setLoginError(msg);
        showToast('URL/ID Tidak Valid', msg, true);
        return;
      }

      setIsConnectingSheet(true);
      setLoginError(null);
      try {
        const info = await connectAndEnsureSchema(token, spreadsheetId, DEFAULT_RT_SETTINGS);
        setSheetInfo(info);
        await refreshSpreadsheetData(
          { mode: 'oauth', spreadsheetId: info.spreadsheetId, accessToken: token },
          true
        );
        showToast(
          'Spreadsheet Terhubung',
          `Berhasil terhubung ke "${info.spreadsheetTitle}".`
        );
      } catch (err) {
        if (err instanceof SheetsAuthExpiredError) {
          handleExpiredToken();
        } else {
          const msg =
            err instanceof Error
              ? `Gagal membuka Spreadsheet: ${err.message}`
              : 'Gagal membuka Spreadsheet.';
          setLoginError(msg);
          showToast('Gagal Membuka Spreadsheet', msg, true);
        }
      } finally {
        setIsConnectingSheet(false);
      }
    },
    [refreshSpreadsheetData, showToast, handleExpiredToken]
  );

  // Offline emergency snapshot
  useEffect(() => {
    if (!profile) return;
    const summaryParts = [
      healthProfile.bloodType && healthProfile.bloodType !== 'Belum diketahui'
        ? `Gol. Darah ${healthProfile.bloodType}`
        : '',
      healthProfile.allergies ? `Alergi: ${healthProfile.allergies}` : '',
      healthProfile.chronicConditions ? `Riwayat: ${healthProfile.chronicConditions}` : '',
      healthProfile.medications ? `Obat: ${healthProfile.medications}` : '',
    ].filter(Boolean);

    saveOfflineSnapshot({
      updatedAtIso: new Date().toISOString(),
      residentName: profile.displayName,
      houseBlock: profile.houseBlock,
      medicalSummary: summaryParts.join(' · '),
      emergencyContact:
        privateProfile.emergencyContactName && privateProfile.emergencyContactPhone
          ? `${privateProfile.emergencyContactName} (${privateProfile.emergencyContactPhone})`
          : '',
      rtSettings,
      recentTransactions: transactions.slice(0, 10),
      activeEmergencies: emergencies.filter((e) => e.status !== 'resolved'),
    });
  }, [profile, healthProfile, privateProfile, rtSettings, transactions, emergencies]);

  // Auto-sync offline queue to Google Sheets when back online
  const flushOfflineQueue = useCallback(async () => {
    const conn = getActiveSheetConnection();
    if (!isOnline || !currentUser || !profile || !conn || !sheetInfo) return;
    const queue = getOfflineQueue();
    if (queue.length === 0) return;

    let syncedCount = 0;
    const nowIso = new Date().toISOString();
    for (const item of queue) {
      try {
        if (item.kind === 'dues_submission') {
          const tx: KasTransaction = {
            id: generateRecordId('tx'),
            ...(item.payload as Omit<KasTransaction, 'id'>),
            createdAt: item.createdAtIso || nowIso,
            updatedAt: nowIso,
          };
          await appendSheetRows(conn, SHEET_TABS.TRANSACTIONS, [transactionToRow(tx)]);
          removeOfflineAction(item.localId);
          syncedCount++;
        } else if (item.kind === 'emergency_alert') {
          const em: EmergencyAlert = {
            id: generateRecordId('em'),
            ...(item.payload as Omit<EmergencyAlert, 'id'>),
            createdAt: item.createdAtIso || nowIso,
            updatedAt: nowIso,
          };
          await appendSheetRows(conn, SHEET_TABS.EMERGENCIES, [emergencyToRow(em)]);
          removeOfflineAction(item.localId);
          syncedCount++;
        }
      } catch (err) {
        if (err instanceof SheetsAuthExpiredError) {
          handleExpiredToken();
          break;
        }
      }
    }
    setOfflineQueueCount(getOfflineQueue().length);
    if (syncedCount > 0) {
      await refreshSpreadsheetData(conn, true);
      showToast(
        'Sinkronisasi Otomatis Berhasil',
        `${syncedCount} data dari mode offline telah tersimpan ke Google Spreadsheet.`
      );
    }
  }, [
    isOnline,
    currentUser,
    profile,
    sheetInfo,
    getActiveSheetConnection,
    refreshSpreadsheetData,
    showToast,
    handleExpiredToken,
  ]);

  const handleLoginWithCredentials = async (data: {
    username: string;
    password: string;
  }) => {
    setIsLoggingIn(true);
    setLoginError(null);
    const normalizedUsername = normalizeUsername(data.username);

    try {
      const ensured = await ensureDefaultSpreadsheetConnected();
      if (!ensured) {
        setLoginError(
          'Gagal menghubungkan ke Database Google Spreadsheet RT. Periksa koneksi internet Anda.'
        );
        return;
      }
      const { conn, info: activeSheetInfo } = ensured;

      if (!isValidUsername(normalizedUsername)) {
        setLoginError(
          'Format username tidak valid. Gunakan 3–30 karakter huruf, angka, _ atau -.'
        );
        return;
      }

      const cachedMatch = userAccounts.find(
        (a) => normalizeUsername(a.username) === normalizedUsername
      );
      const canUseCachedFastLogin =
        cachedMatch?.passwordHash && registryEntries.length > 0
          ? await verifyPassword(data.password, cachedMatch.passwordHash)
          : false;

      const freshSnap =
        ensured.snap ||
        (canUseCachedFastLogin ? null : await refreshSpreadsheetData(conn, true));
      const activeAccounts = freshSnap?.userAccounts || userAccounts;
      const activeUsers = freshSnap?.users || residents;
      const activeAdmins = freshSnap?.admins || adminRecords;
      const activeRegistry = freshSnap?.registryEntries || registryEntries;

      const accData = activeAccounts.find(
        (a) => normalizeUsername(a.username) === normalizedUsername
      );
      if (!accData) {
        setLoginError(
          `Username "${normalizedUsername}" belum terdaftar di Google Spreadsheet. Silakan daftar akun terlebih dahulu pada tab Daftar Akun.`
        );
        return;
      }

      if (!accData.passwordHash) {
        setLoginError(
          'Akun ini belum memiliki hash sandi di Spreadsheet. Pengurus dapat mereset klaim akun pada Database Warga agar Anda bisa mendaftar ulang.'
        );
        return;
      }

      const passwordValid = canUseCachedFastLogin
        ? true
        : await verifyPassword(data.password, accData.passwordHash);
      if (!passwordValid) {
        setLoginError('Username atau sandi salah. Silakan periksa kembali.');
        return;
      }

      if (canUseCachedFastLogin && !freshSnap) {
        void refreshSpreadsheetData(conn, true);
      }

      let userProf = activeUsers.find((u) => u.uid === accData.uid) || null;
      const dbCheck = checkRegistryVerification(activeRegistry, {
        uid: accData.uid,
        registryId: accData.registryId || userProf?.registryId,
        username: normalizedUsername,
        fullName: userProf?.displayName,
        houseBlock: userProf?.houseBlock,
      });

      if (!dbCheck.ok) {
        setLoginError(dbCheck.reason);
        return;
      }

      const reg = dbCheck.entry;
      const matchedAdmin = activeAdmins.find((a) => a.uid === accData.uid) || null;
      const isKoordinator =
        reg.role === 'koordinator' ||
        (reg.role === 'pengurus' && isCoordinatorPosition(reg.pengurusPosition));
      const isPrivileged = reg.role === 'pengurus' || isKoordinator;
      const effectiveAccountRole: LoginRole = isKoordinator ? 'koordinator' : reg.role;
      const effectivePos: PengurusPosition = isKoordinator
        ? reg.pengurusPosition && isCoordinatorPosition(reg.pengurusPosition)
          ? reg.pengurusPosition
          : getCoordinatorPositionOptions()[0] || 'pengurus_lain'
        : isPrivileged
        ? reg.pengurusPosition ||
          (matchedAdmin?.role && matchedAdmin.role !== 'admin'
            ? matchedAdmin.role
            : 'ketua_rt')
        : 'pengurus_lain';
      const effectivePerms = isPrivileged
        ? normalizePengurusPermissions(effectivePos, reg.permissions)
        : undefined;
      const nowIso = new Date().toISOString();

      if (!userProf) {
        userProf = {
          uid: accData.uid,
          username: normalizedUsername,
          accountRole: effectiveAccountRole,
          ...(isPrivileged ? { pengurusPosition: effectivePos, permissions: effectivePerms } : {}),
          registryId: reg.registryId,
          displayName: reg.fullName,
          houseBlock: reg.houseBlock,
          residentStatus:
            reg.residentStatus ||
            (isKoordinator ? 'non_partisipan' : isPrivileged ? 'pengurus' : 'tetap'),
          familyStatus: reg.familyStatus || 'umum',
          familyStatusLog: [`${getCurrentYearMonth()}:${reg.familyStatus || 'umum'}`],
          ...(reg.customTariff ? { customTariff: reg.customTariff } : {}),
          verificationStatus: 'verified',
          elderlyMode: false,
          communityId: 'warga_rt',
          createdAt: accData.createdAt || nowIso,
          updatedAt: nowIso,
        };
      } else {
        userProf = {
          ...userProf,
          username: normalizedUsername,
          accountRole: effectiveAccountRole,
          ...(isPrivileged
            ? { pengurusPosition: effectivePos, permissions: effectivePerms }
            : { pengurusPosition: undefined, permissions: undefined }),
          registryId: reg.registryId,
          displayName: reg.fullName || userProf.displayName,
          houseBlock: reg.houseBlock || userProf.houseBlock,
          residentStatus:
            reg.residentStatus ||
            userProf.residentStatus ||
            (isKoordinator ? 'non_partisipan' : isPrivileged ? 'pengurus' : 'tetap'),
          familyStatus: reg.familyStatus || userProf.familyStatus || 'umum',
          customTariff: reg.customTariff,
          verificationStatus: 'verified',
        };
      }

      const effectiveAdmin: AdminRoleRecord | null = isPrivileged
        ? matchedAdmin || {
            uid: accData.uid,
            email: usernameToAuthEmail(normalizedUsername),
            name: userProf.displayName,
            role: effectivePos,
            permissions: effectivePerms,
            registryId: reg.registryId,
            createdAt: accData.createdAt || nowIso,
          }
        : null;

      setIsBootstrappedAdminUser(false);
      setAdminRecord(effectiveAdmin);
      setProfile(userProf);
      if (typeof userProf.elderlyMode === 'boolean') {
        setElderlyMode(userProf.elderlyMode);
      }
      setCurrentUser({
        uid: userProf.uid,
        email: usernameToAuthEmail(normalizedUsername),
        displayName: userProf.displayName,
        username: normalizedUsername,
        role: reg.role,
      });
      saveVerifiedSession({
        uid: userProf.uid,
        username: normalizedUsername,
        role: reg.role,
        registryId: reg.registryId,
        displayName: userProf.displayName,
        webAppUrl: activeSheetInfo.webAppUrl,
        spreadsheetId: activeSheetInfo.spreadsheetId,
        verifiedAtIso: nowIso,
      });
      initialNotificationIdsRef.current = null;
      showToast(
        'Selamat Datang',
        'Anda Berhasil Masuk aplikasi'
      );
    } catch (err) {
      setLoginError(
        err instanceof Error ? `Gagal masuk: ${err.message}` : 'Gagal masuk ke sistem.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleBootstrapFirstAdmin = async (data: {
    fullName: string;
    houseBlock: string;
    username: string;
    password: string;
  }) => {
    setIsLoggingIn(true);
    setLoginError(null);
    const normalizedUsername = normalizeUsername(data.username);

    if (!isValidUsername(normalizedUsername)) {
      setLoginError('Username harus 3–30 karakter (huruf kecil, angka, _ atau -).');
      setIsLoggingIn(false);
      return;
    }

    try {
      const conn = getActiveSheetConnection();
      if (!conn || !sheetInfo) {
        setLoginError('Hubungkan Google Spreadsheet terlebih dahulu.');
        return;
      }

      const freshSnap = await refreshSpreadsheetData(conn, true);
      const hasExistingData =
        (freshSnap?.admins.length || 0) > 0 ||
        (freshSnap?.users.length || 0) > 0 ||
        (freshSnap?.registryEntries.length || 0) > 0;

      if (hasExistingData) {
        setLoginError(
          'Database Spreadsheet sudah memiliki data pengurus/warga. Silakan masuk menggunakan Username & Sandi yang terdaftar.'
        );
        return;
      }

      isMutatingRef.current = true;
      const newUid = generateRecordId('adm');
      const registryId = await computeResidentRegistryId(data.fullName, data.houseBlock);
      const nowIso = new Date().toISOString();
      const passwordHash = await hashPassword(data.password);

      const newRegistry: ResidentRegistryEntry = {
        registryId,
        fullName: data.fullName.trim().slice(0, 80),
        houseBlock: data.houseBlock.trim().slice(0, 30),
        role: 'pengurus',
        pengurusPosition: 'ketua_rt',
        permissions: [...ALL_RBAC_PERMISSIONS],
        residentStatus: 'pengurus',
        familyStatus: 'umum',
        verificationStatus: 'verified',
        claimedUid: newUid,
        claimedUsername: normalizedUsername,
        communityId: 'warga_rt',
        createdBy: newUid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const accountLookup: UserAccountLookup = {
        uid: newUid,
        username: normalizedUsername,
        role: 'pengurus',
        registryId,
        passwordHash,
        createdAt: nowIso,
      };

      const newProfile: ResidentPublic = {
        uid: newUid,
        username: normalizedUsername,
        accountRole: 'pengurus',
        pengurusPosition: 'ketua_rt',
        permissions: [...ALL_RBAC_PERMISSIONS],
        registryId,
        displayName: newRegistry.fullName,
        houseBlock: newRegistry.houseBlock,
        residentStatus: 'pengurus',
        familyStatus: 'umum',
        familyStatusLog: [`${getCurrentYearMonth()}:umum`],
        verificationStatus: 'verified',
        elderlyMode: false,
        communityId: 'warga_rt',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const newAdmin: AdminRoleRecord = {
        uid: newUid,
        email: usernameToAuthEmail(normalizedUsername),
        name: newRegistry.fullName,
        role: 'ketua_rt',
        permissions: [...ALL_RBAC_PERMISSIONS],
        registryId,
        createdAt: nowIso,
      };

      await Promise.all([
        upsertSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, [
          registryEntryToRow(newRegistry),
        ]),
        upsertSheetRowsByKey(conn, SHEET_TABS.USER_ACCOUNTS, [
          userAccountToRow(accountLookup),
        ]),
        upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [userProfileToRow(newProfile)]),
        upsertSheetRowsByKey(conn, SHEET_TABS.ADMINS, [adminRecordToRow(newAdmin)]),
      ]);

      await refreshSpreadsheetData(conn, true);
      setIsBootstrappedAdminUser(false);
      setAdminRecord(newAdmin);
      setProfile(newProfile);
      setCurrentUser({
        uid: newUid,
        email: usernameToAuthEmail(normalizedUsername),
        displayName: newProfile.displayName,
        username: normalizedUsername,
        role: 'pengurus',
      });
      saveVerifiedSession({
        uid: newUid,
        username: normalizedUsername,
        role: 'pengurus',
        registryId,
        displayName: newProfile.displayName,
        webAppUrl: sheetInfo.webAppUrl,
        spreadsheetId: sheetInfo.spreadsheetId,
        verifiedAtIso: nowIso,
      });
      setActiveTab('beranda');
      initialNotificationIdsRef.current = null;
    } catch (err) {
      setLoginError(
        err instanceof Error ? `Gagal membuat Admin pertama: ${err.message}` : 'Gagal membuat akun.'
      );
    } finally {
      isMutatingRef.current = false;
      setIsLoggingIn(false);
    }
  };

  const handleRegisterAccount = async (data: {
    fullName: string;
    houseBlock: string;
    username: string;
    password: string;
  }): Promise<{
    role: LoginRole;
    username: string;
    fullName: string;
    pengurusPosition?: PengurusPosition;
    autoConnected?: boolean;
  } | null> => {
    setIsLoggingIn(true);
    setLoginError(null);

    const normalizedUsername = normalizeUsername(data.username);
    if (!isValidUsername(normalizedUsername)) {
      setLoginError('Username harus 3–30 karakter (huruf kecil, angka, _ atau -).');
      setIsLoggingIn(false);
      return null;
    }

    try {
      const ensured = await ensureDefaultSpreadsheetConnected();
      if (!ensured) {
        setLoginError(
          'Gagal menghubungkan ke Database Google Spreadsheet RT. Periksa koneksi internet Anda.'
        );
        return null;
      }
      const { conn, info: activeSheetInfo } = ensured;

      const freshSnap = await refreshSpreadsheetData(conn, true);
      const activeRegistry = freshSnap?.registryEntries || registryEntries;
      const activeAccounts = freshSnap?.userAccounts || userAccounts;

      const computedId = await computeResidentRegistryId(data.fullName, data.houseBlock);
      const reg = findMatchingRegistryEntry(
        activeRegistry,
        data.fullName,
        data.houseBlock,
        computedId
      );

      if (!reg) {
        setLoginError(
          'Pendaftaran ditolak: Nama Lengkap dan Blok Rumah tidak sesuai atau tidak ditemukan di Database Warga.'
        );
        return null;
      }

      if (reg.verificationStatus === 'rejected') {
        setLoginError(
          `Pendaftaran ditolak: Data "${reg.fullName}" (${reg.houseBlock}) dinonaktifkan pada Database Warga. Hubungi Pengurus RT.`
        );
        return null;
      }

      if (reg.claimedUid) {
        setLoginError(
          `Akun untuk ${reg.fullName} (${reg.houseBlock}) sudah terdaftar dengan username "${
            reg.claimedUsername || '-'
          }". Silakan langsung masuk menggunakan username dan sandi Anda.`
        );
        return null;
      }

      const existingAccount = activeAccounts.find(
        (a) => normalizeUsername(a.username) === normalizedUsername
      );
      if (existingAccount) {
        setLoginError(
          `Username "${normalizedUsername}" sudah digunakan. Silakan pilih username lain.`
        );
        return null;
      }

      isMutatingRef.current = true;
      const newUid = generateRecordId('usr');
      const nowIso = new Date().toISOString();
      const passwordHash = await hashPassword(data.password);
      const isKoordinatorReg =
        reg.role === 'koordinator' ||
        (reg.role === 'pengurus' && isCoordinatorPosition(reg.pengurusPosition));
      const isPrivilegedReg = reg.role === 'pengurus' || isKoordinatorReg;
      const effectiveRegRole: LoginRole = isKoordinatorReg ? 'koordinator' : reg.role;
      const regPosition: PengurusPosition = isKoordinatorReg
        ? reg.pengurusPosition && isCoordinatorPosition(reg.pengurusPosition)
          ? reg.pengurusPosition
          : getCoordinatorPositionOptions()[0] || 'pengurus_lain'
        : reg.pengurusPosition || 'pengurus_lain';
      const hasExplicitRegPerms = Array.isArray(reg.permissions);
      const regPerms = isPrivilegedReg
        ? normalizePengurusPermissions(regPosition, reg.permissions)
        : undefined;

      const accountLookup: UserAccountLookup = {
        uid: newUid,
        username: normalizedUsername,
        role: effectiveRegRole,
        registryId: reg.registryId,
        passwordHash,
        createdAt: nowIso,
      };

      const newProfile: ResidentPublic = {
        uid: newUid,
        username: normalizedUsername,
        accountRole: effectiveRegRole,
        ...(isPrivilegedReg
          ? {
              pengurusPosition: regPosition,
              permissions: regPerms,
            }
          : {}),
        registryId: reg.registryId,
        displayName: reg.fullName,
        houseBlock: reg.houseBlock,
        residentStatus:
          reg.residentStatus ||
          (isKoordinatorReg ? 'non_partisipan' : effectiveRegRole === 'pengurus' ? 'pengurus' : 'tetap'),
        familyStatus: reg.familyStatus || 'umum',
        familyStatusLog: [`${getCurrentYearMonth()}:${reg.familyStatus || 'umum'}`],
        ...(reg.customTariff ? { customTariff: reg.customTariff } : {}),
        verificationStatus: 'verified',
        elderlyMode: false,
        communityId: 'warga_rt',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const updatedRegistry: ResidentRegistryEntry = {
        ...reg,
        role: effectiveRegRole,
        verificationStatus: 'verified',
        claimedUid: newUid,
        claimedUsername: normalizedUsername,
        updatedAt: nowIso,
      };

      const newAdminRec: AdminRoleRecord | null = isPrivilegedReg
        ? {
            uid: newUid,
            email: usernameToAuthEmail(normalizedUsername),
            name: reg.fullName,
            role: regPosition,
            ...(hasExplicitRegPerms && !isKoordinatorReg
              ? { permissions: reg.permissions }
              : { permissions: regPerms }),
            registryId: reg.registryId,
            createdAt: nowIso,
          }
        : null;

      await Promise.all([
        upsertSheetRowsByKey(conn, SHEET_TABS.USER_ACCOUNTS, [userAccountToRow(accountLookup)]),
        upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [userProfileToRow(newProfile)]),
        upsertSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, [
          registryEntryToRow(updatedRegistry),
        ]),
        ...(newAdminRec
          ? [upsertSheetRowsByKey(conn, SHEET_TABS.ADMINS, [adminRecordToRow(newAdminRec)])]
          : []),
      ]);

      await refreshSpreadsheetData(conn, true);

      // Pengguna yang sudah terverifikasi otomatis masuk & terhubung ke Spreadsheet
      setIsBootstrappedAdminUser(false);
      setAdminRecord(newAdminRec);
      setProfile(newProfile);
      setElderlyMode(false);
      setCurrentUser({
        uid: newUid,
        email: usernameToAuthEmail(normalizedUsername),
        displayName: newProfile.displayName,
        username: normalizedUsername,
        role: effectiveRegRole,
      });
      saveVerifiedSession({
        uid: newUid,
        username: normalizedUsername,
        role: effectiveRegRole,
        registryId: reg.registryId,
        displayName: newProfile.displayName,
        webAppUrl: activeSheetInfo.webAppUrl,
        spreadsheetId: activeSheetInfo.spreadsheetId,
        verifiedAtIso: nowIso,
      });
      setActiveTab('beranda');
      initialNotificationIdsRef.current = null;
      if (!localStorage.getItem(`kaswarga_seen_intro_${newUid}`)) {
        setShowNewUserBanner(true);
      }
      showToast(
        'Pendaftaran Berhasil',
        `${reg.fullName} (${reg.houseBlock}) terdaftar sebagai ${getLoginRoleLabel(
          effectiveRegRole
        )} dan terhubung ke "${activeSheetInfo.spreadsheetTitle}".`
      );

      return {
        role: effectiveRegRole,
        username: normalizedUsername,
        fullName: reg.fullName,
        pengurusPosition: isPrivilegedReg ? regPosition : undefined,
        autoConnected: true,
      };
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        handleExpiredToken();
      } else {
        setLoginError(
          err instanceof Error ? `Pendaftaran ditolak: ${err.message}` : 'Pendaftaran akun gagal.'
        );
      }
      return null;
    } finally {
      isMutatingRef.current = false;
      setIsLoggingIn(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      let token = getGoogleAccessToken();
      let activeUid = googleUid;
      let activeEmail = googleUserEmail;
      let activeDisplayName = googleDisplayName;

      if (!token || !activeUid) {
        const authResult = await googleWorkspaceSignIn();
        token = authResult.accessToken;
        activeUid = authResult.user.uid;
        activeEmail = authResult.user.email || null;
        activeDisplayName = authResult.user.displayName || null;
        setGoogleConnected(true);
        setGoogleUserEmail(activeEmail);
        setGoogleDisplayName(activeDisplayName);
        setGoogleUid(activeUid);
      }

      let activeSheet = sheetInfo;
      if (!activeSheet?.spreadsheetId) {
        const savedId = getSavedSpreadsheetId();
        if (savedId) {
          try {
            activeSheet = await connectAndEnsureSchema(token, savedId, DEFAULT_RT_SETTINGS);
            setSheetInfo(activeSheet);
          } catch {
            clearSavedSpreadsheetId();
          }
        }
        if (!activeSheet?.spreadsheetId) {
          const discovered = await findAppDatabaseSpreadsheet(token);
          if (discovered) {
            activeSheet = await connectAndEnsureSchema(
              token,
              discovered.spreadsheetId,
              DEFAULT_RT_SETTINGS
            );
            setSheetInfo(activeSheet);
          }
        }
      }

      const emailLower = (activeEmail || '').toLowerCase();
      const isBootstrappedEmail = BOOTSTRAPPED_ADMIN_EMAILS.includes(emailLower);

      let activeAdmins = adminRecords;
      let activeUsers = residents;
      let activeRegistry = registryEntries;

      if (activeSheet?.spreadsheetId) {
        const conn: SheetConnection =
          activeSheet.mode === 'webapp'
            ? {
                mode: 'webapp',
                spreadsheetId: activeSheet.spreadsheetId,
                webAppUrl: activeSheet.webAppUrl,
              }
            : {
                mode: 'oauth',
                spreadsheetId: activeSheet.spreadsheetId,
                accessToken: token,
              };
        const freshSnap = await refreshSpreadsheetData(conn, true);
        if (freshSnap) {
          activeAdmins = freshSnap.admins;
          activeUsers = freshSnap.users;
          activeRegistry = freshSnap.registryEntries;
        }
      }

      const existingAdmin =
        activeAdmins.find(
          (a) => a.uid === activeUid || a.email.toLowerCase() === emailLower
        ) || null;
      const isEmptyDatabase =
        Boolean(activeSheet?.spreadsheetId) &&
        activeUsers.length === 0 &&
        activeRegistry.length === 0;

      if (!activeSheet?.spreadsheetId && !isBootstrappedEmail) {
        setLoginError(
          'Database Spreadsheet belum dibuat dan akun Google ini bukan Admin Utama. Tempel URL/ID Spreadsheet RT yang sudah ada atau masuk menggunakan akun Google Admin Utama (Ketua RT).'
        );
        return;
      }

      if (activeSheet?.spreadsheetId && !isBootstrappedEmail && !existingAdmin && !isEmptyDatabase) {
        setLoginError(
          'Akun Google ini belum terdaftar sebagai Admin Pengurus di Spreadsheet. Silakan masuk menggunakan Username & Sandi Pengurus atau minta Ketua RT menambahkan data Anda.'
        );
        return;
      }

      if (activeRegistry.length > 0 && !isEmptyDatabase) {
        const regCheck = checkRegistryVerification(activeRegistry, {
          uid: existingAdmin?.uid || activeUid,
          registryId: existingAdmin?.registryId,
          fullName: existingAdmin?.name || activeDisplayName || undefined,
          expectedRole: 'pengurus',
        });
        if (!regCheck.ok && !isBootstrappedEmail) {
          setLoginError(regCheck.reason);
          return;
        }
      }

      const targetUid = existingAdmin?.uid || activeUid;
      const nowIso = new Date().toISOString();
      const finalAdmin: AdminRoleRecord = existingAdmin || {
        uid: targetUid,
        email: activeEmail || 'admin@siskeurt12.id',
        name: activeDisplayName || 'Ketua RT',
        role: 'ketua_rt',
        permissions: [...ALL_RBAC_PERMISSIONS],
        createdAt: nowIso,
      };
      const resolvedPosition: PengurusPosition =
        finalAdmin.role === 'admin' || !finalAdmin.role ? 'ketua_rt' : finalAdmin.role;
      const userProf: ResidentPublic = activeUsers.find((u) => u.uid === targetUid) || {
        uid: targetUid,
        accountRole: 'pengurus',
        pengurusPosition: resolvedPosition,
        permissions: finalAdmin.permissions || [...ALL_RBAC_PERMISSIONS],
        displayName: finalAdmin.name || activeDisplayName || 'Ketua RT',
        houseBlock: 'FF3/5',
        residentStatus: 'pengurus',
        familyStatus: 'umum',
        familyStatusLog: [`${getCurrentYearMonth()}:umum`],
        verificationStatus: 'verified',
        elderlyMode: false,
        communityId: 'warga_rt',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setIsBootstrappedAdminUser(isBootstrappedEmail || isEmptyDatabase || !activeSheet?.spreadsheetId);
      setAdminRecord(finalAdmin);
      setProfile(userProf);
      if (typeof userProf.elderlyMode === 'boolean') {
        setElderlyMode(userProf.elderlyMode);
      }
      setCurrentUser({
        uid: userProf.uid,
        email: activeEmail || '',
        displayName: userProf.displayName,
        username: userProf.username,
        role: 'pengurus',
      });
      setActiveTab('beranda');
      if (!localStorage.getItem(`kaswarga_seen_intro_${userProf.uid}`)) {
        setShowNewUserBanner(true);
      }
      initialNotificationIdsRef.current = null;
      showToast(
        'Selamat Datang',
        'Anda Berhasil Masuk dan Selamat menggunakan aplikasi'
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        handleExpiredToken();
      } else {
        setLoginError(formatGoogleAuthError(err, 'admin'));
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    clearVerifiedSession();
    setSettingsOpen(false);
    setRegistryOpen(false);
    setCurrentUser(null);
    setProfile(null);
    setAdminRecord(null);
    setIsBootstrappedAdminUser(false);
    initialNotificationIdsRef.current = null;
  };

  const handleToggleElderlyMode = async () => {
    const next = !elderlyMode;
    setElderlyMode(next);
    const conn = getActiveSheetConnection();
    if (currentUser && profile && conn) {
      try {
        const updated: ResidentPublic = {
          ...profile,
          elderlyMode: next,
          updatedAt: new Date().toISOString(),
        };
        await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [userProfileToRow(updated)]);
        setProfile(updated);
      } catch (err) {
        if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      }
    }
  };

  const handleSubmitDues = async (data: {
    category: TransactionCategory;
    title: string;
    amount: number;
    billingMonth: string;
    paymentMethod: PaymentMethod;
    proofImageData: string;
    notes: string;
  }) => {
    if (!currentUser || !profile) return;
    if (isCoordinatorPosition(rbac.position)) {
      throw new Error('Akun jabatan Anda tidak memiliki kewajiban membayar iuran RT.');
    }

    const selectedCategory = data.category || 'iuran_rt';
    const payload = {
      type: 'income' as const,
      category: selectedCategory,
      title: data.title.slice(0, 120),
      amount: data.amount,
      billingMonth: data.billingMonth,
      residentUid: currentUser.uid,
      residentName: profile.displayName.slice(0, 80),
      houseBlock: profile.houseBlock.slice(0, 30),
      familyStatus: isResidentDuesCategory(selectedCategory)
        ? getResidentFamilyStatusForMonth(profile, data.billingMonth, transactions)
        : undefined,
      paymentMethod: data.paymentMethod,
      proofImageData: data.proofImageData || '',
      status: 'pending' as const,
      verifiedBy: '',
      rejectionReason: '',
      notes: data.notes.slice(0, 300),
      communityId: 'warga_rt',
      createdByUid: currentUser.uid,
    };

    if (!isOnline) {
      enqueueOfflineAction({ kind: 'dues_submission', payload });
      setOfflineQueueCount(getOfflineQueue().length);
      return;
    }

    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const newTx: KasTransaction = {
        id: generateRecordId('tx'),
        ...payload,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await appendSheetRows(conn, SHEET_TABS.TRANSACTIONS, [transactionToRow(newTx)]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleSubmitDuesBatch = async (
    items: Array<{
      category: TransactionCategory;
      title: string;
      amount: number;
      billingMonth: string;
      paymentMethod: PaymentMethod;
      proofImageData: string;
      notes: string;
    }>
  ) => {
    if (!currentUser || !profile || items.length === 0) return;
    if (isCoordinatorPosition(rbac.position)) {
      throw new Error('Akun jabatan Anda tidak memiliki kewajiban membayar iuran RT.');
    }

    const payloads = items.map((data) => {
      const selectedCategory = data.category || 'iuran_rt';
      return {
        type: 'income' as const,
        category: selectedCategory,
        title: data.title.slice(0, 120),
        amount: data.amount,
        billingMonth: data.billingMonth,
        residentUid: currentUser.uid,
        residentName: profile.displayName.slice(0, 80),
        houseBlock: profile.houseBlock.slice(0, 30),
        familyStatus: isResidentDuesCategory(selectedCategory)
          ? getResidentFamilyStatusForMonth(profile, data.billingMonth, transactions)
          : undefined,
        paymentMethod: data.paymentMethod,
        proofImageData: data.proofImageData || '',
        status: 'pending' as const,
        verifiedBy: '',
        rejectionReason: '',
        notes: data.notes.slice(0, 300),
        communityId: 'warga_rt',
        createdByUid: currentUser.uid,
      };
    });

    if (!isOnline) {
      for (const payload of payloads) {
        enqueueOfflineAction({ kind: 'dues_submission', payload });
      }
      setOfflineQueueCount(getOfflineQueue().length);
      return;
    }

    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const rows = payloads.map((payload) => {
        const newTx: KasTransaction = {
          id: generateRecordId('tx'),
          ...payload,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        return transactionToRow(newTx);
      });
      await appendSheetRows(conn, SHEET_TABS.TRANSACTIONS, rows);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAdminCreateTransaction = async (data: {
    type: 'income' | 'expense';
    category: TransactionCategory;
    title: string;
    amount: number;
    billingMonth: string;
    paymentMethod: PaymentMethod;
    proofImageData?: string;
    notes: string;
    residentUid?: string;
    residentName?: string;
    houseBlock?: string;
    familyStatus?: FamilyStatus;
    periodMonths?: number;
    transactionDateIso?: string;
  }) => {
    if (!currentUser || !profile) return;
    if (data.type === 'income' && !rbac.canManageKasIncomeAndVerify) {
      throw new Error('Jabatan Anda hanya memiliki akses khusus Pengeluaran dan Pindah Buku.');
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    const targetResident = data.residentUid
      ? residents.find(
          (r) => r.uid === data.residentUid || (r.registryId && r.registryId === data.residentUid)
        )
      : undefined;
    const effectiveResidentUid = targetResident?.uid || data.residentUid || currentUser.uid;
    const effectiveResidentName = (
      targetResident?.displayName ||
      data.residentName ||
      profile.displayName
    ).slice(0, 80);
    const effectiveHouseBlock = (
      targetResident?.houseBlock ||
      data.houseBlock ||
      profile.houseBlock
    ).slice(0, 30);

    const isDuesPayment =
      data.type === 'income' &&
      isResidentDuesCategory(data.category) &&
      Boolean(data.residentUid);

    const effectiveResident: ResidentPublic = targetResident || {
      uid: effectiveResidentUid,
      registryId: data.residentUid,
      displayName: effectiveResidentName,
      houseBlock: effectiveHouseBlock,
      residentStatus: 'tetap',
      familyStatus: data.familyStatus || 'umum',
      elderlyMode: false,
      communityId: 'warga_rt',
    };

    const effectiveFamilyStatus = isDuesPayment
      ? data.familyStatus ||
        getResidentFamilyStatusForMonth(effectiveResident, data.billingMonth, transactions)
      : data.familyStatus;

    isMutatingRef.current = true;
    try {
      const requestedDateMs =
        rbac.canManageFinanceConfig && data.transactionDateIso
          ? Date.parse(data.transactionDateIso)
          : NaN;
      const nowIso = Number.isFinite(requestedDateMs)
        ? new Date(requestedDateMs).toISOString()
        : new Date().toISOString();
      const newTxId = generateRecordId('tx');
      const effectiveCategory: TransactionCategory =
        data.category ||
        (rbac.assignedCoordinatorAccount && data.type === 'expense'
          ? 'kegiatan_biaya_pelaksanaan'
          : data.type === 'income'
          ? 'iuran_rt'
          : 'biaya_operasional');
      const effectivePaymentMethod: PaymentMethod =
        rbac.assignedCoordinatorAccount && !rbac.canManageKasIncomeAndVerify
          ? rbac.assignedCoordinatorAccount
          : data.paymentMethod;
      if (data.type === 'expense') {
        const balanceCheck = validateSourceAccountBalance({
          transactions,
          sourceAccountId: normalizeTransferAccount(effectivePaymentMethod),
          channel: getTransactionPaymentChannel({
            paymentMethod: effectivePaymentMethod,
            notes: data.notes,
          }),
          amount: data.amount,
          accountsOverride: financialAccounts,
          activitiesOverride: activities,
        });
        if (!balanceCheck.sufficient) {
          throw new Error(balanceCheck.errorMessage || 'Saldo akun sumber tidak mencukupi.');
        }
      }
      const baseTx: KasTransaction = {
        id: newTxId,
        type: data.type,
        category: effectiveCategory,
        title: data.title.slice(0, 120),
        amount: data.amount,
        billingMonth: data.billingMonth,
        residentUid: effectiveResidentUid,
        residentName: effectiveResidentName,
        houseBlock: effectiveHouseBlock,
        familyStatus: effectiveFamilyStatus,
        paymentMethod: effectivePaymentMethod,
        proofImageData: data.proofImageData || '',
        status: 'approved',
        verifiedBy: currentUser.uid,
        rejectionReason: '',
        notes: data.notes.slice(0, 300),
        communityId: 'warga_rt',
        createdByUid: currentUser.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      if (isDuesPayment) {
        const simulatedTxs = [...transactions, baseTx];
        const ledgerAfter = calculateResidentLedger(
          effectiveResident,
          simulatedTxs,
          data.billingMonth
        );
        const isUnderpaid = ledgerAfter.status === 'kurang_bayar';
        const finalStatus: TransactionStatus = isUnderpaid ? 'kurang_bayar' : 'approved';
        const finalTx: KasTransaction = {
          ...baseTx,
          status: finalStatus,
        };

        const txUpdates: KasTransaction[] = [];
        if (!isUnderpaid) {
          const priorUnderpaid = transactions.filter(
            (t) =>
              isTransactionForResident(t, effectiveResident) &&
              t.type === 'income' &&
              isResidentDuesCategory(t.category) &&
              t.billingMonth === data.billingMonth &&
              t.status === 'kurang_bayar'
          );
          for (const prevTx of priorUnderpaid) {
            txUpdates.push({
              ...prevTx,
              status: 'approved',
              verifiedBy: currentUser.uid,
              updatedAt: nowIso,
            });
          }
        }

        await appendSheetRows(conn, SHEET_TABS.TRANSACTIONS, [transactionToRow(finalTx)]);
        if (txUpdates.length > 0) {
          await upsertSheetRowsByKey(
            conn,
            SHEET_TABS.TRANSACTIONS,
            txUpdates.map(transactionToRow)
          );
        }

        const coverageAfter = getResidentPaidMonthsCoverage(
          effectiveResident,
          simulatedTxs,
          data.billingMonth
        );

        if (!isUnderpaid && targetResident) {
          await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
            userProfileToRow({
              ...targetResident,
              lastPaidMonth: coverageAfter.streakEndMonth || data.billingMonth,
              updatedAt: nowIso,
            }),
          ]);
        }

        const isMultiMonthCovered =
          !isUnderpaid &&
          coverageAfter.remainingMonthsFromRef > 1 &&
          Boolean(coverageAfter.streakEndMonth);
        const methodLabel = getPaymentMethodLabel(data.paymentMethod);

        const notif: UserNotification = {
          id: generateRecordId('ntf'),
          targetUid: effectiveResidentUid,
          senderUid: currentUser.uid,
          title: isUnderpaid
            ? `Iuran ${formatMonthLabel(data.billingMonth)} Dicatat (Kurang Bayar)`
            : isMultiMonthCovered && coverageAfter.streakEndMonth
            ? `Iuran ${coverageAfter.remainingMonthsFromRef} Bulan (${formatMonthLabel(
                data.billingMonth
              )} – ${formatMonthLabel(coverageAfter.streakEndMonth)}) Lunas`
            : `Iuran ${formatMonthLabel(data.billingMonth)} Lunas (${methodLabel})`,
          message: isUnderpaid
            ? `Pembayaran ${methodLabel} sebesar ${formatRupiah(data.amount)} dicatat oleh pengurus RT, masih kurang ${formatRupiah(
                ledgerAfter.shortfall
              )} dari tarif ${formatRupiah(ledgerAfter.requiredTariff)}.`
            : isMultiMonthCovered && coverageAfter.streakEndMonth
            ? `Pembayaran ${methodLabel} sebesar ${formatRupiah(data.amount)} telah dicatat pengurus RT. Iuran LUNAS ${
                coverageAfter.remainingMonthsFromRef
              } bulan (${formatMonthLabel(data.billingMonth)} – ${formatMonthLabel(
                coverageAfter.streakEndMonth
              )}).${
                coverageAfter.partialCarryOverForNext > 0
                  ? ` Sisa saldo ${formatRupiah(
                      coverageAfter.partialCarryOverForNext
                    )} otomatis masuk ke ${formatMonthLabel(coverageAfter.nextUnpaidMonth)}.`
                  : ''
              }`
            : ledgerAfter.surplus > 0
            ? `Pembayaran ${methodLabel} sebesar ${formatRupiah(data.amount)} telah dicatat pengurus RT. Iuran ${formatMonthLabel(
                data.billingMonth
              )} LUNAS dan kelebihan ${formatRupiah(
                ledgerAfter.surplus
              )} otomatis menjadi saldo bulan berikutnya.`
            : `Pembayaran ${methodLabel} sebesar ${formatRupiah(
                data.amount
              )} telah dicatat pengurus RT. Status iuran kini LUNAS.`,
          type: 'payment_approved',
          isRead: false,
          relatedId: newTxId,
          createdAt: nowIso,
        };
        await appendSheetRows(conn, SHEET_TABS.NOTIFICATIONS, [notificationToRow(notif)]);
      } else {
        await appendSheetRows(conn, SHEET_TABS.TRANSACTIONS, [transactionToRow(baseTx)]);
      }

      await refreshSpreadsheetData(conn, true);
      showToast(
        `${data.type === 'income' ? 'Penerimaan' : 'Pengeluaran'} Dicatat`,
        data.residentName
          ? `${data.residentName} · ${getPaymentMethodLabel(data.paymentMethod)} · ${formatRupiah(data.amount)}`
          : `${getPaymentMethodLabel(data.paymentMethod)} · ${formatRupiah(data.amount)} (${data.title.slice(0, 60)})`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAdminCreateTransactionBatch = async (
    items: Array<{
      type: 'income' | 'expense';
      category: TransactionCategory;
      title: string;
      amount: number;
      billingMonth: string;
      paymentMethod: PaymentMethod;
      proofImageData?: string;
      notes: string;
      residentUid?: string;
      residentName?: string;
      houseBlock?: string;
      familyStatus?: FamilyStatus;
      periodMonths?: number;
      transactionDateIso?: string;
    }>
  ) => {
    if (!currentUser || !profile || items.length === 0) return;
    if (items.some((it) => it.type === 'income') && !rbac.canManageKasIncomeAndVerify) {
      throw new Error('Jabatan Anda hanya memiliki akses khusus Pengeluaran dan Pindah Buku.');
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowMs = Date.now();
      let runningTxs = [...transactions];
      const newTxsToAppend: KasTransaction[] = [];
      const txUpdatesMap = new Map<string, KasTransaction>();
      const userUpdatesMap = new Map<string, ResidentPublic>();
      const notifsToAppend: UserNotification[] = [];

      for (let i = 0; i < items.length; i += 1) {
        const data = items[i];
        const requestedDateMs =
          rbac.canManageFinanceConfig && data.transactionDateIso
            ? Date.parse(data.transactionDateIso)
            : NaN;
        const baseMs = Number.isFinite(requestedDateMs) ? requestedDateMs : nowMs;
        const nowIso = new Date(baseMs + i * 10).toISOString();
        const targetResident = data.residentUid
          ? residents.find(
              (r) =>
                r.uid === data.residentUid || (r.registryId && r.registryId === data.residentUid)
            )
          : undefined;
        const effectiveResidentUid = targetResident?.uid || data.residentUid || currentUser.uid;
        const effectiveResidentName = (
          targetResident?.displayName ||
          data.residentName ||
          profile.displayName
        ).slice(0, 80);
        const effectiveHouseBlock = (
          targetResident?.houseBlock ||
          data.houseBlock ||
          profile.houseBlock
        ).slice(0, 30);

        const isDuesPayment =
          data.type === 'income' &&
          isResidentDuesCategory(data.category) &&
          Boolean(data.residentUid);

        const effectiveResident: ResidentPublic = targetResident || {
          uid: effectiveResidentUid,
          registryId: data.residentUid,
          displayName: effectiveResidentName,
          houseBlock: effectiveHouseBlock,
          residentStatus: 'tetap',
          familyStatus: data.familyStatus || 'umum',
          elderlyMode: false,
          communityId: 'warga_rt',
        };

        const effectiveFamilyStatus = isDuesPayment
          ? data.familyStatus ||
            getResidentFamilyStatusForMonth(effectiveResident, data.billingMonth, runningTxs)
          : data.familyStatus;

        const newTxId = generateRecordId('tx');
        const effectiveCategory: TransactionCategory =
          data.category ||
          (rbac.assignedCoordinatorAccount && data.type === 'expense'
            ? 'kegiatan_biaya_pelaksanaan'
            : data.type === 'income'
            ? 'iuran_rt'
            : 'biaya_operasional');

        const baseTx: KasTransaction = {
          id: newTxId,
          type: data.type,
          category: effectiveCategory,
          title: data.title.slice(0, 120),
          amount: data.amount,
          billingMonth: data.billingMonth,
          residentUid: effectiveResidentUid,
          residentName: effectiveResidentName,
          houseBlock: effectiveHouseBlock,
          familyStatus: effectiveFamilyStatus,
          paymentMethod: data.paymentMethod,
          proofImageData: data.proofImageData || '',
          status: 'approved',
          verifiedBy: currentUser.uid,
          rejectionReason: '',
          notes: data.notes.slice(0, 300),
          communityId: 'warga_rt',
          createdByUid: currentUser.uid,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        if (isDuesPayment) {
          const simulatedTxs = [...runningTxs, baseTx];
          const ledgerAfter = calculateResidentLedger(
            effectiveResident,
            simulatedTxs,
            data.billingMonth
          );
          const isUnderpaid = ledgerAfter.status === 'kurang_bayar';
          const finalStatus: TransactionStatus = isUnderpaid ? 'kurang_bayar' : 'approved';
          const finalTx: KasTransaction = {
            ...baseTx,
            status: finalStatus,
          };

          newTxsToAppend.push(finalTx);
          runningTxs = [...runningTxs, finalTx];

          if (!isUnderpaid) {
            const priorUnderpaid = runningTxs.filter(
              (t) =>
                t.id !== finalTx.id &&
                isTransactionForResident(t, effectiveResident) &&
                t.type === 'income' &&
                isResidentDuesCategory(t.category) &&
                t.billingMonth === data.billingMonth &&
                t.status === 'kurang_bayar'
            );
            for (const prevTx of priorUnderpaid) {
              const upgraded: KasTransaction = {
                ...prevTx,
                status: 'approved',
                verifiedBy: currentUser.uid,
                updatedAt: nowIso,
              };
              txUpdatesMap.set(prevTx.id, upgraded);
              runningTxs = runningTxs.map((t) => (t.id === prevTx.id ? upgraded : t));
            }
          }

          const coverageAfter = getResidentPaidMonthsCoverage(
            effectiveResident,
            runningTxs,
            data.billingMonth
          );

          if (!isUnderpaid && targetResident) {
            const existingProfile = userUpdatesMap.get(targetResident.uid) || targetResident;
            const nextPaidMonth = coverageAfter.streakEndMonth || data.billingMonth;
            const latestPaidMonth =
              existingProfile.lastPaidMonth && existingProfile.lastPaidMonth > nextPaidMonth
                ? existingProfile.lastPaidMonth
                : nextPaidMonth;
            userUpdatesMap.set(targetResident.uid, {
              ...existingProfile,
              lastPaidMonth: latestPaidMonth,
              updatedAt: nowIso,
            });
          }

          const isMultiMonthCovered =
            !isUnderpaid &&
            coverageAfter.remainingMonthsFromRef > 1 &&
            Boolean(coverageAfter.streakEndMonth);
          const methodLabel = getPaymentMethodLabel(data.paymentMethod);

          notifsToAppend.push({
            id: generateRecordId('ntf'),
            targetUid: effectiveResidentUid,
            senderUid: currentUser.uid,
            title: isUnderpaid
              ? `Iuran ${formatMonthLabel(data.billingMonth)} Dicatat (Kurang Bayar)`
              : isMultiMonthCovered && coverageAfter.streakEndMonth
              ? `Iuran ${coverageAfter.remainingMonthsFromRef} Bulan (${formatMonthLabel(
                  data.billingMonth
                )} – ${formatMonthLabel(coverageAfter.streakEndMonth)}) Lunas`
              : `Iuran ${formatMonthLabel(data.billingMonth)} Lunas (${methodLabel})`,
            message: isUnderpaid
              ? `Pembayaran ${methodLabel} sebesar ${formatRupiah(data.amount)} dicatat oleh pengurus RT, masih kurang ${formatRupiah(
                  ledgerAfter.shortfall
                )} dari tarif ${formatRupiah(ledgerAfter.requiredTariff)}.`
              : isMultiMonthCovered && coverageAfter.streakEndMonth
              ? `Pembayaran ${methodLabel} sebesar ${formatRupiah(data.amount)} telah dicatat pengurus RT. Iuran LUNAS ${
                  coverageAfter.remainingMonthsFromRef
                } bulan (${formatMonthLabel(data.billingMonth)} – ${formatMonthLabel(
                  coverageAfter.streakEndMonth
                )}).${
                  coverageAfter.partialCarryOverForNext > 0
                    ? ` Sisa saldo ${formatRupiah(
                        coverageAfter.partialCarryOverForNext
                      )} otomatis masuk ke ${formatMonthLabel(coverageAfter.nextUnpaidMonth)}.`
                    : ''
                }`
              : ledgerAfter.surplus > 0
              ? `Pembayaran ${methodLabel} sebesar ${formatRupiah(data.amount)} telah dicatat pengurus RT. Iuran ${formatMonthLabel(
                  data.billingMonth
                )} LUNAS dan kelebihan ${formatRupiah(
                  ledgerAfter.surplus
                )} otomatis menjadi saldo bulan berikutnya.`
              : `Pembayaran ${methodLabel} sebesar ${formatRupiah(
                  data.amount
                )} telah dicatat pengurus RT. Status iuran kini LUNAS.`,
            type: 'payment_approved',
            isRead: false,
            relatedId: newTxId,
            createdAt: nowIso,
          });
        } else {
          newTxsToAppend.push(baseTx);
          runningTxs = [...runningTxs, baseTx];
        }
      }

      if (newTxsToAppend.length > 0) {
        await appendSheetRows(
          conn,
          SHEET_TABS.TRANSACTIONS,
          newTxsToAppend.map(transactionToRow)
        );
      }
      if (txUpdatesMap.size > 0) {
        await upsertSheetRowsByKey(
          conn,
          SHEET_TABS.TRANSACTIONS,
          Array.from(txUpdatesMap.values()).map(transactionToRow)
        );
      }
      if (userUpdatesMap.size > 0) {
        await upsertSheetRowsByKey(
          conn,
          SHEET_TABS.USERS,
          Array.from(userUpdatesMap.values()).map(userProfileToRow)
        );
      }
      if (notifsToAppend.length > 0) {
        await appendSheetRows(
          conn,
          SHEET_TABS.NOTIFICATIONS,
          notifsToAppend.map(notificationToRow)
        );
      }

      await refreshSpreadsheetData(conn, true);
      const totalAmount = items.reduce((sum, it) => sum + Number(it.amount || 0), 0);
      const first = items[0];
      showToast(
        items.length > 1 ? `Penerimaan Pisah (${items.length} Kategori) Dicatat` : 'Penerimaan Dicatat',
        first.residentName
          ? `${first.residentName} · ${getPaymentMethodLabel(first.paymentMethod)} · ${formatRupiah(totalAmount)}`
          : `${getPaymentMethodLabel(first.paymentMethod)} · ${formatRupiah(totalAmount)}`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleUpdateAdminSplitGroup = async (
    originalTxs: KasTransaction[],
    updatedItems: Array<{
      existingTxId?: string;
      category: TransactionCategory;
      title: string;
      amount: number;
      billingMonth: string;
      paymentMethod: PaymentMethod;
      proofImageData?: string;
      notes: string;
      residentUid?: string;
      residentName?: string;
      houseBlock?: string;
      familyStatus?: FamilyStatus;
      periodMonths?: number;
      transactionDateIso?: string;
    }>
  ) => {
    if (!currentUser || !profile || updatedItems.length === 0) return;
    if (!rbac.canManageKasIncomeAndVerify) {
      throw new Error('Jabatan Anda tidak memiliki kewenangan mengubah penerimaan pisah.');
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      const originalById = new Map(originalTxs.map((t) => [t.id, t]));
      const originalIdSet = new Set(originalTxs.map((t) => t.id));
      const keptExistingIds = new Set(
        updatedItems.map((it) => it.existingTxId).filter((id): id is string => Boolean(id))
      );
      const removedIds = originalTxs
        .map((t) => t.id)
        .filter((id) => !keptExistingIds.has(id));

      const baseOriginalCreatedMs = (() => {
        for (const orig of originalTxs) {
          if (typeof orig.createdAt === 'string' && !Number.isNaN(Date.parse(orig.createdAt))) {
            return Date.parse(orig.createdAt);
          }
        }
        return nowMs;
      })();

      let runningTxs = transactions.filter((t) => !originalIdSet.has(t.id));
      const txsToUpsert: KasTransaction[] = [];
      const txsToAppend: KasTransaction[] = [];
      const extraTxUpdatesMap = new Map<string, KasTransaction>();
      const userUpdatesMap = new Map<string, ResidentPublic>();

      for (let i = 0; i < updatedItems.length; i += 1) {
        const data = updatedItems[i];
        const existing = data.existingTxId ? originalById.get(data.existingTxId) : undefined;
        const requestedDateMs =
          rbac.canManageFinanceConfig && data.transactionDateIso
            ? Date.parse(data.transactionDateIso)
            : NaN;
        const resolvedCreatedAt = Number.isFinite(requestedDateMs)
          ? new Date(requestedDateMs + i * 10).toISOString()
          : typeof existing?.createdAt === 'string' && existing.createdAt
          ? existing.createdAt
          : new Date(baseOriginalCreatedMs + i * 10).toISOString();

        const targetResident = data.residentUid
          ? residents.find(
              (r) =>
                r.uid === data.residentUid || (r.registryId && r.registryId === data.residentUid)
            )
          : undefined;
        const effectiveResidentUid =
          targetResident?.uid || data.residentUid || existing?.residentUid || currentUser.uid;
        const effectiveResidentName = (
          targetResident?.displayName ||
          data.residentName ||
          existing?.residentName ||
          profile.displayName
        ).slice(0, 80);
        const effectiveHouseBlock = (
          targetResident?.houseBlock ||
          data.houseBlock ||
          existing?.houseBlock ||
          profile.houseBlock
        ).slice(0, 30);

        const isDuesPayment =
          isResidentDuesCategory(data.category) && Boolean(effectiveResidentUid);

        const effectiveResident: ResidentPublic = targetResident || {
          uid: effectiveResidentUid,
          registryId: data.residentUid,
          displayName: effectiveResidentName,
          houseBlock: effectiveHouseBlock,
          residentStatus: 'tetap',
          familyStatus: data.familyStatus || existing?.familyStatus || 'umum',
          elderlyMode: false,
          communityId: 'warga_rt',
        };

        const effectiveFamilyStatus = isDuesPayment
          ? data.familyStatus ||
            getResidentFamilyStatusForMonth(effectiveResident, data.billingMonth, runningTxs)
          : data.familyStatus || existing?.familyStatus;

        const baseTx: KasTransaction = {
          ...(existing || {}),
          id: existing ? existing.id : generateRecordId('tx'),
          type: 'income',
          category: data.category || 'iuran_rt',
          title: data.title.slice(0, 120),
          amount: Math.max(0, Math.round(Number(data.amount) || 0)),
          billingMonth: data.billingMonth,
          residentUid: effectiveResidentUid,
          residentName: effectiveResidentName,
          houseBlock: effectiveHouseBlock,
          familyStatus: effectiveFamilyStatus,
          paymentMethod: data.paymentMethod,
          proofImageData:
            data.proofImageData !== undefined ? data.proofImageData : existing?.proofImageData || '',
          status: existing?.status === 'pending' ? 'pending' : 'approved',
          verifiedBy: existing?.verifiedBy || currentUser.uid,
          rejectionReason: existing?.rejectionReason || '',
          notes: data.notes.slice(0, 300),
          communityId: existing?.communityId || 'warga_rt',
          createdByUid: existing?.createdByUid || currentUser.uid,
          createdAt: resolvedCreatedAt,
          updatedAt: nowIso,
        };

        let finalTx = baseTx;
        if (isDuesPayment && baseTx.status !== 'pending') {
          const simulatedTxs = [...runningTxs, baseTx];
          const ledgerAfter = calculateResidentLedger(
            effectiveResident,
            simulatedTxs,
            data.billingMonth
          );
          const isUnderpaid = ledgerAfter.status === 'kurang_bayar';
          finalTx = {
            ...baseTx,
            status: isUnderpaid ? 'kurang_bayar' : 'approved',
          };

          if (!isUnderpaid) {
            const priorUnderpaid = runningTxs.filter(
              (t) =>
                t.id !== finalTx.id &&
                isTransactionForResident(t, effectiveResident) &&
                t.type === 'income' &&
                isResidentDuesCategory(t.category) &&
                t.billingMonth === data.billingMonth &&
                t.status === 'kurang_bayar'
            );
            for (const prevTx of priorUnderpaid) {
              const upgraded: KasTransaction = {
                ...prevTx,
                status: 'approved',
                verifiedBy: currentUser.uid,
                updatedAt: nowIso,
              };
              extraTxUpdatesMap.set(prevTx.id, upgraded);
              runningTxs = runningTxs.map((t) => (t.id === prevTx.id ? upgraded : t));
            }
          }

          const coverageAfter = getResidentPaidMonthsCoverage(
            effectiveResident,
            [...runningTxs, finalTx],
            data.billingMonth
          );
          if (!isUnderpaid && targetResident) {
            const existingProfile = userUpdatesMap.get(targetResident.uid) || targetResident;
            const nextPaidMonth = coverageAfter.streakEndMonth || data.billingMonth;
            const latestPaidMonth =
              existingProfile.lastPaidMonth && existingProfile.lastPaidMonth > nextPaidMonth
                ? existingProfile.lastPaidMonth
                : nextPaidMonth;
            userUpdatesMap.set(targetResident.uid, {
              ...existingProfile,
              lastPaidMonth: latestPaidMonth,
              updatedAt: nowIso,
            });
          }
        }

        runningTxs = [...runningTxs, finalTx];
        if (existing) {
          txsToUpsert.push(finalTx);
        } else {
          txsToAppend.push(finalTx);
        }
      }

      if (removedIds.length > 0) {
        await deleteSheetRowsByKey(conn, SHEET_TABS.TRANSACTIONS, removedIds);
      }
      const allUpserts = [...txsToUpsert, ...Array.from(extraTxUpdatesMap.values())];
      if (allUpserts.length > 0) {
        await upsertSheetRowsByKey(
          conn,
          SHEET_TABS.TRANSACTIONS,
          allUpserts.map(transactionToRow)
        );
      }
      if (txsToAppend.length > 0) {
        await appendSheetRows(
          conn,
          SHEET_TABS.TRANSACTIONS,
          txsToAppend.map(transactionToRow)
        );
      }
      if (userUpdatesMap.size > 0) {
        await upsertSheetRowsByKey(
          conn,
          SHEET_TABS.USERS,
          Array.from(userUpdatesMap.values()).map(userProfileToRow)
        );
      }

      await refreshSpreadsheetData(conn, true);
      const totalAmount = updatedItems.reduce((sum, it) => sum + Number(it.amount || 0), 0);
      const first = updatedItems[0];
      showToast(
        updatedItems.length > 1
          ? `Penerimaan Pisah (${updatedItems.length} Kategori) Diperbarui`
          : 'Penerimaan Diperbarui',
        first.residentName
          ? `${first.residentName} · ${getPaymentMethodLabel(first.paymentMethod)} · ${formatRupiah(totalAmount)}`
          : `${getPaymentMethodLabel(first.paymentMethod)} · ${formatRupiah(totalAmount)}`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAdminTransferAccounts = async (data: {
    fromAccount: TransferAccountId;
    toAccount: TransferAccountId;
    fromChannel?: 'tunai' | 'transfer';
    toChannel?: 'tunai' | 'transfer';
    amount: number;
    billingMonth: string;
    title: string;
    notes: string;
    transactionDateIso?: string;
    sourceTransactionId?: string;
    sourceTransactionIds?: string[];
  }) => {
    if (!currentUser || !profile) return;
    if (isMutatingRef.current) return;
    const inferredChannel = getTransactionPaymentChannel({
      paymentMethod: data.fromAccount,
      notes: data.notes,
    });
    const fromChannel: 'tunai' | 'transfer' = data.fromChannel || inferredChannel;
    const toChannel: 'tunai' | 'transfer' = data.toChannel || fromChannel;
    const isKeuRtChannelTransfer =
      data.fromAccount === 'keu_rt' &&
      data.toAccount === 'keu_rt' &&
      fromChannel !== toChannel;

    if (data.fromAccount === data.toAccount && !isKeuRtChannelTransfer) {
      throw new Error('Akun asal dan akun tujuan pindah buku tidak boleh sama.');
    }
    if (
      rbac.assignedCoordinatorAccount &&
      !rbac.canManageKasIncomeAndVerify &&
      (data.fromAccount !== rbac.assignedCoordinatorAccount || data.toAccount !== 'keu_rt')
    ) {
      throw new Error(
        'Transaksi Pindah Buku bagi Koordinator hanya dapat dilakukan 1 arah dari akun keuangannya sendiri ke Keu. RT.'
      );
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    const specs = getTransferLegSpecs(data.fromAccount, data.toAccount, data.amount, {
      fromChannel: data.fromAccount === 'keu_rt' ? fromChannel : undefined,
      toChannel: data.toAccount === 'keu_rt' ? toChannel : undefined,
    });
    const transferBalanceCheck = validateSourceAccountBalance({
      transactions,
      sourceAccountId: data.fromAccount,
      channel: fromChannel,
      amount: data.amount,
      enforceForDelta: specs.fromDelta < 0 ? 'negative' : 'none',
      accountsOverride: financialAccounts,
      activitiesOverride: activities,
    });
    if (!transferBalanceCheck.sufficient) {
      throw new Error(
        transferBalanceCheck.errorMessage || 'Saldo akun sumber tidak mencukupi untuk pindah buku.'
      );
    }
    const destDebtCheck = validateTransferDestinationBalance({
      transactions,
      destinationAccountId: data.toAccount,
      amount: data.amount,
      accountsOverride: financialAccounts,
      activitiesOverride: activities,
    });
    if (!destDebtCheck.valid) {
      throw new Error(
        destDebtCheck.errorMessage || 'Nominal pelunasan melebihi sisa hutang pada akun tujuan.'
      );
    }
    const fromLabel =
      data.fromAccount === 'keu_rt'
        ? fromChannel === 'transfer'
          ? 'Keu. RT (Bank)'
          : 'Keu. RT (Tunai)'
        : getPaymentMethodLabel(data.fromAccount);
    const toLabel =
      data.toAccount === 'keu_rt'
        ? toChannel === 'transfer'
          ? 'Keu. RT (Bank)'
          : 'Keu. RT (Tunai)'
        : getPaymentMethodLabel(data.toAccount);
    const rawCustomTitle = data.title.trim();
    const customTitle =
      rawCustomTitle && rawCustomTitle.toLowerCase() !== specs.defaultTitle.toLowerCase()
        ? rawCustomTitle
        : '';
    const cleanBaseNotes = data.notes
      .replace(/\s*\(?\s*Metode:\s*(Transfer|Tunai)\s*\)?/gi, '')
      .trim();
    const methodFlowTag =
      fromChannel !== toChannel
        ? `Metode: ${fromChannel === 'transfer' ? 'Bank → Tunai' : 'Tunai → Bank'}`
        : `Metode: ${fromChannel === 'transfer' ? 'Transfer' : 'Tunai'}`;
    const sourcePaymentMethod: PaymentMethod =
      data.fromAccount === 'keu_rt'
        ? fromChannel === 'transfer'
          ? 'transfer'
          : 'tunai'
        : data.fromAccount;

    isMutatingRef.current = true;
    try {
      const requestedDateMs =
        rbac.canManageFinanceConfig && data.transactionDateIso
          ? Date.parse(data.transactionDateIso)
          : NaN;
      const nowIso = Number.isFinite(requestedDateMs)
        ? new Date(requestedDateMs).toISOString()
        : new Date().toISOString();
      const transferTitle = (
        customTitle ? `${specs.defaultTitle} · ${customTitle}` : specs.defaultTitle
      ).slice(0, 120);
      const normalizedSourceIds = Array.from(
        new Set(
          (data.sourceTransactionIds && data.sourceTransactionIds.length > 0
            ? data.sourceTransactionIds
            : data.sourceTransactionId
            ? [data.sourceTransactionId]
            : []
          )
            .map((id) => id.trim())
            .filter(Boolean)
        )
      );
      const transferTx: KasTransaction = {
        id: generateRecordId('tx'),
        type: specs.fromType,
        category: 'pindah_buku',
        title: transferTitle,
        amount: data.amount,
        billingMonth: data.billingMonth,
        residentUid: currentUser.uid,
        residentName: profile.displayName.slice(0, 80),
        houseBlock: profile.houseBlock.slice(0, 30),
        paymentMethod: sourcePaymentMethod,
        proofImageData: '',
        status: 'approved',
        verifiedBy: currentUser.uid,
        rejectionReason: '',
        notes: (cleanBaseNotes
          ? `Pindah buku dari ${fromLabel} ke ${toLabel} · ${cleanBaseNotes} (${methodFlowTag})`
          : `Pindah buku dari ${fromLabel} ke ${toLabel} (${methodFlowTag})`
        ).slice(0, 300),
        communityId: 'warga_rt',
        createdByUid: currentUser.uid,
        transferFromAccount: data.fromAccount,
        transferToAccount: data.toAccount,
        transferFromChannel: fromChannel,
        transferToChannel: toChannel,
        ...(normalizedSourceIds.length > 0
          ? {
              transferSourceTxId: normalizedSourceIds[0],
              transferSourceTxIds: normalizedSourceIds,
            }
          : {}),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await appendSheetRows(conn, SHEET_TABS.TRANSACTIONS, [transactionToRow(transferTx)]);
      setTransactions((prev) =>
        sortByCreatedAtDesc([transferTx, ...prev.filter((t) => t.id !== transferTx.id)])
      );
      await refreshSpreadsheetData(conn, true);
      showToast(
        'Pindah Buku Berhasil',
        `${fromLabel} → ${toLabel} · ${formatRupiah(data.amount)}`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAdminTransferAccountsBatch = async (
    items: Array<{
      fromAccount: TransferAccountId;
      toAccount: TransferAccountId;
      fromChannel?: 'tunai' | 'transfer';
      toChannel?: 'tunai' | 'transfer';
      amount: number;
      billingMonth: string;
      title: string;
      notes: string;
      transactionDateIso?: string;
      sourceTransactionId?: string;
      sourceTransactionIds?: string[];
    }>
  ) => {
    if (!currentUser || !profile || !rbac.canManageKas) return;
    if (items.length === 0) return;
    if (items.length === 1) {
      await handleAdminTransferAccounts(items[0]);
      return;
    }

    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    // Validate every transfer item and cumulative source outflow before writing anything
    const cumulativeOutflowBySourceChannel = new Map<
      string,
      { sourceAccountId: TransferAccountId; channel: 'tunai' | 'transfer'; total: number }
    >();

    for (const item of items) {
      const fromChannel: 'tunai' | 'transfer' = item.fromChannel === 'tunai' ? 'tunai' : 'transfer';
      const toChannel: 'tunai' | 'transfer' =
        item.toChannel === 'tunai' || item.toChannel === 'transfer' ? item.toChannel : fromChannel;
      const isSameAccountChannelTransfer =
        item.fromAccount === 'keu_rt' &&
        item.toAccount === 'keu_rt' &&
        fromChannel !== toChannel;
      if (item.fromAccount === item.toAccount && !isSameAccountChannelTransfer) {
        throw new Error('Akun asal dan akun tujuan pindah buku tidak boleh sama.');
      }
      if (
        rbac.assignedCoordinatorAccount &&
        !rbac.canManageKasIncomeAndVerify &&
        (item.fromAccount !== rbac.assignedCoordinatorAccount || item.toAccount !== 'keu_rt')
      ) {
        throw new Error(
          'Transaksi Pindah Buku bagi Koordinator hanya dapat dilakukan 1 arah dari akun keuangannya sendiri ke Keu. RT.'
        );
      }
      if (!item.amount || item.amount <= 0) {
        throw new Error('Nominal pindah buku tidak valid.');
      }
      const specs = getTransferLegSpecs(item.fromAccount, item.toAccount, item.amount, {
        fromChannel: item.fromAccount === 'keu_rt' ? fromChannel : undefined,
        toChannel: item.toAccount === 'keu_rt' ? toChannel : undefined,
      });
      if (specs.fromDelta < 0) {
        const key = `${item.fromAccount}::${fromChannel}`;
        const prev = cumulativeOutflowBySourceChannel.get(key);
        cumulativeOutflowBySourceChannel.set(key, {
          sourceAccountId: item.fromAccount,
          channel: fromChannel,
          total: (prev?.total || 0) + item.amount,
        });
      }
    }

    for (const check of cumulativeOutflowBySourceChannel.values()) {
      const balanceCheck = validateSourceAccountBalance({
        transactions,
        sourceAccountId: check.sourceAccountId,
        channel: check.channel,
        amount: check.total,
        enforceForDelta: 'negative',
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!balanceCheck.sufficient) {
        throw new Error(
          balanceCheck.errorMessage ||
            'Saldo akun sumber tidak mencukupi untuk total transaksi pindah buku.'
        );
      }
    }
    const cumulativeInflowByDestDebt = new Map<TransferAccountId, number>();
    for (const item of items) {
      const destMeta = getTransferAccountMeta(item.toAccount);
      if (destMeta.kind === 'liability' || destMeta.kind === 'credit') {
        cumulativeInflowByDestDebt.set(
          item.toAccount,
          (cumulativeInflowByDestDebt.get(item.toAccount) || 0) + item.amount
        );
      }
    }
    for (const [destId, totalPay] of cumulativeInflowByDestDebt.entries()) {
      const destDebtCheck = validateTransferDestinationBalance({
        transactions,
        destinationAccountId: destId,
        amount: totalPay,
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!destDebtCheck.valid) {
        throw new Error(
          destDebtCheck.errorMessage || 'Nominal pelunasan melebihi sisa hutang pada akun tujuan.'
        );
      }
    }

    isMutatingRef.current = true;
    try {
      const baseDateMs =
        rbac.canManageFinanceConfig && items[0].transactionDateIso
          ? Date.parse(items[0].transactionDateIso)
          : NaN;
      const resolvedBaseMs = Number.isFinite(baseDateMs) ? baseDateMs : Date.now();

      const createdTxs: KasTransaction[] = items.map((item, idx) => {
        const fromChannel: 'tunai' | 'transfer' =
          item.fromChannel === 'tunai' ? 'tunai' : 'transfer';
        const toChannel: 'tunai' | 'transfer' =
          item.toChannel === 'tunai' || item.toChannel === 'transfer'
            ? item.toChannel
            : fromChannel;
        const specs = getTransferLegSpecs(item.fromAccount, item.toAccount, item.amount, {
          fromChannel: item.fromAccount === 'keu_rt' ? fromChannel : undefined,
          toChannel: item.toAccount === 'keu_rt' ? toChannel : undefined,
        });
        const fromLabel =
          item.fromAccount === 'keu_rt'
            ? fromChannel === 'transfer'
              ? 'Keu. RT (Bank)'
              : 'Keu. RT (Tunai)'
            : getPaymentMethodLabel(item.fromAccount);
        const toLabel =
          item.toAccount === 'keu_rt'
            ? toChannel === 'transfer'
              ? 'Keu. RT (Bank)'
              : 'Keu. RT (Tunai)'
            : getPaymentMethodLabel(item.toAccount);
        const rawCustomTitle = item.title.trim();
        const customTitle =
          rawCustomTitle && rawCustomTitle.toLowerCase() !== specs.defaultTitle.toLowerCase()
            ? rawCustomTitle
            : '';
        const cleanBaseNotes = item.notes
          .replace(/\s*\(?\s*Metode:\s*(Transfer|Tunai)\s*\)?/gi, '')
          .trim();
        const methodFlowTag =
          fromChannel !== toChannel
            ? `Metode: ${fromChannel === 'transfer' ? 'Bank → Tunai' : 'Tunai → Bank'}`
            : `Metode: ${fromChannel === 'transfer' ? 'Transfer' : 'Tunai'}`;
        const sourcePaymentMethod: PaymentMethod =
          item.fromAccount === 'keu_rt'
            ? fromChannel === 'transfer'
              ? 'transfer'
              : 'tunai'
            : item.fromAccount;
        const itemIso = new Date(resolvedBaseMs + idx * 1000).toISOString();
        const transferTitle = (
          customTitle ? `${specs.defaultTitle} · ${customTitle}` : specs.defaultTitle
        ).slice(0, 120);
        const normalizedSourceIds = Array.from(
          new Set(
            (item.sourceTransactionIds && item.sourceTransactionIds.length > 0
              ? item.sourceTransactionIds
              : item.sourceTransactionId
              ? [item.sourceTransactionId]
              : []
            )
              .map((id) => id.trim())
              .filter(Boolean)
          )
        );
        return {
          id: generateRecordId('tx'),
          type: specs.fromType,
          category: 'pindah_buku',
          title: transferTitle,
          amount: item.amount,
          billingMonth: item.billingMonth,
          residentUid: currentUser.uid,
          residentName: profile.displayName.slice(0, 80),
          houseBlock: profile.houseBlock.slice(0, 30),
          paymentMethod: sourcePaymentMethod,
          proofImageData: '',
          status: 'approved',
          verifiedBy: currentUser.uid,
          rejectionReason: '',
          notes: (cleanBaseNotes
            ? `Pindah buku dari ${fromLabel} ke ${toLabel} · ${cleanBaseNotes} (${methodFlowTag})`
            : `Pindah buku dari ${fromLabel} ke ${toLabel} (${methodFlowTag})`
          ).slice(0, 300),
          communityId: 'warga_rt',
          createdByUid: currentUser.uid,
          transferFromAccount: item.fromAccount,
          transferToAccount: item.toAccount,
          transferFromChannel: fromChannel,
          transferToChannel: toChannel,
          ...(normalizedSourceIds.length > 0
            ? {
                transferSourceTxId: normalizedSourceIds[0],
                transferSourceTxIds: normalizedSourceIds,
              }
            : {}),
          createdAt: itemIso,
          updatedAt: itemIso,
        };
      });

      await appendSheetRows(
        conn,
        SHEET_TABS.TRANSACTIONS,
        createdTxs.map((tx) => transactionToRow(tx))
      );
      const createdIdSet = new Set(createdTxs.map((t) => t.id));
      setTransactions((prev) =>
        sortByCreatedAtDesc([...createdTxs, ...prev.filter((t) => !createdIdSet.has(t.id))])
      );
      await refreshSpreadsheetData(conn, true);
      const summaryParts = items.map(
        (it) => `${getPaymentMethodLabel(it.toAccount)} (${formatRupiah(it.amount)})`
      );
      showToast(
        `Pindah Buku Berhasil (${items.length} Akun)`,
        summaryParts.join(' · ')
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAdminSetOpeningBalance = async (data: {
    accountId: TransferAccountId;
    amount: number;
    tunaiAmount?: number;
    transferAmount?: number;
    paymentMethod?: 'tunai' | 'transfer';
    notes: string;
    transactionDateIso?: string;
  }) => {
    if (!currentUser || !profile) return;
    if (!rbac.canManageFinanceConfig) {
      throw new Error(
        'Hanya Admin (Ketua RT) dan Bendahara yang berwenang menentukan atau mengubah Saldo Awal.'
      );
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    const meta = getTransferAccountMeta(data.accountId);
    const txType: 'income' | 'expense' =
      meta.kind === 'receivable' || meta.kind === 'credit' ? 'expense' : 'income';
    const nowIso = new Date().toISOString();
    const customDateObj =
      data.transactionDateIso && !Number.isNaN(Date.parse(data.transactionDateIso))
        ? new Date(data.transactionDateIso)
        : null;
    const customCreatedAtIso = customDateObj ? customDateObj.toISOString() : null;
    const customBillingMonth = customDateObj
      ? `${customDateObj.getFullYear()}-${String(customDateObj.getMonth() + 1).padStart(2, '0')}`
      : null;

    isMutatingRef.current = true;
    try {
      if (
        data.accountId === 'keu_rt' &&
        (data.tunaiAmount !== undefined || data.transferAmount !== undefined)
      ) {
        const cleanTunai = Math.max(0, Math.round(Number(data.tunaiAmount) || 0));
        const cleanTransfer = Math.max(0, Math.round(Number(data.transferAmount) || 0));
        const legacyId = getOpeningBalanceRecordId('keu_rt');
        const tunaiId = getOpeningBalanceRecordId('keu_rt', 'tunai');
        const bankId = getOpeningBalanceRecordId('keu_rt', 'transfer');

        const existingLegacy = transactions.find((t) => t.id === legacyId);
        const existingTunai = transactions.find((t) => t.id === tunaiId);
        const existingBank = transactions.find((t) => t.id === bankId);
        const fallbackCreatedAt =
          (typeof existingTunai?.createdAt === 'string' && existingTunai.createdAt) ||
          (typeof existingBank?.createdAt === 'string' && existingBank.createdAt) ||
          (typeof existingLegacy?.createdAt === 'string' && existingLegacy.createdAt) ||
          nowIso;
        const fallbackBillingMonth =
          existingTunai?.billingMonth ||
          existingBank?.billingMonth ||
          existingLegacy?.billingMonth ||
          getCurrentYearMonth();

        const toUpsert: KasTransaction[] = [];
        const toDeleteIds: string[] = [];

        // Selalu bersihkan record tunggal lama agar tidak terjadi penghitungan ganda
        if (existingLegacy) {
          toDeleteIds.push(legacyId);
        }

        const cleanNotes = data.notes.trim();
        if (cleanTunai > 0) {
          toUpsert.push({
            id: tunaiId,
            type: 'income',
            category: 'saldo_awal',
            title: `Saldo Awal · ${meta.label} (Tunai)`,
            amount: cleanTunai,
            billingMonth: customBillingMonth || existingTunai?.billingMonth || fallbackBillingMonth,
            residentUid: currentUser.uid,
            residentName: profile.displayName.slice(0, 80),
            houseBlock: profile.houseBlock.slice(0, 30),
            paymentMethod: 'tunai',
            proofImageData: '',
            status: 'approved',
            verifiedBy: currentUser.uid,
            rejectionReason: '',
            notes: (cleanNotes || `Saldo awal ${meta.label} Tunai`).slice(0, 300),
            communityId: 'warga_rt',
            createdByUid: currentUser.uid,
            createdAt:
              customCreatedAtIso ||
              (typeof existingTunai?.createdAt === 'string' && existingTunai.createdAt
                ? existingTunai.createdAt
                : fallbackCreatedAt),
            updatedAt: nowIso,
          });
        } else if (existingTunai) {
          toDeleteIds.push(tunaiId);
        }

        if (cleanTransfer > 0) {
          toUpsert.push({
            id: bankId,
            type: 'income',
            category: 'saldo_awal',
            title: `Saldo Awal · ${meta.label} (Bank)`,
            amount: cleanTransfer,
            billingMonth: customBillingMonth || existingBank?.billingMonth || fallbackBillingMonth,
            residentUid: currentUser.uid,
            residentName: profile.displayName.slice(0, 80),
            houseBlock: profile.houseBlock.slice(0, 30),
            paymentMethod: 'transfer',
            proofImageData: '',
            status: 'approved',
            verifiedBy: currentUser.uid,
            rejectionReason: '',
            notes: (cleanNotes || `Saldo awal ${meta.label} Bank / Transfer`).slice(0, 300),
            communityId: 'warga_rt',
            createdByUid: currentUser.uid,
            createdAt:
              customCreatedAtIso ||
              (typeof existingBank?.createdAt === 'string' && existingBank.createdAt
                ? existingBank.createdAt
                : fallbackCreatedAt),
            updatedAt: nowIso,
          });
        } else if (existingBank) {
          toDeleteIds.push(bankId);
        }

        if (toDeleteIds.length > 0) {
          await deleteSheetRowsByKey(conn, SHEET_TABS.TRANSACTIONS, toDeleteIds);
        }
        if (toUpsert.length > 0) {
          await upsertSheetRowsByKey(
            conn,
            SHEET_TABS.TRANSACTIONS,
            toUpsert.map((tx) => transactionToRow(tx))
          );
        }

        const affectedIds = new Set([legacyId, tunaiId, bankId]);
        setTransactions((prev) =>
          sortByCreatedAtDesc([...toUpsert, ...prev.filter((t) => !affectedIds.has(t.id))])
        );
        await refreshSpreadsheetData(conn, true);

        const totalNew = cleanTunai + cleanTransfer;
        if (totalNew <= 0) {
          showToast('Saldo Awal Diperbarui', `${meta.label} diatur ke ${formatRupiah(0)}`);
        } else {
          showToast(
            'Saldo Awal Disimpan',
            `${meta.label} · Tunai ${formatRupiah(cleanTunai)} · Bank ${formatRupiah(cleanTransfer)}`
          );
        }
        return;
      }

      const cleanAmount = Math.max(0, Math.round(Number(data.amount) || 0));
      const recordId = getOpeningBalanceRecordId(data.accountId);
      if (cleanAmount <= 0) {
        await deleteSheetRowsByKey(conn, SHEET_TABS.TRANSACTIONS, [recordId]);
        setTransactions((prev) => prev.filter((t) => t.id !== recordId));
        await refreshSpreadsheetData(conn, true);
        showToast('Saldo Awal Diperbarui', `${meta.label} diatur ke ${formatRupiah(0)}`);
      } else {
        const existing = transactions.find((t) => t.id === recordId);
        const channel: 'tunai' | 'transfer' = data.paymentMethod === 'transfer' ? 'transfer' : 'tunai';
        const methodTag = `Metode: ${channel === 'transfer' ? 'Transfer' : 'Tunai'}`;
        const strippedNotes = data.notes
          .trim()
          .replace(/\s*\(?\s*Metode:\s*(Transfer|Tunai)\s*\)?$/i, '')
          .trim();
        const baseNotes = strippedNotes || `Saldo awal akun ${meta.label}`;
        const finalNotes = `${baseNotes} (${methodTag})`.slice(0, 300);

        const openingTx: KasTransaction = {
          id: recordId,
          type: txType,
          category: 'saldo_awal',
          title: `Saldo Awal · ${meta.label}`,
          amount: cleanAmount,
          billingMonth: customBillingMonth || existing?.billingMonth || getCurrentYearMonth(),
          residentUid: currentUser.uid,
          residentName: profile.displayName.slice(0, 80),
          houseBlock: profile.houseBlock.slice(0, 30),
          paymentMethod: data.accountId,
          proofImageData: '',
          status: 'approved',
          verifiedBy: currentUser.uid,
          rejectionReason: '',
          notes: finalNotes,
          communityId: 'warga_rt',
          createdByUid: currentUser.uid,
          createdAt:
            customCreatedAtIso ||
            (typeof existing?.createdAt === 'string' && existing.createdAt
              ? existing.createdAt
              : nowIso),
          updatedAt: nowIso,
        };
        await upsertSheetRowsByKey(conn, SHEET_TABS.TRANSACTIONS, [
          transactionToRow(openingTx),
        ]);
        setTransactions((prev) =>
          sortByCreatedAtDesc([openingTx, ...prev.filter((t) => t.id !== recordId)])
        );
        await refreshSpreadsheetData(conn, true);
        showToast(
          'Saldo Awal Disimpan',
          `${meta.label} (${channel === 'transfer' ? 'Transfer' : 'Tunai'}) · ${formatRupiah(cleanAmount)}`
        );
      }
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAdminVerifyTransaction = async (
    tx: KasTransaction,
    decision: 'approved' | 'rejected',
    rejectionReason?: string
  ) => {
    if (!currentUser) return;
    if (!rbac.canManageKasIncomeAndVerify) {
      throw new Error('Jabatan Anda tidak memiliki kewenangan verifikasi iuran.');
    }
    const conn = requireActiveSheet();
    if (!conn) return;

    const resident = residents.find(
      (r) => r.uid === tx.residentUid || (r.registryId && r.registryId === tx.residentUid)
    );
    const familyStatus = tx.familyStatus || resident?.familyStatus || 'umum';
    const effectiveResident: ResidentPublic = resident || {
      uid: tx.residentUid,
      displayName: tx.residentName,
      houseBlock: tx.houseBlock,
      residentStatus: 'tetap',
      familyStatus,
      elderlyMode: false,
      communityId: 'warga_rt',
    };

    const simulatedTxs = transactions.map((t) =>
      t.id === tx.id ? { ...t, status: decision } : t
    );
    const ledgerAfter = calculateResidentLedger(
      effectiveResident,
      simulatedTxs,
      tx.billingMonth
    );

    const isUnderpaid =
      decision === 'approved' &&
      isResidentDuesCategory(tx.category) &&
      ledgerAfter.status === 'kurang_bayar';
    const finalStatus =
      decision === 'rejected' ? 'rejected' : isUnderpaid ? 'kurang_bayar' : 'approved';

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const txUpdates: KasTransaction[] = [
        {
          ...tx,
          status: finalStatus,
          rejectionReason:
            decision === 'rejected' ? (rejectionReason || '').slice(0, 200) : '',
          verifiedBy: currentUser.uid,
          updatedAt: nowIso,
        },
      ];

      if (decision === 'approved' && isResidentDuesCategory(tx.category) && !isUnderpaid) {
        const priorUnderpaid = transactions.filter(
          (t) =>
            t.id !== tx.id &&
            isTransactionForResident(t, effectiveResident) &&
            t.type === 'income' &&
            isResidentDuesCategory(t.category) &&
            t.billingMonth === tx.billingMonth &&
            t.status === 'kurang_bayar'
        );
        for (const prevTx of priorUnderpaid) {
          txUpdates.push({
            ...prevTx,
            status: 'approved',
            verifiedBy: currentUser.uid,
            updatedAt: nowIso,
          });
        }
      }

      await upsertSheetRowsByKey(
        conn,
        SHEET_TABS.TRANSACTIONS,
        txUpdates.map(transactionToRow)
      );

      // Update local state immediately after transaction status is saved to Spreadsheet
      const updatedTxById = new Map(txUpdates.map((item) => [item.id, item]));
      setTransactions((prev) => prev.map((item) => updatedTxById.get(item.id) || item));

      const coverageAfter = getResidentPaidMonthsCoverage(
        effectiveResident,
        simulatedTxs,
        tx.billingMonth
      );

      if (decision === 'approved' && isResidentDuesCategory(tx.category) && !isUnderpaid && resident) {
        try {
          await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
            userProfileToRow({
              ...resident,
              lastPaidMonth: coverageAfter.streakEndMonth || tx.billingMonth,
              updatedAt: nowIso,
            }),
          ]);
        } catch (userUpdateErr) {
          if (userUpdateErr instanceof SheetsAuthExpiredError) throw userUpdateErr;
        }
      }

      const isMonthlyDuesTx = isResidentDuesCategory(tx.category);
      const txCategoryLabel = getCategoryLabel(tx.category);
      const shortfall = ledgerAfter.shortfall;
      const surplus = ledgerAfter.surplus;
      const isMultiMonthCovered =
        isMonthlyDuesTx &&
        decision === 'approved' &&
        !isUnderpaid &&
        coverageAfter.remainingMonthsFromRef > 1 &&
        Boolean(coverageAfter.streakEndMonth);
      const notif: UserNotification = {
        id: generateRecordId('ntf'),
        targetUid: tx.residentUid,
        senderUid: currentUser.uid,
        title: !isMonthlyDuesTx
          ? decision === 'rejected'
            ? `Bukti ${txCategoryLabel} Ditolak`
            : `Pembayaran ${txCategoryLabel} Disetujui`
          : decision === 'rejected'
          ? `Bukti Iuran ${formatMonthLabel(tx.billingMonth)} Ditolak`
          : isUnderpaid
          ? `Iuran ${formatMonthLabel(tx.billingMonth)} Kurang Bayar`
          : isMultiMonthCovered && coverageAfter.streakEndMonth
          ? `Iuran ${coverageAfter.remainingMonthsFromRef} Bulan (${formatMonthLabel(
              tx.billingMonth
            )} – ${formatMonthLabel(coverageAfter.streakEndMonth)}) Lunas`
          : `Iuran ${formatMonthLabel(tx.billingMonth)} Lunas & Disetujui`,
        message: !isMonthlyDuesTx
          ? decision === 'rejected'
            ? `Alasan: ${rejectionReason || 'Mohon unggah ulang foto bukti yang jelas.'}`
            : `Pembayaran ${txCategoryLabel} sebesar ${formatRupiah(
                tx.amount
              )} telah diverifikasi oleh pengurus RT.`
          : decision === 'rejected'
          ? `Alasan: ${rejectionReason || 'Mohon unggah ulang foto bukti yang jelas.'}`
          : isUnderpaid
          ? `Pembayaran ${formatRupiah(tx.amount)} diterima, namun masih kurang ${formatRupiah(
              shortfall
            )} dari tarif ${formatRupiah(ledgerAfter.requiredTariff)}.`
          : isMultiMonthCovered && coverageAfter.streakEndMonth
          ? `Pembayaran ${formatRupiah(tx.amount)} disetujui. Iuran LUNAS ${
              coverageAfter.remainingMonthsFromRef
            } bulan (${formatMonthLabel(tx.billingMonth)} – ${formatMonthLabel(
              coverageAfter.streakEndMonth
            )}).${
              coverageAfter.partialCarryOverForNext > 0
                ? ` Sisa saldo ${formatRupiah(
                    coverageAfter.partialCarryOverForNext
                  )} otomatis masuk ke ${formatMonthLabel(coverageAfter.nextUnpaidMonth)}.`
                : ''
            }`
          : surplus > 0
          ? `Pembayaran ${formatRupiah(tx.amount)} disetujui. Iuran ${formatMonthLabel(
              tx.billingMonth
            )} LUNAS dan kelebihan ${formatRupiah(
              surplus
            )} otomatis menjadi saldo bulan berikutnya.`
          : `Pembayaran ${formatRupiah(
              tx.amount
            )} telah diverifikasi oleh bendahara RT. Status iuran kini LUNAS.`,
        type: decision === 'approved' ? 'payment_approved' : 'payment_rejected',
        isRead: false,
        relatedId: tx.id,
        createdAt: nowIso,
      };
      try {
        await appendSheetRows(conn, SHEET_TABS.NOTIFICATIONS, [notificationToRow(notif)]);
      } catch (notifErr) {
        if (notifErr instanceof SheetsAuthExpiredError) throw notifErr;
      }

      try {
        await refreshSpreadsheetData(conn, true);
      } catch (refreshErr) {
        if (refreshErr instanceof SheetsAuthExpiredError) throw refreshErr;
      }

      showToast(
        decision === 'approved' ? 'Verifikasi Disetujui' : 'Bukti Pembayaran Ditolak',
        decision === 'approved'
          ? `Pembayaran ${tx.residentName} (${formatRupiah(tx.amount)}) berhasil diverifikasi.`
          : `Bukti pembayaran ${tx.residentName} telah ditolak dan warga diberitahu.`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        handleExpiredToken();
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal memverifikasi transaksi. Periksa koneksi internet Anda lalu coba lagi.';
        showToast('Gagal Memverifikasi', msg, true);
      }
    } finally {
      isMutatingRef.current = false;
    }
  };

  const canCurrentUserModifyTransaction = (tx: KasTransaction): boolean => {
    if (!currentUser || !profile || tx.isOfflinePending) return false;
    return isTransactionOwnedByUser(tx, profile);
  };

  // Temporary development helper: allow kas managers or transaction creator to permanently delete test records
  const canCurrentUserDeleteTransaction = (tx: KasTransaction): boolean => {
    if (!currentUser || !profile || tx.isOfflinePending) return false;
    if (tx.category === 'saldo_awal') return false;
    if (rbac.canManageKas && rbac.canManageKasIncomeAndVerify) return true;
    return isTransactionOwnedByUser(tx, profile);
  };

  const handleUpdateTransaction = async (
    tx: KasTransaction,
    updates: {
      type: TransactionType;
      category: TransactionCategory;
      title: string;
      amount: number;
      billingMonth: string;
      paymentMethod: PaymentMethod;
      notes: string;
      proofImageData?: string;
      status?: TransactionStatus;
      transactionDateIso?: string;
      residentUid?: string;
      residentName?: string;
      houseBlock?: string;
      familyStatus?: FamilyStatus;
      transferFromAccount?: TransferAccountId;
      transferToAccount?: TransferAccountId;
      transferFromChannel?: 'tunai' | 'transfer';
      transferToChannel?: 'tunai' | 'transfer';
      transferSourceTxIds?: string[];
    }
  ) => {
    if (!currentUser || !profile) return;
    if (!canCurrentUserModifyTransaction(tx)) {
      throw new Error('Hanya pengguna pembuat transaksi yang dapat mengedit transaksi ini.');
    }
    if (isTransactionCancelledOrRejected(tx)) {
      throw new Error(
        'Transaksi yang dibatalkan atau ditolak tidak dapat diedit langsung. Gunakan tombol Kirim Ulang.'
      );
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    const cleanAmount = Math.round(Number(updates.amount) || 0);
    if (cleanAmount <= 0) {
      throw new Error('Nominal transaksi harus lebih dari Rp 0.');
    }
    const cleanTitle = updates.title.trim().slice(0, 120);
    if (!cleanTitle) {
      throw new Error('Nama atau keterangan transaksi wajib diisi.');
    }
    const cleanMonth = updates.billingMonth.trim() || tx.billingMonth || getCurrentYearMonth();
    const isFullKasManager = rbac.canManageKas && rbac.canManageKasIncomeAndVerify;
    const lockedSpecialKind =
      isInternalTransferCategory(tx.category) || tx.category === 'saldo_awal';

    const hasSingleTransferEdit =
      tx.category === 'pindah_buku' &&
      Boolean(updates.transferFromAccount && updates.transferToAccount);

    let nextType: TransactionType =
      isFullKasManager && !lockedSpecialKind ? updates.type : tx.type;
    const nextCategory: TransactionCategory = lockedSpecialKind
      ? tx.category
      : updates.category;
    const requestedStatus: TransactionStatus = isFullKasManager
      ? updates.status && updates.status !== 'cancelled'
        ? updates.status
        : tx.status
      : nextType === 'income'
      ? 'pending'
      : tx.status;

    let nextPaymentMethod: PaymentMethod =
      !isFullKasManager && rbac.assignedCoordinatorAccount
        ? rbac.assignedCoordinatorAccount
        : updates.paymentMethod;
    let nextTransferFromAccount = tx.transferFromAccount;
    let nextTransferToAccount = tx.transferToAccount;
    let nextTransferFromChannel = tx.transferFromChannel;
    let nextTransferToChannel = tx.transferToChannel;

    if (hasSingleTransferEdit && updates.transferFromAccount && updates.transferToAccount) {
      const fromAcc = updates.transferFromAccount;
      const toAcc = updates.transferToAccount;
      const fromCh: 'tunai' | 'transfer' = updates.transferFromChannel || 'tunai';
      const toCh: 'tunai' | 'transfer' = updates.transferToChannel || fromCh;
      const isKeuRtInternal = fromAcc === 'keu_rt' && toAcc === 'keu_rt' && fromCh !== toCh;
      if (fromAcc === toAcc && !isKeuRtInternal) {
        throw new Error('Akun asal dan akun tujuan pindah buku tidak boleh sama.');
      }
      if (
        rbac.assignedCoordinatorAccount &&
        !rbac.canManageKasIncomeAndVerify &&
        (fromAcc !== rbac.assignedCoordinatorAccount || toAcc !== 'keu_rt')
      ) {
        throw new Error(
          'Transaksi Pindah Buku bagi Koordinator hanya dapat dilakukan 1 arah dari akun keuangannya sendiri ke Keu. RT.'
        );
      }
      const specs = getTransferLegSpecs(fromAcc, toAcc, cleanAmount, {
        fromChannel: fromAcc === 'keu_rt' ? fromCh : undefined,
        toChannel: toAcc === 'keu_rt' ? toCh : undefined,
      });
      nextType = specs.fromType;
      nextPaymentMethod =
        fromAcc === 'keu_rt' ? (fromCh === 'transfer' ? 'transfer' : 'tunai') : fromAcc;
      nextTransferFromAccount = fromAcc;
      nextTransferToAccount = toAcc;
      nextTransferFromChannel = fromCh;
      nextTransferToChannel = toCh;
    }

    const nowIso = new Date().toISOString();
    const requestedDateMs =
      rbac.canManageFinanceConfig && updates.transactionDateIso
        ? Date.parse(updates.transactionDateIso)
        : NaN;
    const effectiveCreatedAtIso = Number.isFinite(requestedDateMs)
      ? new Date(requestedDateMs).toISOString()
      : tx.createdAt;
    const effectiveUpdatedAtIso = Number.isFinite(requestedDateMs)
      ? effectiveCreatedAtIso
      : nowIso;

    const targetResident =
      isFullKasManager && updates.residentUid
        ? residents.find(
            (r) =>
              r.uid === updates.residentUid ||
              (r.registryId && r.registryId === updates.residentUid)
          )
        : undefined;

    let updatedTx: KasTransaction = {
      ...tx,
      type: nextType,
      category: nextCategory,
      title: cleanTitle,
      amount: cleanAmount,
      billingMonth: cleanMonth,
      residentUid:
        isFullKasManager && updates.residentUid
          ? targetResident?.uid || updates.residentUid
          : tx.residentUid,
      residentName:
        isFullKasManager && (targetResident?.displayName || updates.residentName)
          ? (targetResident?.displayName || updates.residentName || tx.residentName).slice(0, 80)
          : tx.residentName,
      houseBlock:
        isFullKasManager && (targetResident?.houseBlock || updates.houseBlock)
          ? (targetResident?.houseBlock || updates.houseBlock || tx.houseBlock).slice(0, 30)
          : tx.houseBlock,
      familyStatus:
        isFullKasManager && updates.familyStatus ? updates.familyStatus : tx.familyStatus,
      paymentMethod: nextPaymentMethod,
      ...(nextTransferFromAccount ? { transferFromAccount: nextTransferFromAccount } : {}),
      ...(nextTransferToAccount ? { transferToAccount: nextTransferToAccount } : {}),
      ...(nextTransferFromChannel ? { transferFromChannel: nextTransferFromChannel } : {}),
      ...(nextTransferToChannel ? { transferToChannel: nextTransferToChannel } : {}),
      ...(updates.transferSourceTxIds !== undefined
        ? (() => {
            const cleanIds = Array.from(
              new Set(updates.transferSourceTxIds.map((id) => id.trim()).filter(Boolean))
            );
            return {
              transferSourceTxId: cleanIds[0],
              transferSourceTxIds: cleanIds.length > 0 ? cleanIds : undefined,
            };
          })()
        : {}),
      proofImageData:
        updates.proofImageData !== undefined ? updates.proofImageData : tx.proofImageData || '',
      notes: updates.notes.trim().slice(0, 300),
      status: requestedStatus,
      createdByUid: tx.createdByUid || currentUser.uid,
      revisionTag: 'edited',
      createdAt: effectiveCreatedAtIso,
      updatedAt: effectiveUpdatedAtIso,
    };

    const editSingleTransfer = getSingleTransferDetails(updatedTx);
    if (
      editSingleTransfer &&
      (updatedTx.status === 'approved' || updatedTx.status === 'kurang_bayar')
    ) {
      const editBalanceCheck = validateSourceAccountBalance({
        transactions,
        sourceAccountId: editSingleTransfer.fromAccount,
        channel: editSingleTransfer.fromChannel,
        amount: updatedTx.amount,
        excludeTxIds: [tx.id],
        enforceForDelta: editSingleTransfer.fromDelta < 0 ? 'negative' : 'none',
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!editBalanceCheck.sufficient) {
        throw new Error(editBalanceCheck.errorMessage || 'Saldo akun sumber tidak mencukupi.');
      }
      const editDestDebtCheck = validateTransferDestinationBalance({
        transactions,
        destinationAccountId: editSingleTransfer.toAccount,
        amount: updatedTx.amount,
        excludeTxIds: [tx.id],
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!editDestDebtCheck.valid) {
        throw new Error(
          editDestDebtCheck.errorMessage || 'Nominal pelunasan melebihi sisa hutang pada akun tujuan.'
        );
      }
    } else if (
      updatedTx.type === 'expense' &&
      (updatedTx.status === 'approved' || updatedTx.status === 'kurang_bayar')
    ) {
      const editBalanceCheck = validateSourceAccountBalance({
        transactions,
        sourceAccountId: normalizeTransferAccount(updatedTx.paymentMethod),
        channel: getTransactionPaymentChannel(updatedTx),
        amount: updatedTx.amount,
        excludeTxIds: [tx.id],
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!editBalanceCheck.sufficient) {
        throw new Error(editBalanceCheck.errorMessage || 'Saldo akun sumber tidak mencukupi.');
      }
    }

    const resident = residents.find(
      (r) => r.uid === updatedTx.residentUid || (r.registryId && r.registryId === updatedTx.residentUid)
    );
    const effectiveResident: ResidentPublic = resident || {
      uid: updatedTx.residentUid,
      displayName: updatedTx.residentName,
      houseBlock: updatedTx.houseBlock,
      residentStatus: 'tetap',
      familyStatus: updatedTx.familyStatus || 'umum',
      elderlyMode: false,
      communityId: 'warga_rt',
    };

    const txUpdates: KasTransaction[] = [];
    const simulatedTxs = transactions.map((t) => (t.id === updatedTx.id ? updatedTx : t));

    if (
      updatedTx.type === 'income' &&
      isResidentDuesCategory(updatedTx.category) &&
      updatedTx.status !== 'pending' &&
      !isTransactionCancelledOrRejected(updatedTx)
    ) {
      const ledgerAfter = calculateResidentLedger(
        effectiveResident,
        simulatedTxs,
        updatedTx.billingMonth
      );
      const isUnderpaid = ledgerAfter.status === 'kurang_bayar';
      updatedTx = {
        ...updatedTx,
        status: isUnderpaid ? 'kurang_bayar' : 'approved',
      };
      txUpdates.push(updatedTx);

      if (!isUnderpaid) {
        const priorUnderpaid = transactions.filter(
          (t) =>
            t.id !== updatedTx.id &&
            isTransactionForResident(t, effectiveResident) &&
            t.type === 'income' &&
            isResidentDuesCategory(t.category) &&
            t.billingMonth === updatedTx.billingMonth &&
            t.status === 'kurang_bayar'
        );
        for (const prevTx of priorUnderpaid) {
          txUpdates.push({
            ...prevTx,
            status: 'approved',
            verifiedBy: currentUser.uid,
            updatedAt: nowIso,
          });
        }
      }
    } else {
      txUpdates.push(updatedTx);
    }

    isMutatingRef.current = true;
    try {
      await upsertSheetRowsByKey(
        conn,
        SHEET_TABS.TRANSACTIONS,
        txUpdates.map(transactionToRow)
      );

      const nextTxList = sortByCreatedAtDesc(
        transactions.map((t) => {
          const hit = txUpdates.find((u) => u.id === t.id);
          return hit || t;
        })
      );
      setTransactions(nextTxList);

      if (
        resident &&
        updatedTx.type === 'income' &&
        isResidentDuesCategory(updatedTx.category)
      ) {
        const latestApprovedMonth = nextTxList
          .filter(
            (t) =>
              isTransactionForResident(t, resident) &&
              t.type === 'income' &&
              isResidentDuesCategory(t.category) &&
              t.status === 'approved'
          )
          .map((t) => t.billingMonth)
          .sort()
          .pop();
        const coverageAfter =
          updatedTx.status === 'approved'
            ? getResidentPaidMonthsCoverage(effectiveResident, nextTxList, updatedTx.billingMonth)
            : null;
        await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
          userProfileToRow({
            ...resident,
            lastPaidMonth: coverageAfter?.streakEndMonth || latestApprovedMonth || '',
            updatedAt: nowIso,
          }),
        ]);
      }

      await refreshSpreadsheetData(conn, true);
      showToast(
        'Perubahan Transaksi Disimpan',
        `${updatedTx.title.slice(0, 60)} · ${formatRupiah(updatedTx.amount)}`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleCancelTransaction = async (
    tx: KasTransaction,
    cancelReason?: string,
    pairedTransferTxId?: string
  ) => {
    if (!currentUser || !profile) return;
    if (!canCurrentUserModifyTransaction(tx)) {
      throw new Error('Hanya pengguna pembuat transaksi yang dapat membatalkan transaksi ini.');
    }
    if (tx.status === 'cancelled') return;
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    const nowIso = new Date().toISOString();
    const cleanReason = (cancelReason || '').trim().slice(0, 200);
    const targets: KasTransaction[] = [tx];
    if (pairedTransferTxId && pairedTransferTxId !== tx.id) {
      const pairedTx = transactions.find((t) => t.id === pairedTransferTxId);
      if (pairedTx && pairedTx.status !== 'cancelled' && canCurrentUserModifyTransaction(pairedTx)) {
        targets.push(pairedTx);
      }
    }

    const cancelledList: KasTransaction[] = targets.map((item) => ({
      ...item,
      status: 'cancelled',
      rejectionReason: cleanReason || `Dibatalkan oleh ${profile.displayName}`,
      createdByUid: item.createdByUid || currentUser.uid,
      revisionTag: 'cancelled',
      updatedAt: nowIso,
    }));

    isMutatingRef.current = true;
    try {
      await upsertSheetRowsByKey(
        conn,
        SHEET_TABS.TRANSACTIONS,
        cancelledList.map(transactionToRow)
      );
      const cancelledById = new Map(cancelledList.map((item) => [item.id, item]));
      const nextTxs = transactions.map((t) => cancelledById.get(t.id) || t);
      setTransactions(nextTxs);

      if (tx.type === 'income' && isResidentDuesCategory(tx.category)) {
        const resident = residents.find(
          (r) => r.uid === tx.residentUid || (r.registryId && r.registryId === tx.residentUid)
        );
        if (resident) {
          const latestApprovedMonth = nextTxs
            .filter(
              (t) =>
                isTransactionForResident(t, resident) &&
                t.type === 'income' &&
                isResidentDuesCategory(t.category) &&
                t.status === 'approved'
            )
            .map((t) => t.billingMonth)
            .sort()
            .pop();
          try {
            await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
              userProfileToRow({
                ...resident,
                lastPaidMonth: latestApprovedMonth || '',
                updatedAt: nowIso,
              }),
            ]);
          } catch (userErr) {
            if (userErr instanceof SheetsAuthExpiredError) throw userErr;
          }
        }
      }

      await refreshSpreadsheetData(conn, true);
      showToast(
        'Transaksi Dibatalkan',
        cancelledList.length > 1
          ? `${cancelledList.length} catatan pindah buku terkait diberi label Batal dan tetap tercatat di riwayat.`
          : `${tx.title.slice(0, 60)} diberi label Batal dan tetap tercatat di riwayat. Anda dapat mengirim ulang transaksi ini.`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleResubmitTransaction = async (
    originalTx: KasTransaction,
    updates: {
      type: TransactionType;
      category: TransactionCategory;
      title: string;
      amount: number;
      billingMonth: string;
      paymentMethod: PaymentMethod;
      notes: string;
      proofImageData?: string;
      status?: TransactionStatus;
      transactionDateIso?: string;
      residentUid?: string;
      residentName?: string;
      houseBlock?: string;
      familyStatus?: FamilyStatus;
      transferFromAccount?: TransferAccountId;
      transferToAccount?: TransferAccountId;
      transferFromChannel?: 'tunai' | 'transfer';
      transferToChannel?: 'tunai' | 'transfer';
      transferSourceTxIds?: string[];
    }
  ) => {
    if (!currentUser || !profile) return;
    if (!canCurrentUserModifyTransaction(originalTx)) {
      throw new Error('Hanya pengguna pembuat transaksi yang dapat mengirim ulang transaksi ini.');
    }
    if (!isTransactionCancelledOrRejected(originalTx)) {
      throw new Error('Kirim ulang hanya berlaku untuk transaksi yang dibatalkan atau ditolak.');
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    const cleanAmount = Math.round(Number(updates.amount) || 0);
    if (cleanAmount <= 0) {
      throw new Error('Nominal transaksi harus lebih dari Rp 0.');
    }
    const cleanTitle = updates.title.trim().slice(0, 120);
    if (!cleanTitle) {
      throw new Error('Nama atau keterangan transaksi wajib diisi.');
    }
    const cleanMonth = updates.billingMonth.trim() || originalTx.billingMonth || getCurrentYearMonth();
    const isFullKasManager = rbac.canManageKas && rbac.canManageKasIncomeAndVerify;
    const lockedSpecialKind =
      isInternalTransferCategory(originalTx.category) || originalTx.category === 'saldo_awal';
    const hasSingleTransferEdit =
      originalTx.category === 'pindah_buku' &&
      Boolean(updates.transferFromAccount && updates.transferToAccount);

    let nextType: TransactionType =
      isFullKasManager && !lockedSpecialKind ? updates.type : originalTx.type;
    const nextCategory: TransactionCategory = lockedSpecialKind
      ? originalTx.category
      : updates.category;
    let nextPaymentMethod: PaymentMethod =
      !isFullKasManager && rbac.assignedCoordinatorAccount
        ? rbac.assignedCoordinatorAccount
        : updates.paymentMethod;
    let nextTransferFromAccount = originalTx.transferFromAccount;
    let nextTransferToAccount = originalTx.transferToAccount;
    let nextTransferFromChannel = originalTx.transferFromChannel;
    let nextTransferToChannel = originalTx.transferToChannel;

    if (hasSingleTransferEdit && updates.transferFromAccount && updates.transferToAccount) {
      const fromAcc = updates.transferFromAccount;
      const toAcc = updates.transferToAccount;
      const fromCh: 'tunai' | 'transfer' = updates.transferFromChannel || 'tunai';
      const toCh: 'tunai' | 'transfer' = updates.transferToChannel || fromCh;
      const isKeuRtInternal = fromAcc === 'keu_rt' && toAcc === 'keu_rt' && fromCh !== toCh;
      if (fromAcc === toAcc && !isKeuRtInternal) {
        throw new Error('Akun asal dan akun tujuan pindah buku tidak boleh sama.');
      }
      if (
        rbac.assignedCoordinatorAccount &&
        !rbac.canManageKasIncomeAndVerify &&
        (fromAcc !== rbac.assignedCoordinatorAccount || toAcc !== 'keu_rt')
      ) {
        throw new Error(
          'Transaksi Pindah Buku bagi Koordinator hanya dapat dilakukan 1 arah dari akun keuangannya sendiri ke Keu. RT.'
        );
      }
      const specs = getTransferLegSpecs(fromAcc, toAcc, cleanAmount, {
        fromChannel: fromAcc === 'keu_rt' ? fromCh : undefined,
        toChannel: toAcc === 'keu_rt' ? toCh : undefined,
      });
      nextType = specs.fromType;
      nextPaymentMethod =
        fromAcc === 'keu_rt' ? (fromCh === 'transfer' ? 'transfer' : 'tunai') : fromAcc;
      nextTransferFromAccount = fromAcc;
      nextTransferToAccount = toAcc;
      nextTransferFromChannel = fromCh;
      nextTransferToChannel = toCh;
    }

    const requestedDateMs =
      rbac.canManageFinanceConfig && updates.transactionDateIso
        ? Date.parse(updates.transactionDateIso)
        : NaN;
    const nowIso = Number.isFinite(requestedDateMs)
      ? new Date(requestedDateMs).toISOString()
      : new Date().toISOString();

    const targetResident =
      isFullKasManager && updates.residentUid
        ? residents.find(
            (r) =>
              r.uid === updates.residentUid ||
              (r.registryId && r.registryId === updates.residentUid)
          )
        : undefined;

    const initialStatus: TransactionStatus = isFullKasManager
      ? updates.status && !isTransactionCancelledOrRejected({ status: updates.status })
        ? updates.status
        : 'approved'
      : nextType === 'income'
      ? 'pending'
      : 'approved';

    let newTx: KasTransaction = {
      id: generateRecordId('tx'),
      type: nextType,
      category: nextCategory,
      title: cleanTitle,
      amount: cleanAmount,
      billingMonth: cleanMonth,
      residentUid:
        isFullKasManager && updates.residentUid
          ? targetResident?.uid || updates.residentUid
          : originalTx.residentUid || currentUser.uid,
      residentName:
        isFullKasManager && (targetResident?.displayName || updates.residentName)
          ? (
              targetResident?.displayName ||
              updates.residentName ||
              originalTx.residentName ||
              profile.displayName
            ).slice(0, 80)
          : originalTx.residentName || profile.displayName.slice(0, 80),
      houseBlock:
        isFullKasManager && (targetResident?.houseBlock || updates.houseBlock)
          ? (
              targetResident?.houseBlock ||
              updates.houseBlock ||
              originalTx.houseBlock ||
              profile.houseBlock
            ).slice(0, 30)
          : originalTx.houseBlock || profile.houseBlock.slice(0, 30),
      familyStatus:
        isFullKasManager && updates.familyStatus ? updates.familyStatus : originalTx.familyStatus,
      paymentMethod: nextPaymentMethod,
      proofImageData:
        updates.proofImageData !== undefined
          ? updates.proofImageData
          : originalTx.proofImageData || '',
      status: initialStatus,
      verifiedBy: initialStatus === 'approved' ? currentUser.uid : '',
      rejectionReason: '',
      notes: updates.notes.trim().slice(0, 300),
      communityId: 'warga_rt',
      createdByUid: currentUser.uid,
      revisionTag: 'resubmitted',
      resubmittedFromId: originalTx.id,
      ...(nextTransferFromAccount ? { transferFromAccount: nextTransferFromAccount } : {}),
      ...(nextTransferToAccount ? { transferToAccount: nextTransferToAccount } : {}),
      ...(nextTransferFromChannel ? { transferFromChannel: nextTransferFromChannel } : {}),
      ...(nextTransferToChannel ? { transferToChannel: nextTransferToChannel } : {}),
      ...(() => {
        const resolvedIds =
          updates.transferSourceTxIds !== undefined
            ? Array.from(
                new Set(updates.transferSourceTxIds.map((id) => id.trim()).filter(Boolean))
              )
            : originalTx.transferSourceTxIds && originalTx.transferSourceTxIds.length > 0
            ? originalTx.transferSourceTxIds
            : originalTx.transferSourceTxId
            ? [originalTx.transferSourceTxId]
            : [];
        return resolvedIds.length > 0
          ? {
              transferSourceTxId: resolvedIds[0],
              transferSourceTxIds: resolvedIds,
            }
          : {};
      })(),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const resubmitSingleTransfer = getSingleTransferDetails(newTx);
    if (
      resubmitSingleTransfer &&
      (newTx.status === 'approved' || newTx.status === 'kurang_bayar')
    ) {
      const resubmitBalanceCheck = validateSourceAccountBalance({
        transactions,
        sourceAccountId: resubmitSingleTransfer.fromAccount,
        channel: resubmitSingleTransfer.fromChannel,
        amount: newTx.amount,
        enforceForDelta: resubmitSingleTransfer.fromDelta < 0 ? 'negative' : 'none',
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!resubmitBalanceCheck.sufficient) {
        throw new Error(resubmitBalanceCheck.errorMessage || 'Saldo akun sumber tidak mencukupi.');
      }
      const resubmitDestDebtCheck = validateTransferDestinationBalance({
        transactions,
        destinationAccountId: resubmitSingleTransfer.toAccount,
        amount: newTx.amount,
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!resubmitDestDebtCheck.valid) {
        throw new Error(
          resubmitDestDebtCheck.errorMessage ||
            'Nominal pelunasan melebihi sisa hutang pada akun tujuan.'
        );
      }
    } else if (
      newTx.type === 'expense' &&
      (newTx.status === 'approved' || newTx.status === 'kurang_bayar')
    ) {
      const resubmitBalanceCheck = validateSourceAccountBalance({
        transactions,
        sourceAccountId: normalizeTransferAccount(newTx.paymentMethod),
        channel: getTransactionPaymentChannel(newTx),
        amount: newTx.amount,
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!resubmitBalanceCheck.sufficient) {
        throw new Error(resubmitBalanceCheck.errorMessage || 'Saldo akun sumber tidak mencukupi.');
      }
    }

    const resident = residents.find(
      (r) => r.uid === newTx.residentUid || (r.registryId && r.registryId === newTx.residentUid)
    );
    const effectiveResident: ResidentPublic = resident || {
      uid: newTx.residentUid,
      displayName: newTx.residentName,
      houseBlock: newTx.houseBlock,
      residentStatus: 'tetap',
      familyStatus: newTx.familyStatus || 'umum',
      elderlyMode: false,
      communityId: 'warga_rt',
    };

    const txUpdatesToUpsert: KasTransaction[] = [];
    const simulatedTxs = [newTx, ...transactions];
    if (
      newTx.type === 'income' &&
      isResidentDuesCategory(newTx.category) &&
      newTx.status !== 'pending'
    ) {
      const ledgerAfter = calculateResidentLedger(
        effectiveResident,
        simulatedTxs,
        newTx.billingMonth
      );
      const isUnderpaid = ledgerAfter.status === 'kurang_bayar';
      newTx = {
        ...newTx,
        status: isUnderpaid ? 'kurang_bayar' : 'approved',
      };
      if (!isUnderpaid) {
        const priorUnderpaid = transactions.filter(
          (t) =>
            isTransactionForResident(t, effectiveResident) &&
            t.type === 'income' &&
            isResidentDuesCategory(t.category) &&
            t.billingMonth === newTx.billingMonth &&
            t.status === 'kurang_bayar'
        );
        for (const prevTx of priorUnderpaid) {
          txUpdatesToUpsert.push({
            ...prevTx,
            status: 'approved',
            verifiedBy: currentUser.uid,
            updatedAt: nowIso,
          });
        }
      }
    }

    isMutatingRef.current = true;
    try {
      await appendSheetRows(conn, SHEET_TABS.TRANSACTIONS, [transactionToRow(newTx)]);
      if (txUpdatesToUpsert.length > 0) {
        await upsertSheetRowsByKey(
          conn,
          SHEET_TABS.TRANSACTIONS,
          txUpdatesToUpsert.map(transactionToRow)
        );
      }

      const upgradedById = new Map(txUpdatesToUpsert.map((u) => [u.id, u]));
      const nextTxList = sortByCreatedAtDesc([
        newTx,
        ...transactions.map((t) => upgradedById.get(t.id) || t),
      ]);
      setTransactions(nextTxList);

      if (
        resident &&
        newTx.type === 'income' &&
        isResidentDuesCategory(newTx.category) &&
        newTx.status === 'approved'
      ) {
        const coverageAfter = getResidentPaidMonthsCoverage(
          effectiveResident,
          nextTxList,
          newTx.billingMonth
        );
        try {
          await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
            userProfileToRow({
              ...resident,
              lastPaidMonth: coverageAfter.streakEndMonth || newTx.billingMonth,
              updatedAt: nowIso,
            }),
          ]);
        } catch (userErr) {
          if (userErr instanceof SheetsAuthExpiredError) throw userErr;
        }
      }

      await refreshSpreadsheetData(conn, true);
      showToast(
        'Transaksi Dikirim Ulang (Pembaruan)',
        `${newTx.title.slice(0, 60)} · ${formatRupiah(newTx.amount)}`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  // Temporary development action: permanently delete a transaction row from Google Sheets
  const handleDeleteTransaction = async (
    tx: KasTransaction,
    pairedTransferTxId?: string
  ) => {
    if (!currentUser || !profile) return;
    if (!canCurrentUserDeleteTransaction(tx)) {
      throw new Error('Anda tidak memiliki izin untuk menghapus transaksi ini.');
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    const idsToDelete: string[] = [tx.id];
    if (pairedTransferTxId && pairedTransferTxId !== tx.id) {
      const pairedTx = transactions.find((t) => t.id === pairedTransferTxId);
      if (pairedTx && canCurrentUserDeleteTransaction(pairedTx)) {
        idsToDelete.push(pairedTx.id);
      }
    }

    isMutatingRef.current = true;
    try {
      await deleteSheetRowsByKey(conn, SHEET_TABS.TRANSACTIONS, idsToDelete);
      const deletedSet = new Set(idsToDelete);
      const nextTxs = transactions.filter((t) => !deletedSet.has(t.id));
      setTransactions(nextTxs);

      if (tx.type === 'income' && isResidentDuesCategory(tx.category)) {
        const resident = residents.find(
          (r) => r.uid === tx.residentUid || (r.registryId && r.registryId === tx.residentUid)
        );
        if (resident) {
          const nowIso = new Date().toISOString();
          const latestApprovedMonth = nextTxs
            .filter(
              (t) =>
                isTransactionForResident(t, resident) &&
                t.type === 'income' &&
                isResidentDuesCategory(t.category) &&
                t.status === 'approved'
            )
            .map((t) => t.billingMonth)
            .sort()
            .pop();
          try {
            await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
              userProfileToRow({
                ...resident,
                lastPaidMonth: latestApprovedMonth || '',
                updatedAt: nowIso,
              }),
            ]);
          } catch (userErr) {
            if (userErr instanceof SheetsAuthExpiredError) throw userErr;
          }
        }
      }

      await refreshSpreadsheetData(conn, true);
      showToast(
        'Transaksi Dihapus Permanen',
        idsToDelete.length > 1
          ? `${idsToDelete.length} catatan pindah buku terkait berhasil dihapus permanen.`
          : `${tx.title.slice(0, 60)} berhasil dihapus permanen.`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  // Temporary development action: permanently delete multiple transactions in a single batch
  const handleDeleteTransactionsBulk = async (txList: KasTransaction[]) => {
    if (!currentUser || !profile) return;
    const deletable = txList.filter((tx) => canCurrentUserDeleteTransaction(tx));
    const uniqueById = new Map<string, KasTransaction>();
    for (const tx of deletable) {
      uniqueById.set(tx.id, tx);
    }
    const idsToDelete = Array.from(uniqueById.keys());
    if (idsToDelete.length === 0) {
      throw new Error('Tidak ada transaksi yang dapat dihapus permanen.');
    }

    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      await deleteSheetRowsByKey(conn, SHEET_TABS.TRANSACTIONS, idsToDelete);
      const deletedSet = new Set(idsToDelete);
      const nextTxs = transactions.filter((t) => !deletedSet.has(t.id));
      setTransactions(nextTxs);

      // Recalculate lastPaidMonth for all residents affected by deleted dues rows
      const affectedResidentsMap = new Map<string, ResidentPublic>();
      for (const tx of uniqueById.values()) {
        if (tx.type === 'income' && isResidentDuesCategory(tx.category)) {
          const resident = residents.find(
            (r) => r.uid === tx.residentUid || (r.registryId && r.registryId === tx.residentUid)
          );
          if (resident) {
            affectedResidentsMap.set(resident.uid, resident);
          }
        }
      }

      if (affectedResidentsMap.size > 0) {
        const nowIso = new Date().toISOString();
        const userRows = Array.from(affectedResidentsMap.values()).map((resident) => {
          const latestApprovedMonth = nextTxs
            .filter(
              (t) =>
                isTransactionForResident(t, resident) &&
                t.type === 'income' &&
                isResidentDuesCategory(t.category) &&
                t.status === 'approved'
            )
            .map((t) => t.billingMonth)
            .sort()
            .pop();
          return userProfileToRow({
            ...resident,
            lastPaidMonth: latestApprovedMonth || '',
            updatedAt: nowIso,
          });
        });
        try {
          await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, userRows);
        } catch (userErr) {
          if (userErr instanceof SheetsAuthExpiredError) throw userErr;
        }
      }

      await refreshSpreadsheetData(conn, true);
      showToast(
        'Hapus Massal Berhasil',
        `${idsToDelete.length} transaksi berhasil dihapus permanen.`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleSendPaymentReminders = async (
    unpaidResidents: ResidentPublic[],
    yearMonth: string
  ): Promise<number> => {
    if (!currentUser || unpaidResidents.length === 0) return 0;
    const conn = requireActiveSheet();
    if (!conn) return 0;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const rows = unpaidResidents.map((res) => {
        const resTariff = getResidentEffectiveTariffForMonth(
          res,
          yearMonth,
          transactions
        ).tariff;
        return notificationToRow({
          id: generateRecordId('ntf'),
          targetUid: res.uid,
          senderUid: currentUser.uid,
          title: `Pengingat Iuran ${formatMonthLabel(yearMonth)}`,
          message: `Yth. ${res.displayName} (${res.houseBlock}), iuran kas RT sebesar ${formatRupiah(
            resTariff
          )} jatuh tempo tanggal ${rtSettings.dueDayOfMonth}.`,
          type: 'payment_reminder',
          isRead: false,
          relatedId: yearMonth,
          createdAt: nowIso,
        });
      });

      await appendSheetRows(conn, SHEET_TABS.NOTIFICATIONS, rows);
      await refreshSpreadsheetData(conn, true);
      return unpaidResidents.length;
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
      return 0;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handlePublishAnnouncement = async (data: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    priority: 'normal' | 'urgent';
  }) => {
    if (!currentUser || !profile) return;
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const ann: Announcement = {
        id: generateRecordId('ann'),
        title: data.title.slice(0, 120),
        body: data.body.slice(0, 1000),
        category: data.category,
        priority: data.priority,
        authorUid: currentUser.uid,
        authorName: profile.displayName.slice(0, 80),
        communityId: 'warga_rt',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await appendSheetRows(conn, SHEET_TABS.ANNOUNCEMENTS, [announcementToRow(ann)]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleUpdateAnnouncement = async (
    ann: Announcement,
    data: {
      title: string;
      body: string;
      category: AnnouncementCategory;
      priority: 'normal' | 'urgent';
    }
  ) => {
    if (!currentUser || !rbac.canManageAnnouncements) return;
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const updated: Announcement = {
        ...ann,
        title: data.title.trim().slice(0, 120),
        body: data.body.trim().slice(0, 1000),
        category: data.category,
        priority: data.priority,
        updatedAt: new Date().toISOString(),
      };
      await upsertSheetRowsByKey(conn, SHEET_TABS.ANNOUNCEMENTS, [announcementToRow(updated)]);
      await refreshSpreadsheetData(conn, true);
      showToast('Pengumuman Diperbarui', `"${updated.title}" berhasil diperbarui.`);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    const conn = requireActiveSheet();
    if (!conn) return;

    isMutatingRef.current = true;
    try {
      await deleteSheetRowsByKey(conn, SHEET_TABS.ANNOUNCEMENTS, [id]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        handleExpiredToken();
      } else {
        showToast(
          'Gagal Menghapus Pengumuman',
          err instanceof Error ? err.message : 'Periksa koneksi internet Anda lalu coba lagi.',
          true
        );
      }
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleTriggerSOS = async (payload: {
    emergencyType: EmergencyType;
    description: string;
    locationText: string;
  }) => {
    if (!currentUser || !profile) return;

    const medicalSummaryParts = healthProfile.shareInEmergency
      ? [
          healthProfile.bloodType && healthProfile.bloodType !== 'Belum diketahui'
            ? `Gol. Darah: ${healthProfile.bloodType}`
            : '',
          healthProfile.allergies ? `Alergi: ${healthProfile.allergies}` : '',
          healthProfile.chronicConditions ? `Kondisi: ${healthProfile.chronicConditions}` : '',
          healthProfile.medications ? `Obat: ${healthProfile.medications}` : '',
          healthProfile.insuranceProvider ? `Faskes: ${healthProfile.insuranceProvider}` : '',
        ].filter(Boolean)
      : [];

    const emergencyContact =
      privateProfile.emergencyContactName && privateProfile.emergencyContactPhone
        ? `${privateProfile.emergencyContactName} (${privateProfile.emergencyContactPhone})`
        : privateProfile.phone || '';

    const docPayload = {
      reporterUid: currentUser.uid,
      reporterName: profile.displayName.slice(0, 80),
      houseBlock: profile.houseBlock.slice(0, 30),
      emergencyType: payload.emergencyType,
      description: payload.description.slice(0, 400),
      locationText: payload.locationText.slice(0, 160),
      medicalSummary: medicalSummaryParts.join(' · ').slice(0, 400),
      emergencyContact: emergencyContact.slice(0, 120),
      status: 'active' as const,
      responderName: '',
      communityId: 'warga_rt',
    };

    if (!isOnline) {
      enqueueOfflineAction({ kind: 'emergency_alert', payload: docPayload });
      setOfflineQueueCount(getOfflineQueue().length);
      return;
    }

    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const em: EmergencyAlert = {
        id: generateRecordId('em'),
        ...docPayload,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await appendSheetRows(conn, SHEET_TABS.EMERGENCIES, [emergencyToRow(em)]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleUpdateEmergencyStatus = async (
    alert: EmergencyAlert,
    status: 'responding' | 'resolved'
  ) => {
    if (!currentUser || !profile) return;
    const conn = requireActiveSheet();
    if (!conn) return;

    isMutatingRef.current = true;
    try {
      const updated: EmergencyAlert = {
        ...alert,
        status,
        responderName:
          rbac.canManageEmergencies && status === 'responding'
            ? profile.displayName.slice(0, 80)
            : alert.responderName || '',
        updatedAt: new Date().toISOString(),
      };
      await upsertSheetRowsByKey(conn, SHEET_TABS.EMERGENCIES, [emergencyToRow(updated)]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleUpdateEmergencyDetails = async (
    alert: EmergencyAlert,
    data: {
      emergencyType: EmergencyType;
      description: string;
      locationText: string;
    }
  ) => {
    if (!currentUser) return;
    if (!rbac.canManageEmergencies && alert.reporterUid !== currentUser.uid) return;
    const conn = requireActiveSheet();
    if (!conn) return;

    isMutatingRef.current = true;
    try {
      const updated: EmergencyAlert = {
        ...alert,
        emergencyType: data.emergencyType,
        description: data.description.trim().slice(0, 400),
        locationText: data.locationText.trim().slice(0, 160),
        updatedAt: new Date().toISOString(),
      };
      await upsertSheetRowsByKey(conn, SHEET_TABS.EMERGENCIES, [emergencyToRow(updated)]);
      await refreshSpreadsheetData(conn, true);
      showToast('Laporan Darurat Diperbarui', 'Detail laporan darurat berhasil diperbarui.');
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleDeleteEmergency = async (alert: EmergencyAlert) => {
    if (!currentUser) return;
    if (!rbac.canManageEmergencies && alert.reporterUid !== currentUser.uid) return;
    const conn = requireActiveSheet();
    if (!conn) return;

    isMutatingRef.current = true;
    try {
      await deleteSheetRowsByKey(conn, SHEET_TABS.EMERGENCIES, [alert.id]);
      await refreshSpreadsheetData(conn, true);
      showToast('Laporan Darurat Dihapus', 'Riwayat laporan darurat telah dihapus.');
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleSaveEncryptedHealthAndProfile = async (
    nextProfile: PrivateProfileData,
    nextHealth: PrivateHealthData
  ) => {
    if (!currentUser) return;
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    setPrivateProfile(nextProfile);
    setHealthProfile(nextHealth);

    const encProfile = await encryptSensitiveJson(currentUser.uid, nextProfile);
    const encHealth = await encryptSensitiveJson(currentUser.uid, nextHealth);

    const summary = [
      nextHealth.bloodType && nextHealth.bloodType !== 'Belum diketahui'
        ? `Gol. Darah: ${nextHealth.bloodType}`
        : '',
      nextHealth.allergies ? `Alergi: ${nextHealth.allergies}` : '',
      nextHealth.chronicConditions ? `Kondisi: ${nextHealth.chronicConditions}` : '',
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, 400);

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      await upsertSheetRowsByKey(conn, SHEET_TABS.PRIVATE_DATA, [
        privateDataToRow({
          id: `${currentUser.uid}_profile`,
          uid: currentUser.uid,
          docType: 'profile',
          encryptedPayload: encProfile,
          encryptionAlg: 'AES-GCM-256',
          updatedAt: nowIso,
        }),
        privateDataToRow({
          id: `${currentUser.uid}_health`,
          uid: currentUser.uid,
          docType: 'health',
          encryptedPayload: encHealth,
          encryptionAlg: 'AES-GCM-256',
          shareInEmergency: nextHealth.shareInEmergency,
          emergencySummary: summary,
          updatedAt: nowIso,
        }),
      ]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleSaveProfile = async (data: {
    displayName: string;
    houseBlock: string;
    residentStatus: ResidentStatus;
    familyStatus: FamilyStatus;
  }) => {
    if (!currentUser || !profile) return;
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    const prevFamilyStatus: FamilyStatus = profile.familyStatus || 'umum';
    const hasFamilyStatusChanged = data.familyStatus !== prevFamilyStatus;
    let nextFamilyStatusLog = profile.familyStatusLog;

    if (hasFamilyStatusChanged) {
      const effectiveMonth = getEffectiveFamilyStatusChangeMonth(
        transactions,
        currentUser.uid
      );
      nextFamilyStatusLog = buildUpdatedFamilyStatusLog(
        profile,
        data.familyStatus,
        effectiveMonth
      );
    }

    const canEditNonParticipant = rbac.canManageResidents || rbac.isFullAdmin;
    const safeResidentStatus: ResidentStatus = canEditNonParticipant
      ? data.residentStatus
      : profile.residentStatus === 'non_partisipan'
      ? 'non_partisipan'
      : data.residentStatus === 'non_partisipan'
      ? profile.residentStatus || 'tetap'
      : data.residentStatus;

    const nowIso = new Date().toISOString();
    const updatedProfile: ResidentPublic = {
      ...profile,
      displayName: data.displayName.slice(0, 80),
      houseBlock: data.houseBlock.slice(0, 30),
      residentStatus: safeResidentStatus,
      familyStatus: data.familyStatus,
      familyStatusLog: nextFamilyStatusLog,
      updatedAt: nowIso,
    };

    isMutatingRef.current = true;
    try {
      await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
        userProfileToRow(updatedProfile),
      ]);
      if (canEditNonParticipant && profile.registryId) {
        const ownReg = registryEntries.find((e) => e.registryId === profile.registryId);
        if (ownReg && ownReg.residentStatus !== safeResidentStatus) {
          await upsertSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, [
            registryEntryToRow({
              ...ownReg,
              fullName: updatedProfile.displayName,
              houseBlock: updatedProfile.houseBlock,
              residentStatus: safeResidentStatus,
              familyStatus: updatedProfile.familyStatus || ownReg.familyStatus,
              updatedAt: nowIso,
            }),
          ]);
        }
      }
      setProfile(updatedProfile);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleSaveRtSettings = async (data: Omit<RtSettings, 'updatedBy' | 'updatedAt'>) => {
    if (!currentUser) return;
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const nextSettings: RtSettings = {
        ...data,
        updatedBy: currentUser.uid,
        updatedAt: nowIso,
      };
      await upsertSheetRowsByKey(conn, SHEET_TABS.SETTINGS, [
        settingsToRow(nextSettings, nowIso),
      ]);
      setRtSettings(nextSettings);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAddFinancialAccount = async (data: {
    label: string;
    kind: FinancialAccountKind;
  }) => {
    if (!currentUser || !rbac.canManageFinanceConfig) {
      throw new Error('Hanya Admin (Ketua RT) dan Bendahara yang berwenang menambah Akun Keuangan.');
    }
    const cleanLabel = data.label.trim().replace(/\s+/g, ' ').slice(0, 48);
    if (!cleanLabel) {
      throw new Error('Nama akun keuangan wajib diisi.');
    }
    const baseSlug = slugifyIdentifier(cleanLabel);
    if (!baseSlug) {
      throw new Error('Nama akun keuangan tidak valid.');
    }
    const existingIds = new Set(financialAccounts.map((a) => a.id));
    const existingLabels = new Set(
      financialAccounts.map((a) => a.label.trim().toLowerCase())
    );
    if (existingLabels.has(cleanLabel.toLowerCase())) {
      throw new Error(`Akun keuangan "${cleanLabel}" sudah ada.`);
    }
    let id = baseSlug;
    let counter = 2;
    while (
      existingIds.has(id) ||
      id === 'tunai' ||
      id === 'bank' ||
      id === 'piutang' ||
      id === 'hutang' ||
      id === 'kartu_kredit'
    ) {
      id = `${baseSlug}_${counter}`;
      counter += 1;
    }

    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const newRecord: FinancialAccountRecord = {
        id,
        label: cleanLabel,
        kind: data.kind === 'coordinator' ? 'asset' : data.kind,
        isSystemDefault: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const nextAccounts = normalizeFinancialAccountRecords(
        [...financialAccounts, newRecord],
        activities
      );
      await upsertSheetRowsByKey(conn, SHEET_TABS.SETTINGS, [
        financialAccountsConfigToRow(nextAccounts, currentUser.uid, nowIso),
      ]);
      syncDynamicAccountsRegistry(nextAccounts, activities);
      setFinancialAccounts(nextAccounts);
      await refreshSpreadsheetData(conn, true);
      showToast('Akun Keuangan Ditambahkan', `Akun "${cleanLabel}" siap digunakan.`);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleDeleteFinancialAccount = async (accountId: string) => {
    if (!currentUser || !rbac.canManageFinanceConfig) {
      throw new Error('Hanya Admin (Ketua RT) dan Bendahara yang berwenang menghapus Akun Keuangan.');
    }
    const target = financialAccounts.find((a) => a.id === accountId);
    if (!target) {
      throw new Error('Akun keuangan tidak ditemukan.');
    }
    if (
      target.isSystemDefault ||
      target.id === 'keu_rt' ||
      target.id === 'pinjaman' ||
      target.id === 'pihak_ketiga_lainnya'
    ) {
      throw new Error(`Akun bawaan "${target.label}" tidak dapat dihapus.`);
    }
    if (target.activityId || activities.some((act) => act.accountId === target.id)) {
      throw new Error(
        `Akun "${target.label}" terhubung dengan Kegiatan. Hapus dari menu Kelola Kegiatan (jika saldo Rp 0).`
      );
    }
    const summaries = computeFinancialAccountSummaries(
      transactions,
      financialAccounts,
      activities
    );
    const balance = summaries.allById[target.id]?.balance || 0;
    if (Math.round(balance) !== 0) {
      throw new Error(
        `Akun "${target.label}" tidak dapat dihapus karena masih memiliki saldo ${formatRupiah(balance)}. Nolkan saldo terlebih dahulu.`
      );
    }

    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const nextAccounts = normalizeFinancialAccountRecords(
        financialAccounts.filter((a) => a.id !== accountId),
        activities
      );
      await upsertSheetRowsByKey(conn, SHEET_TABS.SETTINGS, [
        financialAccountsConfigToRow(nextAccounts, currentUser.uid, nowIso),
      ]);
      syncDynamicAccountsRegistry(nextAccounts, activities);
      setFinancialAccounts(nextAccounts);
      await refreshSpreadsheetData(conn, true);
      showToast('Akun Keuangan Dihapus', `Akun "${target.label}" telah dihapus.`);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAddActivity = async (data: { name: string }) => {
    if (!currentUser || !rbac.canManageFinanceConfig) {
      throw new Error('Hanya Admin (Ketua RT) dan Bendahara yang berwenang menambah Kegiatan.');
    }
    const cleanName = data.name.trim().replace(/\s+/g, ' ').slice(0, 48);
    if (!cleanName) {
      throw new Error('Nama kegiatan wajib diisi.');
    }
    if (activities.some((a) => a.name.trim().toLowerCase() === cleanName.toLowerCase())) {
      throw new Error(`Kegiatan "${cleanName}" sudah terdaftar.`);
    }

    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const newActivity = buildActivityRecordFromName(cleanName, activities, nowIso);
      const nextActivities = [...activities, newActivity];
      const nextAccounts = normalizeFinancialAccountRecords(financialAccounts, nextActivities);

      // Otomatis buat Kategori Penerimaan di tab kategori_transaksi
      const maxSortOrder = categories.reduce(
        (max, c) => Math.max(max, Number(c.sortOrder) || 0),
        10
      );
      const newCategory: TransactionCategoryRecord = {
        id: newActivity.categoryId,
        type: 'income',
        groupLabel: 'Penerimaan',
        label: newActivity.categoryLabel,
        showInResidentForm: true,
        active: true,
        sortOrder: maxSortOrder + 1,
        updatedAt: nowIso,
      };

      await Promise.all([
        upsertSheetRowsByKey(conn, SHEET_TABS.SETTINGS, [
          activitiesConfigToRow(nextActivities, currentUser.uid, nowIso),
          financialAccountsConfigToRow(nextAccounts, currentUser.uid, nowIso),
        ]),
        upsertSheetRowsByKey(conn, SHEET_TABS.CATEGORIES, [
          categoryRecordToRow(newCategory, nowIso),
        ]),
      ]);

      const nextCategories = [
        ...categories.filter((c) => c.id !== newCategory.id),
        newCategory,
      ].sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, 'id'));
      syncCategoryLabelRegistry(nextCategories);
      syncDynamicAccountsRegistry(nextAccounts, nextActivities);
      syncDynamicActivitiesRbac(nextActivities);
      setActivities(nextActivities);
      setFinancialAccounts(nextAccounts);
      setCategories(nextCategories);

      await refreshSpreadsheetData(conn, true);
      showToast(
        'Kegiatan Baru Dibuat',
        `${newActivity.name}: otomatis dibuat akun ${newActivity.accountLabel}, kategori ${newActivity.categoryLabel}, & role ${newActivity.positionLabel}.`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleDeleteActivity = async (activityId: string) => {
    if (!currentUser || !rbac.canManageFinanceConfig) {
      throw new Error('Hanya Admin (Ketua RT) dan Bendahara yang berwenang menghapus Kegiatan.');
    }
    const target = activities.find((a) => a.id === activityId);
    if (!target) {
      throw new Error('Kegiatan tidak ditemukan.');
    }
    const summaries = computeFinancialAccountSummaries(
      transactions,
      financialAccounts,
      activities
    );
    const currentBalance = summaries.coordinatorById[target.accountId]?.balance || 0;
    if (Math.round(currentBalance) !== 0) {
      throw new Error(
        `Kegiatan "${target.name}" tidak dapat dihapus karena akun "${target.accountLabel}" masih memiliki saldo ${formatRupiah(currentBalance)}. Pindahkan atau nolkan saldo terlebih dahulu.`
      );
    }

    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const nextActivities = activities.filter((a) => a.id !== activityId);
      const nextAccounts = normalizeFinancialAccountRecords(
        financialAccounts.filter((a) => a.id !== target.accountId && a.activityId !== activityId),
        nextActivities
      );

      await Promise.all([
        upsertSheetRowsByKey(conn, SHEET_TABS.SETTINGS, [
          activitiesConfigToRow(nextActivities, currentUser.uid, nowIso),
          financialAccountsConfigToRow(nextAccounts, currentUser.uid, nowIso),
        ]),
        deleteSheetRowsByKey(conn, SHEET_TABS.CATEGORIES, [target.categoryId]),
      ]);

      const nextCategories = categories.filter((c) => c.id !== target.categoryId);
      syncCategoryLabelRegistry(nextCategories);
      syncDynamicAccountsRegistry(nextAccounts, nextActivities);
      syncDynamicActivitiesRbac(nextActivities);
      setActivities(nextActivities);
      setFinancialAccounts(nextAccounts);
      setCategories(nextCategories);

      await refreshSpreadsheetData(conn, true);
      showToast(
        'Kegiatan Dihapus',
        `Kegiatan "${target.name}" beserta akun ${target.accountLabel}, kategori, & role ${target.positionLabel} telah dihapus.`
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleSaveCategories = async (
    nextCategoriesInput: TransactionCategoryRecord[],
    deletedIds: string[] = []
  ) => {
    if (!currentUser || !rbac.canManageFinanceConfig) {
      throw new Error('Hanya Admin (Ketua RT) dan Bendahara yang berwenang mengatur Kategori Transaksi.');
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const deletedSet = new Set(deletedIds.map((id) => id.trim()).filter(Boolean));
      const normalized = nextCategoriesInput
        .filter((c) => c.id && !deletedSet.has(c.id))
        .map((c, idx) => ({
          ...c,
          id: c.id.trim(),
          label: c.label.trim(),
          description: c.description?.trim() || undefined,
          groupLabel: c.groupLabel.trim() || 'Lainnya',
          sortOrder: idx + 1,
        }));

      const prevById = new Map(categories.map((c) => [c.id, c]));
      const changedRows: TransactionCategoryRecord[] = [];
      for (const nextRec of normalized) {
        const prev = prevById.get(nextRec.id);
        if (
          !prev ||
          prev.label !== nextRec.label ||
          (prev.description || '') !== (nextRec.description || '') ||
          prev.groupLabel !== nextRec.groupLabel ||
          prev.type !== nextRec.type ||
          prev.showInResidentForm !== nextRec.showInResidentForm ||
          prev.active !== nextRec.active ||
          Number(prev.sortOrder) !== Number(nextRec.sortOrder)
        ) {
          changedRows.push({ ...nextRec, updatedAt: nowIso });
        }
      }

      if (changedRows.length > 0) {
        await upsertSheetRowsByKey(
          conn,
          SHEET_TABS.CATEGORIES,
          changedRows.map((c) => categoryRecordToRow(c, nowIso))
        );
      }
      if (deletedIds.length > 0) {
        await deleteSheetRowsByKey(conn, SHEET_TABS.CATEGORIES, deletedIds);
      }

      syncCategoryLabelRegistry(normalized);
      setCategories(normalized);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleResetDefaultCategories = async () => {
    if (!currentUser || !rbac.canManageFinanceConfig) {
      throw new Error('Hanya Admin (Ketua RT) dan Bendahara yang berwenang mengatur ulang Kategori Transaksi.');
    }
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const defaults = getDefaultTransactionCategoryRecords(nowIso);
      const customKept = categories
        .filter(
          (c) =>
            c.id &&
            !CANONICAL_CATEGORY_IDS.has(c.id) &&
            !LEGACY_DROPDOWN_EXCLUDED_CATEGORY_IDS.has(c.id)
        )
        .map((c, idx) => ({
          ...c,
          sortOrder: defaults.length + idx + 1,
          updatedAt: nowIso,
        }));
      const nextAll = [...defaults, ...customKept];

      await upsertSheetRowsByKey(
        conn,
        SHEET_TABS.CATEGORIES,
        nextAll.map((c) => categoryRecordToRow(c, nowIso))
      );

      syncCategoryLabelRegistry(nextAll);
      setCategories(nextAll);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAddBannerSlide = async (data: {
    title: string;
    subtitle: string;
    imageData: string;
  }) => {
    if (!currentUser) return;
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return;

    const nextSortOrder =
      bannerSlides.length > 0
        ? Math.min(
            1000,
            Math.max(...bannerSlides.map((s) => Math.round(Number(s.sortOrder) || 0))) + 1
          )
        : 0;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const slide: BannerSlide = {
        id: generateRecordId('sld'),
        title: data.title.trim().slice(0, 80),
        subtitle: data.subtitle.trim().slice(0, 160),
        imageData: data.imageData,
        sortOrder: nextSortOrder,
        uploadedBy: currentUser.uid,
        communityId: 'warga_rt',
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await appendSheetRows(conn, SHEET_TABS.SLIDES, [slideToRow(slide)]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleUpdateBannerSlide = async (
    id: string,
    data: { title: string; subtitle: string }
  ) => {
    const conn = requireActiveSheet();
    if (!conn) return;
    const existing = bannerSlides.find((s) => s.id === id);
    if (!existing) return;

    isMutatingRef.current = true;
    try {
      const updated: BannerSlide = {
        ...existing,
        title: data.title.trim().slice(0, 80),
        subtitle: data.subtitle.trim().slice(0, 160),
        updatedAt: new Date().toISOString(),
      };
      await upsertSheetRowsByKey(conn, SHEET_TABS.SLIDES, [slideToRow(updated)]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleMoveBannerSlide = async (id: string, direction: 'up' | 'down') => {
    const conn = requireActiveSheet();
    if (!conn) return;
    const idx = bannerSlides.findIndex((s) => s.id === id);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= bannerSlides.length) return;

    const reordered = [...bannerSlides];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const updatedRows = reordered.map((slide, orderIdx) =>
        slideToRow({
          ...slide,
          sortOrder: orderIdx,
          updatedAt: nowIso,
        })
      );
      await upsertSheetRowsByKey(conn, SHEET_TABS.SLIDES, updatedRows);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleDeleteBannerSlide = async (id: string) => {
    const conn = requireActiveSheet();
    if (!conn) return;

    isMutatingRef.current = true;
    try {
      await deleteSheetRowsByKey(conn, SHEET_TABS.SLIDES, [id]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleAddRegistryEntry = async (data: {
    fullName: string;
    houseBlock: string;
    role: LoginRole;
    pengurusPosition?: PengurusPosition;
    permissions?: RbacPermission[];
    residentStatus: ResidentStatus;
    familyStatus: FamilyStatus;
    customTariff?: CustomTariffRule | null;
  }) => {
    if (!currentUser) return;
    const conn = requireActiveSheet();
    if (!conn) return;

    const registryId = await computeResidentRegistryId(data.fullName, data.houseBlock);
    const existing = registryEntries.find((e) => e.registryId === registryId);
    const isKoordEntry =
      rbac.isFullAdmin &&
      (data.role === 'koordinator' ||
        (data.role === 'pengurus' && isCoordinatorPosition(data.pengurusPosition)));
    const isPengurusRtEntry = rbac.isFullAdmin && data.role === 'pengurus' && !isKoordEntry;
    const isPrivilegedEntry = isKoordEntry || isPengurusRtEntry;
    const effectiveRole: LoginRole = isKoordEntry
      ? 'koordinator'
      : isPengurusRtEntry
      ? 'pengurus'
      : 'warga';
    const coordPositionOpts = getCoordinatorPositionOptions();
    const pengurusPosition: PengurusPosition | undefined = isKoordEntry
      ? data.pengurusPosition &&
        (coordPositionOpts.includes(data.pengurusPosition) ||
          isCoordinatorPosition(data.pengurusPosition))
        ? data.pengurusPosition
        : coordPositionOpts[0] || 'pengurus_lain'
      : isPengurusRtEntry
      ? data.pengurusPosition && PENGURUS_RT_POSITION_OPTIONS.includes(data.pengurusPosition)
        ? data.pengurusPosition
        : 'pengurus_lain'
      : undefined;
    const permissions: RbacPermission[] | undefined =
      isPrivilegedEntry && pengurusPosition
        ? normalizePengurusPermissions(pengurusPosition, data.permissions)
        : undefined;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const resolvedStatus: ResidentStatus =
        data.residentStatus === 'non_partisipan'
          ? 'non_partisipan'
          : effectiveRole === 'pengurus'
          ? 'pengurus'
          : data.residentStatus;
      const normalizedCustomTariff = normalizeCustomTariffRule(data.customTariff);
      const entry: ResidentRegistryEntry = existing
        ? {
            ...existing,
            fullName: data.fullName.trim().slice(0, 80),
            houseBlock: data.houseBlock.trim().slice(0, 30),
            role: effectiveRole,
            pengurusPosition: isPrivilegedEntry ? pengurusPosition : undefined,
            permissions: isPrivilegedEntry ? permissions : undefined,
            residentStatus: resolvedStatus,
            familyStatus: data.familyStatus,
            customTariff: normalizedCustomTariff,
            verificationStatus: existing.verificationStatus || 'verified',
            updatedAt: nowIso,
          }
        : {
            registryId,
            fullName: data.fullName.trim().slice(0, 80),
            houseBlock: data.houseBlock.trim().slice(0, 30),
            role: effectiveRole,
            ...(isPrivilegedEntry && pengurusPosition && permissions
              ? { pengurusPosition, permissions }
              : {}),
            residentStatus: resolvedStatus,
            familyStatus: data.familyStatus,
            ...(normalizedCustomTariff ? { customTariff: normalizedCustomTariff } : {}),
            verificationStatus: 'verified',
            claimedUid: '',
            claimedUsername: '',
            communityId: 'warga_rt',
            createdBy: currentUser.uid,
            createdAt: nowIso,
            updatedAt: nowIso,
          };

      await upsertSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, [
        registryEntryToRow(entry),
      ]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleBulkImportRegistry = async (
    items: Array<{
      fullName: string;
      houseBlock: string;
      role: LoginRole;
      pengurusPosition?: PengurusPosition;
      permissions?: RbacPermission[];
      residentStatus: ResidentStatus;
      familyStatus: FamilyStatus;
    }>
  ): Promise<number> => {
    if (!currentUser || items.length === 0) return 0;
    const conn = requireActiveSheet();
    if (!conn || !sheetInfo) return 0;

    const slice = items.slice(0, 200);

    isMutatingRef.current = true;
    try {
      const existingMap = new Map(registryEntries.map((e) => [e.registryId, e]));
      const nowIso = new Date().toISOString();
      const rowsToUpsert: string[][] = [];

      for (const item of slice) {
        const registryId = await computeResidentRegistryId(item.fullName, item.houseBlock);
        const existing = existingMap.get(registryId);
        const isKoordEntry =
          rbac.isFullAdmin &&
          (item.role === 'koordinator' ||
            (item.role === 'pengurus' && isCoordinatorPosition(item.pengurusPosition)));
        const isPengurusRtEntry = rbac.isFullAdmin && item.role === 'pengurus' && !isKoordEntry;
        const isPrivilegedEntry = isKoordEntry || isPengurusRtEntry;
        const effectiveRole: LoginRole = isKoordEntry
          ? 'koordinator'
          : isPengurusRtEntry
          ? 'pengurus'
          : 'warga';
        const coordOpts = getCoordinatorPositionOptions();
        const pos: PengurusPosition | undefined = isKoordEntry
          ? item.pengurusPosition &&
            (coordOpts.includes(item.pengurusPosition) ||
              isCoordinatorPosition(item.pengurusPosition))
            ? item.pengurusPosition
            : coordOpts[0] || 'pengurus_lain'
          : isPengurusRtEntry
          ? item.pengurusPosition && PENGURUS_RT_POSITION_OPTIONS.includes(item.pengurusPosition)
            ? item.pengurusPosition
            : 'pengurus_lain'
          : undefined;
        const perms: RbacPermission[] | undefined =
          isPrivilegedEntry && pos
            ? normalizePengurusPermissions(pos, item.permissions)
            : undefined;
        const resolvedStatus: ResidentStatus =
          item.residentStatus === 'non_partisipan'
            ? 'non_partisipan'
            : effectiveRole === 'koordinator'
            ? 'non_partisipan'
            : effectiveRole === 'pengurus'
            ? 'pengurus'
            : item.residentStatus;

        const entry: ResidentRegistryEntry = existing
          ? {
              ...existing,
              fullName: item.fullName.trim().slice(0, 80),
              houseBlock: item.houseBlock.trim().slice(0, 30),
              role: effectiveRole,
              pengurusPosition: isPrivilegedEntry ? pos : undefined,
              permissions: isPrivilegedEntry ? perms : undefined,
              residentStatus: resolvedStatus,
              familyStatus: item.familyStatus,
              verificationStatus: existing.verificationStatus || 'verified',
              updatedAt: nowIso,
            }
          : {
              registryId,
              fullName: item.fullName.trim().slice(0, 80),
              houseBlock: item.houseBlock.trim().slice(0, 30),
              role: effectiveRole,
              ...(isPrivilegedEntry && pos && perms ? { pengurusPosition: pos, permissions: perms } : {}),
              residentStatus: resolvedStatus,
              familyStatus: item.familyStatus,
              verificationStatus: 'verified',
              claimedUid: '',
              claimedUsername: '',
              communityId: 'warga_rt',
              createdBy: currentUser.uid,
              createdAt: nowIso,
              updatedAt: nowIso,
            };

        existingMap.set(registryId, entry);
        rowsToUpsert.push(registryEntryToRow(entry));
      }

      if (rowsToUpsert.length > 0) {
        await upsertSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, rowsToUpsert);
        await refreshSpreadsheetData(conn, true);
      }
      return rowsToUpsert.length;
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
      return 0;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleSyncExistingResidentsToRegistry = async (): Promise<number> => {
    if (!currentUser) return 0;
    const conn = requireActiveSheet();
    if (!conn) return 0;

    const existingIds = new Set(registryEntries.map((e) => e.registryId));
    const nowIso = new Date().toISOString();
    const newEntries: ResidentRegistryEntry[] = [];

    for (const res of residents) {
      const registryId = await computeResidentRegistryId(res.displayName, res.houseBlock);
      if (existingIds.has(registryId)) continue;
      const inferredRole: LoginRole =
        res.accountRole ||
        (isCoordinatorPosition(res.pengurusPosition)
          ? 'koordinator'
          : res.residentStatus === 'pengurus'
          ? 'pengurus'
          : 'warga');
      const isPrivilegedSync = inferredRole === 'pengurus' || inferredRole === 'koordinator';
      if (isPrivilegedSync && !rbac.isFullAdmin) continue;
      existingIds.add(registryId);
      const pos: PengurusPosition | undefined =
        inferredRole === 'koordinator'
          ? res.pengurusPosition && isCoordinatorPosition(res.pengurusPosition)
            ? res.pengurusPosition
            : getCoordinatorPositionOptions()[0] || 'pengurus_lain'
          : inferredRole === 'pengurus'
          ? res.pengurusPosition || 'ketua_rt'
          : undefined;
      const perms: RbacPermission[] | undefined =
        isPrivilegedSync && pos
          ? normalizePengurusPermissions(pos, res.permissions)
          : undefined;

      newEntries.push({
        registryId,
        fullName: res.displayName.slice(0, 80),
        houseBlock: res.houseBlock.slice(0, 30),
        role: inferredRole,
        ...(isPrivilegedSync && pos && perms
          ? { pengurusPosition: pos, permissions: perms }
          : {}),
        residentStatus: res.residentStatus,
        familyStatus: res.familyStatus || 'umum',
        claimedUid: res.username ? res.uid : '',
        claimedUsername: res.username || '',
        communityId: 'warga_rt',
        createdBy: currentUser.uid,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    if (newEntries.length === 0) return 0;

    isMutatingRef.current = true;
    try {
      await appendSheetRows(
        conn,
        SHEET_TABS.RESIDENT_REGISTRY,
        newEntries.map(registryEntryToRow)
      );
      await refreshSpreadsheetData(conn, true);
      return newEntries.length;
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
      return 0;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleUpdateRegistryRbac = async (
    entry: ResidentRegistryEntry,
    next: {
      role: LoginRole;
      pengurusPosition?: PengurusPosition;
      permissions?: RbacPermission[];
    }
  ) => {
    if (!rbac.isFullAdmin) return;
    const conn = requireActiveSheet();
    if (!conn) return;

    const isKoordNext =
      next.role === 'koordinator' ||
      (next.role === 'pengurus' && isCoordinatorPosition(next.pengurusPosition));
    const isPengurusRtNext = next.role === 'pengurus' && !isKoordNext;
    const isPrivilegedNext = isKoordNext || isPengurusRtNext;
    const effectiveRoleNext: LoginRole = isKoordNext
      ? 'koordinator'
      : isPengurusRtNext
      ? 'pengurus'
      : 'warga';
    const coordOptsNext = getCoordinatorPositionOptions();
    const pos: PengurusPosition = isKoordNext
      ? next.pengurusPosition &&
        (coordOptsNext.includes(next.pengurusPosition) ||
          isCoordinatorPosition(next.pengurusPosition))
        ? next.pengurusPosition
        : coordOptsNext[0] || 'pengurus_lain'
      : next.pengurusPosition && PENGURUS_RT_POSITION_OPTIONS.includes(next.pengurusPosition)
      ? next.pengurusPosition
      : 'pengurus_lain';
    const perms = isPrivilegedNext ? normalizePengurusPermissions(pos, next.permissions) : [];

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const nextResidentStatus: ResidentStatus =
        isKoordNext || entry.residentStatus === 'non_partisipan'
          ? 'non_partisipan'
          : isPengurusRtNext
          ? 'pengurus'
          : entry.residentStatus === 'kontrak'
          ? 'kontrak'
          : 'tetap';
      const updatedReg: ResidentRegistryEntry = {
        ...entry,
        role: effectiveRoleNext,
        residentStatus: nextResidentStatus,
        pengurusPosition: isPrivilegedNext ? pos : undefined,
        permissions: isPrivilegedNext ? perms : undefined,
        updatedAt: nowIso,
      };
      await upsertSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, [
        registryEntryToRow(updatedReg),
      ]);

      if (entry.claimedUid) {
        const claimedProfile = residents.find((r) => r.uid === entry.claimedUid);
        if (claimedProfile) {
          await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
            userProfileToRow({
              ...claimedProfile,
              residentStatus: nextResidentStatus,
              accountRole: effectiveRoleNext,
              pengurusPosition: isPrivilegedNext ? pos : undefined,
              permissions: isPrivilegedNext ? perms : undefined,
              updatedAt: nowIso,
            }),
          ]);
        }

        if (entry.claimedUsername) {
          const claimedAcc = userAccounts.find(
            (a) => normalizeUsername(a.username) === normalizeUsername(entry.claimedUsername || '')
          );
          if (claimedAcc) {
            await upsertSheetRowsByKey(conn, SHEET_TABS.USER_ACCOUNTS, [
              userAccountToRow({
                ...claimedAcc,
                role: effectiveRoleNext,
              }),
            ]);
          }
        }

        if (isPrivilegedNext) {
          const existingAdmin = adminRecords.find((a) => a.uid === entry.claimedUid);
          const nextAdmin: AdminRoleRecord = {
            uid: entry.claimedUid,
            email:
              existingAdmin?.email ||
              (entry.claimedUsername
                ? usernameToAuthEmail(entry.claimedUsername)
                : `${entry.claimedUid}@akun.siskeurt12.id`),
            name: entry.fullName.slice(0, 80),
            role: pos,
            permissions: perms,
            registryId: entry.registryId,
            createdAt: existingAdmin?.createdAt || nowIso,
          };
          await upsertSheetRowsByKey(conn, SHEET_TABS.ADMINS, [adminRecordToRow(nextAdmin)]);
          if (entry.claimedUid === currentUser?.uid) {
            setAdminRecord(nextAdmin);
          }
        } else {
          await deleteSheetRowsByKey(conn, SHEET_TABS.ADMINS, [entry.claimedUid]);
          if (entry.claimedUid === currentUser?.uid && !isBootstrappedAdminUser) {
            setAdminRecord(null);
          }
        }
      }

      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleUpdateRegistryDetails = async (
    entry: ResidentRegistryEntry,
    next: {
      fullName: string;
      houseBlock: string;
      residentStatus: ResidentStatus;
      familyStatus: FamilyStatus;
      customTariff?: CustomTariffRule | null;
    }
  ) => {
    if (!rbac.canManageResidents) return;
    if (!rbac.isFullAdmin && (entry.role === 'pengurus' || entry.role === 'koordinator')) return;
    const conn = requireActiveSheet();
    if (!conn) return;

    const trimmedName = next.fullName.trim().slice(0, 80);
    const trimmedBlock = next.houseBlock.trim().slice(0, 30);
    if (!trimmedName || !trimmedBlock) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const resolvedResidentStatus: ResidentStatus = next.residentStatus;
      const normalizedCustomTariff = normalizeCustomTariffRule(next.customTariff);
      const updatedReg: ResidentRegistryEntry = {
        ...entry,
        fullName: trimmedName,
        houseBlock: trimmedBlock,
        residentStatus: resolvedResidentStatus,
        familyStatus: next.familyStatus,
        customTariff: normalizedCustomTariff,
        updatedAt: nowIso,
      };
      await upsertSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, [
        registryEntryToRow(updatedReg),
      ]);

      if (entry.claimedUid) {
        const claimedProfile = residents.find((r) => r.uid === entry.claimedUid);
        if (claimedProfile) {
          const prevFam: FamilyStatus = claimedProfile.familyStatus || 'umum';
          let nextFamLog = claimedProfile.familyStatusLog;
          if (next.familyStatus !== prevFam) {
            const effMonth = getEffectiveFamilyStatusChangeMonth(
              transactions,
              claimedProfile.uid
            );
            nextFamLog = buildUpdatedFamilyStatusLog(
              claimedProfile,
              next.familyStatus,
              effMonth
            );
          }
          const updatedProf: ResidentPublic = {
            ...claimedProfile,
            displayName: trimmedName,
            houseBlock: trimmedBlock,
            residentStatus: resolvedResidentStatus,
            familyStatus: next.familyStatus,
            familyStatusLog: nextFamLog,
            customTariff: normalizedCustomTariff,
            updatedAt: nowIso,
          };
          await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
            userProfileToRow(updatedProf),
          ]);
          if (claimedProfile.uid === currentUser?.uid) {
            setProfile(updatedProf);
          }
        }

        if (entry.role === 'pengurus' || entry.role === 'koordinator') {
          const existingAdm = adminRecords.find((a) => a.uid === entry.claimedUid);
          if (existingAdm) {
            const nextAdm: AdminRoleRecord = {
              ...existingAdm,
              name: trimmedName,
            };
            await upsertSheetRowsByKey(conn, SHEET_TABS.ADMINS, [adminRecordToRow(nextAdm)]);
            if (existingAdm.uid === currentUser?.uid) {
              setAdminRecord(nextAdm);
            }
          }
        }
      }

      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleResetRegistryClaim = async (entry: ResidentRegistryEntry) => {
    const conn = requireActiveSheet();
    if (!conn) return;

    isMutatingRef.current = true;
    try {
      const updated: ResidentRegistryEntry = {
        ...entry,
        claimedUid: '',
        claimedUsername: '',
        updatedAt: new Date().toISOString(),
      };
      await upsertSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, [
        registryEntryToRow(updated),
      ]);
      if (entry.claimedUsername) {
        await deleteSheetRowsByKey(conn, SHEET_TABS.USER_ACCOUNTS, [entry.claimedUsername]);
      }
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        handleExpiredToken();
      } else {
        showToast(
          'Gagal Mereset Klaim Akun',
          err instanceof Error ? err.message : 'Periksa koneksi internet Anda lalu coba lagi.',
          true
        );
      }
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleSetRegistryVerification = async (
    entry: ResidentRegistryEntry,
    nextStatus: VerificationStatus
  ) => {
    const conn = requireActiveSheet();
    if (!conn) return;

    isMutatingRef.current = true;
    try {
      const nowIso = new Date().toISOString();
      const updatedReg: ResidentRegistryEntry = {
        ...entry,
        verificationStatus: nextStatus,
        updatedAt: nowIso,
      };
      await upsertSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, [
        registryEntryToRow(updatedReg),
      ]);
      if (entry.claimedUid) {
        const claimedProf = residents.find((r) => r.uid === entry.claimedUid);
        if (claimedProf) {
          await upsertSheetRowsByKey(conn, SHEET_TABS.USERS, [
            userProfileToRow({
              ...claimedProf,
              verificationStatus: nextStatus,
              updatedAt: nowIso,
            }),
          ]);
        }
      }
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
      else throw err;
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleDeleteRegistryEntry = async (entry: ResidentRegistryEntry) => {
    const conn = requireActiveSheet();
    if (!conn) return;

    isMutatingRef.current = true;
    try {
      await deleteSheetRowsByKey(conn, SHEET_TABS.RESIDENT_REGISTRY, [entry.registryId]);
      if (entry.claimedUsername) {
        await deleteSheetRowsByKey(conn, SHEET_TABS.USER_ACCOUNTS, [entry.claimedUsername]);
      }
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        handleExpiredToken();
      } else {
        showToast(
          'Gagal Menghapus Data Warga',
          err instanceof Error ? err.message : 'Periksa koneksi internet Anda lalu coba lagi.',
          true
        );
      }
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleMarkNotificationRead = async (id: string) => {
    const conn = requireActiveSheet();
    if (!conn) return;
    const target = allNotifications.find((n) => n.id === id);
    if (!target || target.isRead) return;

    isMutatingRef.current = true;
    try {
      await upsertSheetRowsByKey(conn, SHEET_TABS.NOTIFICATIONS, [
        notificationToRow({ ...target, isRead: true }),
      ]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    const conn = requireActiveSheet();
    if (!conn) return;

    isMutatingRef.current = true;
    try {
      await upsertSheetRowsByKey(
        conn,
        SHEET_TABS.NOTIFICATIONS,
        unread.map((n) => notificationToRow({ ...n, isRead: true }))
      );
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
    } finally {
      isMutatingRef.current = false;
    }
  };

  const handleDeleteNotification = async (id: string) => {
    const conn = requireActiveSheet();
    if (!conn) return;
    const target = allNotifications.find((n) => n.id === id);
    if (
      !target ||
      (currentUser &&
        target.targetUid !== currentUser.uid &&
        !(profile?.registryId && target.targetUid === profile.registryId))
    ) {
      return;
    }

    isMutatingRef.current = true;
    try {
      await deleteSheetRowsByKey(conn, SHEET_TABS.NOTIFICATIONS, [id]);
      await refreshSpreadsheetData(conn, true);
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) handleExpiredToken();
    } finally {
      isMutatingRef.current = false;
    }
  };

  return (
    <>
      {!currentUser || !profile ? (
        <LoginScreen
          googleConnected={googleConnected}
          googleUserEmail={googleUserEmail}
          sheetInfo={sheetInfo}
          isConnectingSheet={isConnectingSheet}
          isDatabaseEmpty={
            Boolean(sheetInfo?.spreadsheetId) &&
            hasSyncedSheetOnce &&
            adminRecords.length === 0 &&
            residents.length === 0 &&
            registryEntries.length === 0
          }
          onConnectWebApp={handleConnectWebApp}
          onBootstrapFirstAdmin={handleBootstrapFirstAdmin}
          onGoogleConnect={handleGoogleConnect}
          onGoogleDisconnect={handleGoogleDisconnect}
          onConnectSpreadsheetById={handleConnectSpreadsheetById}
          onLoginWithCredentials={handleLoginWithCredentials}
          onRegisterAccount={handleRegisterAccount}
          onGoogleAdminLogin={handleGoogleAdminLogin}
          isLoggingIn={isLoggingIn}
          loginError={loginError}
          onClearError={() => setLoginError(null)}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          elderlyMode={elderlyMode}
          onToggleElderlyMode={() => setElderlyMode((e) => !e)}
          isOnline={isOnline}
          bannerSlides={bannerSlides}
        />
      ) : (
        (() => {
          const offlineItems = getOfflineQueue();
          const mergedTransactions: KasTransaction[] = [
            ...offlineItems
              .filter((q) => q.kind === 'dues_submission')
              .map((q) => ({
                id: q.localId,
                ...(q.payload as Omit<KasTransaction, 'id'>),
                createdAt: q.createdAtIso,
                isOfflinePending: true,
              })),
            ...transactions,
          ];
          const mergedEmergencies: EmergencyAlert[] = [
            ...offlineItems
              .filter((q) => q.kind === 'emergency_alert')
              .map((q) => ({
                id: q.localId,
                ...(q.payload as Omit<EmergencyAlert, 'id'>),
                createdAt: q.createdAtIso,
                isOfflinePending: true,
              })),
            ...emergencies,
          ];

          const activeEmergencyCount = mergedEmergencies.filter(
            (e) => e.status !== 'resolved'
          ).length;

          return (
            <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16 lg:pb-8 overflow-x-clip">
              <HeaderNav
                activeTab={activeTab}
                onNavigate={(tab) => {
                  setActiveTab(tab);
                  setOpenPaymentModalOnKas(false);
                  setKasInitialFilterTab('all');
                  scrollPageToTop();
                }}
                isPengurus={rbac.isPengurus}
                notifications={notifications}
                onMarkNotificationRead={handleMarkNotificationRead}
                onMarkAllRead={handleMarkAllRead}
                onDeleteNotification={handleDeleteNotification}
                onOpenSettings={() => setSettingsOpen(true)}
                activeEmergencyCount={activeEmergencyCount}
                onLogout={handleLogout}
              />

              {/* Non-intrusive Real-Time Toast Banner */}
              {liveToast && (
                <div
                  role="status"
                  className={`fixed top-16 right-4 z-50 max-w-sm w-[calc(100%-2rem)] rounded-2xl p-4 shadow-xl border flex items-start gap-3 ${
                    liveToast.urgent
                      ? 'bg-red-600 text-white border-red-500'
                      : 'bg-slate-900 dark:bg-slate-800 text-white border-slate-700'
                  }`}
                >
                  <BellRing className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold">{liveToast.title}</p>
                    <p className="text-xs opacity-90 mt-0.5 line-clamp-2">{liveToast.body}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLiveToast(null)}
                    aria-label="Tutup pemberitahuan"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Offline / Pending Sync Notice */}
              {(!isOnline || offlineQueueCount > 0) && (
                <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 print:hidden">
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                    <div className="flex items-center gap-2.5">
                      <WifiOff className="w-4 h-4 shrink-0" />
                      <span>
                        {!isOnline
                          ? 'Mode Offline Aktif — Data kas & profil darurat tetap dapat diakses. Perubahan siap disinkronkan ke Google Spreadsheet saat online.'
                          : `${offlineQueueCount} data offline siap disinkronkan ke Google Spreadsheet.`}
                      </span>
                    </div>
                    {isOnline && offlineQueueCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void flushOfflineQueue()}
                        className="min-h-[36px] px-3 rounded-lg bg-amber-600 text-white font-semibold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Sinkronkan</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Non-blocking New User Interactive Tutorial Banner */}
              {showNewUserBanner && (
                <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 print:hidden">
                  <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <BookOpen className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          Selamat datang di KasWarga RT! Baru pertama kali menggunakan aplikasi?
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                          Ikuti panduan interaktif 1 menit untuk mengenal cara bayar iuran, cek laporan, dan tombol darurat SOS.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          localStorage.setItem(`kaswarga_seen_intro_${currentUser.uid}`, '1');
                          setShowNewUserBanner(false);
                          setTutorialOpen(true);
                        }}
                        className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        Mulai Panduan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          localStorage.setItem(`kaswarga_seen_intro_${currentUser.uid}`, '1');
                          setShowNewUserBanner(false);
                        }}
                        className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40 cursor-pointer"
                      >
                        Nanti Saja
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Admin Database Setup Panel (only after Admin login when no Spreadsheet exists) */}
              {!sheetInfo && (
                <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 print:hidden">
                  {rbac.isFullAdmin ? (
                    <div className="rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 p-4 sm:p-5 space-y-3.5 shadow-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                            <FileSpreadsheet className="w-5 h-5" />
                          </div>
                          <div>
                            <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
                              Database Google Spreadsheet Belum Dibuat
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                              Anda sudah masuk sebagai Admin ({rbac.positionLabel}). Buat database Google Spreadsheet baru di Google Drive Anda atau hubungkan Spreadsheet RT yang sudah ada.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isConnectingSheet || !isOnline}
                          onClick={() => void handleCreateSpreadsheet()}
                          className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                        >
                          <FolderPlus className="w-4 h-4 shrink-0" />
                          <span>
                            {isConnectingSheet
                              ? 'Menyiapkan Spreadsheet...'
                              : 'Buat Database Spreadsheet Baru'}
                          </span>
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-800/70">
                        <input
                          type="text"
                          value={adminSheetInput}
                          onChange={(e) => setAdminSheetInput(e.target.value)}
                          placeholder="Atau tempel URL / ID Google Spreadsheet RT yang sudah ada..."
                          className="flex-1 min-w-0 min-h-[40px] px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-xs"
                        />
                        <button
                          type="button"
                          disabled={isConnectingSheet || !adminSheetInput.trim() || !isOnline}
                          onClick={async () => {
                            await handleConnectSpreadsheetById(adminSheetInput);
                            setAdminSheetInput('');
                          }}
                          className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>Hubungkan Spreadsheet</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                      Database Google Spreadsheet belum terhubung. Silakan hubungi Ketua RT untuk membuat atau membagikan Spreadsheet RT.
                    </div>
                  )}
                </div>
              )}

              <main className="max-w-6xl mx-auto px-3 sm:px-6 py-3.5 sm:py-8">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                >
                  {activeTab === 'beranda' && (
                    <DashboardView
                      profile={profile}
                      rbac={rbac}
                      rtSettings={rtSettings}
                      financialAccounts={financialAccounts}
                      activities={activities}
                      transactions={mergedTransactions}
                      residents={residents}
                      registryEntries={registryEntries}
                      announcements={announcements}
                      emergencies={mergedEmergencies}
                      onNavigate={setActiveTab}
                      onOpenTutorial={() => setTutorialOpen(true)}
                      onQuickPayDues={() => {
                        setKasInitialFilterTab('all');
                        setOpenPaymentModalOnKas(!isCoordinatorPosition(rbac.position));
                        setActiveTab('kas');
                      }}
                      onViewMyDues={() => {
                        setOpenPaymentModalOnKas(false);
                        setKasInitialFilterTab(
                          rbac.isPengurus && !isCoordinatorPosition(rbac.position) ? 'mine' : 'all'
                        );
                        setFocusKasTransactionsKey((k) => k + 1);
                        setActiveTab('kas');
                      }}
                      darkMode={darkMode}
                      onToggleDarkMode={() => setDarkMode((d) => !d)}
                      elderlyMode={elderlyMode}
                      onToggleElderlyMode={() => void handleToggleElderlyMode()}
                    />
                  )}

                  {activeTab === 'kas' && (
                    <CashflowAndDuesView
                      profile={profile}
                      residents={residents}
                      registryEntries={registryEntries}
                      categories={categories}
                      financialAccounts={financialAccounts}
                      activities={activities}
                      isPengurus={rbac.isPengurus}
                      isFullAdmin={rbac.isFullAdmin}
                      isBendahara={rbac.position === 'bendahara'}
                      canManageKas={rbac.canManageKas}
                      canManageKasIncomeAndVerify={rbac.canManageKasIncomeAndVerify}
                      canEditOpeningBalance={rbac.canManageFinanceConfig}
                      canSetCustomTransactionDateTime={rbac.canManageFinanceConfig}
                      assignedCoordinatorAccount={rbac.assignedCoordinatorAccount}
                      isOnline={isOnline}
                      rtSettings={rtSettings}
                      transactions={mergedTransactions}
                      openPaymentModalInitially={openPaymentModalOnKas}
                      initialFilterTab={kasInitialFilterTab}
                      focusTransactionsKey={focusKasTransactionsKey}
                      onCloseInitialPaymentModal={() => setOpenPaymentModalOnKas(false)}
                      onSubmitDues={handleSubmitDues}
                      onSubmitDuesBatch={handleSubmitDuesBatch}
                      onAdminCreateTransaction={handleAdminCreateTransaction}
                      onAdminCreateTransactionBatch={handleAdminCreateTransactionBatch}
                      onUpdateAdminSplitGroup={handleUpdateAdminSplitGroup}
                      onAdminTransferAccounts={handleAdminTransferAccounts}
                      onAdminTransferAccountsBatch={handleAdminTransferAccountsBatch}
                      onAdminSetOpeningBalance={handleAdminSetOpeningBalance}
                      onAdminVerifyTransaction={handleAdminVerifyTransaction}
                      onUpdateTransaction={handleUpdateTransaction}
                      onCancelTransaction={handleCancelTransaction}
                      onResubmitTransaction={handleResubmitTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                      onDeleteTransactionsBulk={handleDeleteTransactionsBulk}
                    />
                  )}

                  {activeTab === 'laporan' && (
                    <MonthlyReportView
                      canManageReports={rbac.canManageReports}
                      canManageResidents={rbac.canManageResidents}
                      assignedCoordinatorAccount={
                        rbac.assignedCoordinatorAccount && !rbac.canManageKasIncomeAndVerify
                          ? rbac.assignedCoordinatorAccount
                          : null
                      }
                      rtSettings={rtSettings}
                      financialAccounts={financialAccounts}
                      activities={activities}
                      transactions={mergedTransactions}
                      categories={categories}
                      residents={residents}
                      registryEntries={registryEntries}
                      onSendPaymentReminders={handleSendPaymentReminders}
                      onOpenResidentRegistry={() => setRegistryOpen(true)}
                    />
                  )}

                  {activeTab === 'pengumuman' && (
                    <AnnouncementsView
                      canManageAnnouncements={rbac.canManageAnnouncements}
                      announcements={announcements}
                      onPublishAnnouncement={handlePublishAnnouncement}
                      onUpdateAnnouncement={handleUpdateAnnouncement}
                      onDeleteAnnouncement={handleDeleteAnnouncement}
                    />
                  )}
                </motion.div>
              </main>

              <MobileBottomNav
                activeTab={activeTab}
                onNavigate={(tab) => {
                  setActiveTab(tab);
                  setOpenPaymentModalOnKas(false);
                  setKasInitialFilterTab('all');
                  scrollPageToTop();
                }}
                isPengurus={rbac.isPengurus}
                activeEmergencyCount={activeEmergencyCount}
              />

              <OnboardingTutorial
                isOpen={tutorialOpen}
                onClose={() => setTutorialOpen(false)}
                onNavigate={(tab) => {
                  setActiveTab(tab);
                  setOpenPaymentModalOnKas(false);
                  setKasInitialFilterTab('all');
                  scrollPageToTop();
                }}
                isPengurus={rbac.isPengurus}
              />

              <ProfileSettingsModal
                isOpen={settingsOpen}
                onClose={() => setSettingsOpen(false)}
                profile={profile}
                userEmail={currentUser.email || ''}
                rbac={rbac}
                darkMode={darkMode}
                onToggleDarkMode={() => setDarkMode((d) => !d)}
                elderlyMode={elderlyMode}
                onToggleElderlyMode={() => void handleToggleElderlyMode()}
                rtSettings={rtSettings}
                financialAccounts={financialAccounts}
                activities={activities}
                categories={categories}
                transactions={mergedTransactions}
                bannerSlides={bannerSlides}
                registryCount={registryEntries.length}
                onOpenResidentRegistry={() => setRegistryOpen(true)}
                onSaveProfile={handleSaveProfile}
                onSaveRtSettings={handleSaveRtSettings}
                onAddFinancialAccount={handleAddFinancialAccount}
                onDeleteFinancialAccount={handleDeleteFinancialAccount}
                onAddActivity={handleAddActivity}
                onDeleteActivity={handleDeleteActivity}
                onSaveCategories={handleSaveCategories}
                onResetDefaultCategories={handleResetDefaultCategories}
                onAddBannerSlide={handleAddBannerSlide}
                onUpdateBannerSlide={handleUpdateBannerSlide}
                onMoveBannerSlide={handleMoveBannerSlide}
                onDeleteBannerSlide={handleDeleteBannerSlide}
                onLogout={handleLogout}
                sheetInfo={sheetInfo}
                categoriesCount={categories.length}
                isSyncing={isSyncing}
                isConnectingSheet={isConnectingSheet}
                onSyncNow={() => void refreshSpreadsheetData(undefined, false)}
                onSyncSchemaAndCategories={handleSyncSchemaAndCategories}
                onCreateSpreadsheet={
                  rbac.isFullAdmin && sheetInfo?.mode !== 'webapp'
                    ? handleCreateSpreadsheet
                    : undefined
                }
                onConnectSpreadsheetById={
                  rbac.isFullAdmin && sheetInfo?.mode !== 'webapp'
                    ? handleConnectSpreadsheetById
                    : undefined
                }
                onDisconnectGoogle={handleGoogleDisconnect}
              />

              {rbac.canManageResidents && (
                <ResidentRegistryModal
                  isOpen={registryOpen}
                  onClose={() => setRegistryOpen(false)}
                  canManageRbac={rbac.isFullAdmin}
                  currentUserUid={currentUser.uid}
                  sheetInfo={sheetInfo}
                  activities={activities}
                  registryEntries={registryEntries}
                  existingResidents={residents}
                  onAddEntry={handleAddRegistryEntry}
                  onBulkImport={handleBulkImportRegistry}
                  onSyncExistingResidents={handleSyncExistingResidentsToRegistry}
                  onUpdateEntryDetails={handleUpdateRegistryDetails}
                  onUpdateRbac={handleUpdateRegistryRbac}
                  onSetVerificationStatus={handleSetRegistryVerification}
                  onResetClaim={handleResetRegistryClaim}
                  onDeleteEntry={handleDeleteRegistryEntry}
                />
              )}
            </div>
          );
        })()
      )}
    </>
  );
}
