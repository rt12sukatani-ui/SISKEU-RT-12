import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Ban,
  Banknote,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Eye,
  HandCoins,
  Image as ImageIcon,
  Landmark,
  Link2,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  Trash2,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { compressProofImage } from '../lib/crypto';
import type {
  ActivityRecord,
  CoordinatorAccountId,
  FamilyStatus,
  FinancialAccountId,
  FinancialAccountRecord,
  KasTransaction,
  PaymentMethod,
  ResidentPublic,
  ResidentRegistryEntry,
  RtSettings,
  TransactionCategory,
  TransactionCategoryRecord,
  TransactionStatus,
  TransactionType,
  TransferAccountId,
} from '../types';
import {
  addMonthsToYearMonth,
  buildCategoryGroupsFromRecords,
  calculatePeriodDuesTarget,
  calculateResidentLedger,
  computeAccountRunningMethodBalances,
  computeFinancialAccountSummaries,
  FAMILY_STATUS_LABELS,
  formatMonthLabel,
  formatNominalInput,
  formatRupiah,
  formatTimestamp,
  getAccountMethodBalanceBreakdown,
  getCategoryDescription,
  getCategoryLabel,
  getCurrentYearMonth,
  getDefaultCategoryForAccount,
  getNextActionableDuesMonth,
  getOpeningBalanceRecordId,
  getPaymentMethodLabel,
  getRequiredTariff,
  getResidentEffectiveTariffForMonth,
  getResidentFamilyStatusForMonth,
  getResidentMonthDuesSummary,
  getResidentPaidMonthsCoverage,
  getSingleTransferDetails,
  getTransactionDisplayTitle,
  getTransactionMethodDisplayLabel,
  getTransactionPaymentChannel,
  getTransactionPaymentMethodLabel,
  getTransferAccountMeta,
  getTransferLegSpecs,
  isCoordinatorAccountId,
  isInternalTransferCategory,
  isResidentDuesCategory,
  isTransactionCancelledOrRejected,
  combineIndonesianDateTimeToIso,
  formatDateDdMmmYy,
  formatTime24h,
  isTransactionForResident,
  isTransactionOwnedByUser,
  isTransactionResubmitted,
  normalizeTransferAccount,
  parseIndonesianDateInput,
  parseNominalInput,
  parseTime24hInput,
  previewPaymentPeriodCoverage,
  TRANSACTION_CATEGORY_GROUPS,
  validateSourceAccountBalance,
  validateTransferDestinationBalance,
  type ParsedCalendarDate,
  type ParsedTime24h,
} from '../utils/format';
import {
  getCoordinatorActivityMeta,
  isDuesExemptCoordinator,
  isNonParticipantStatus,
  isTransactionScopedToCoordinator,
} from '../utils/rbac';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { CancelButton } from './CancelButton';
import { DownwardSelect, type SelectOptionGroup } from './DownwardSelect';
import { IndonesianDateTimePicker } from './IndonesianDateTimePicker';

interface CashflowAndDuesViewProps {
  profile: ResidentPublic;
  residents: ResidentPublic[];
  registryEntries?: ResidentRegistryEntry[];
  categories?: TransactionCategoryRecord[];
  financialAccounts?: FinancialAccountRecord[];
  activities?: ActivityRecord[];
  isPengurus: boolean;
  isFullAdmin?: boolean;
  isBendahara?: boolean;
  canManageKas: boolean;
  canManageKasIncomeAndVerify?: boolean;
  canEditOpeningBalance?: boolean;
  canSetCustomTransactionDateTime?: boolean;
  assignedCoordinatorAccount?: CoordinatorAccountId | null;
  isOnline: boolean;
  rtSettings: RtSettings;
  transactions: KasTransaction[];
  openPaymentModalInitially?: boolean;
  initialFilterTab?: 'all' | 'income' | 'pending' | 'kurang_bayar' | 'mine' | 'expense';
  focusTransactionsKey?: number;
  onCloseInitialPaymentModal?: () => void;
  onSubmitDues: (data: {
    category: TransactionCategory;
    title: string;
    amount: number;
    billingMonth: string;
    paymentMethod: PaymentMethod;
    proofImageData: string;
    notes: string;
  }) => Promise<void>;
  onSubmitDuesBatch?: (
    items: Array<{
      category: TransactionCategory;
      title: string;
      amount: number;
      billingMonth: string;
      paymentMethod: PaymentMethod;
      proofImageData: string;
      notes: string;
    }>
  ) => Promise<void>;
  onAdminCreateTransaction: (data: {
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
  }) => Promise<void>;
  onAdminCreateTransactionBatch?: (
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
  ) => Promise<void>;
  onUpdateAdminSplitGroup?: (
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
  ) => Promise<void>;
  onAdminTransferAccounts: (data: {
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
  }) => Promise<void>;
  onAdminTransferAccountsBatch?: (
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
  ) => Promise<void>;
  onAdminSetOpeningBalance: (data: {
    accountId: TransferAccountId;
    amount: number;
    tunaiAmount?: number;
    transferAmount?: number;
    paymentMethod?: 'tunai' | 'transfer';
    notes: string;
    transactionDateIso?: string;
  }) => Promise<void>;
  onAdminVerifyTransaction: (
    tx: KasTransaction,
    decision: 'approved' | 'rejected',
    rejectionReason?: string
  ) => Promise<void>;
  onUpdateTransaction?: (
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
  ) => Promise<void>;
  onCancelTransaction?: (
    tx: KasTransaction,
    cancelReason?: string,
    pairedTransferTxId?: string
  ) => Promise<void>;
  onResubmitTransaction?: (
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
  ) => Promise<void>;
  onDeleteTransaction?: (
    tx: KasTransaction,
    pairedTransferTxId?: string
  ) => Promise<void>;
  onDeleteTransactionsBulk?: (txs: KasTransaction[]) => Promise<void>;
}

export const CashflowAndDuesView: React.FC<CashflowAndDuesViewProps> = ({
  profile,
  residents,
  registryEntries = [],
  categories = [],
  financialAccounts = [],
  activities = [],
  isPengurus,
  isFullAdmin = false,
  isBendahara = false,
  canManageKas,
  canManageKasIncomeAndVerify,
  canEditOpeningBalance = false,
  canSetCustomTransactionDateTime = false,
  assignedCoordinatorAccount = null,
  isOnline,
  rtSettings,
  transactions,
  openPaymentModalInitially = false,
  initialFilterTab = 'all',
  focusTransactionsKey = 0,
  onCloseInitialPaymentModal,
  onSubmitDues,
  onSubmitDuesBatch,
  onAdminCreateTransaction,
  onAdminCreateTransactionBatch,
  onUpdateAdminSplitGroup,
  onAdminTransferAccounts,
  onAdminTransferAccountsBatch,
  onAdminSetOpeningBalance,
  onAdminVerifyTransaction,
  onUpdateTransaction,
  onCancelTransaction,
  onResubmitTransaction,
  onDeleteTransaction,
  onDeleteTransactionsBulk,
}) => {
  const canRecordIncomeOrVerify = canManageKas && (canManageKasIncomeAndVerify ?? true);
  const isExpenseTransferOnlyKas = canManageKas && !canRecordIncomeOrVerify;
  const isDuesExemptSelf =
    Boolean(assignedCoordinatorAccount) || isDuesExemptCoordinator(profile);
  const currentMonth = getCurrentYearMonth();
  const myDuesSummary = getResidentMonthDuesSummary(profile, transactions, currentMonth);
  const myPaidCoverage = getResidentPaidMonthsCoverage(profile, transactions, currentMonth);
  const myFamilyStatus = myDuesSummary.familyStatus;
  const myRequiredTariff = myDuesSummary.tariff;

  // Gabungkan database warga (registryEntries) & akun warga terdaftar (residents)
  const residentDatabaseList = React.useMemo(() => {
    const byKey = new Map<string, ResidentPublic>();
    const seenResidentUids = new Set<string>();
    const residentsByRegistryId = new Map<string, ResidentPublic>();
    const residentsByNameBlock = new Map<string, ResidentPublic>();

    for (const r of residents) {
      if (r.registryId) residentsByRegistryId.set(r.registryId, r);
      const nameKey = `${(r.displayName || '').trim().toLowerCase()}|${(r.houseBlock || '').trim().toLowerCase()}`;
      if (nameKey !== '|') residentsByNameBlock.set(nameKey, r);
    }

    for (const entry of registryEntries) {
      if (entry.verificationStatus === 'rejected') continue;
      const nameKey = `${(entry.fullName || '').trim().toLowerCase()}|${(entry.houseBlock || '').trim().toLowerCase()}`;
      const linkedResident =
        (entry.claimedUid ? residents.find((r) => r.uid === entry.claimedUid) : undefined) ||
        residentsByRegistryId.get(entry.registryId) ||
        residentsByNameBlock.get(nameKey);

      const effectiveUid = linkedResident?.uid || entry.claimedUid || entry.registryId;
      if (linkedResident) seenResidentUids.add(linkedResident.uid);

      byKey.set(effectiveUid, {
        uid: effectiveUid,
        registryId: entry.registryId,
        displayName: linkedResident?.displayName || entry.fullName,
        houseBlock: linkedResident?.houseBlock || entry.houseBlock,
        residentStatus: linkedResident?.residentStatus || entry.residentStatus,
        familyStatus: linkedResident?.familyStatus || entry.familyStatus || 'umum',
        familyStatusLog: linkedResident?.familyStatusLog,
        ...(entry.customTariff || linkedResident?.customTariff
          ? { customTariff: entry.customTariff ?? linkedResident?.customTariff }
          : {}),
        lastPaidMonth: linkedResident?.lastPaidMonth,
        verificationStatus: entry.verificationStatus,
        elderlyMode: linkedResident?.elderlyMode || false,
        communityId: entry.communityId || 'warga_rt',
        accountRole: linkedResident?.accountRole || entry.role,
        pengurusPosition: linkedResident?.pengurusPosition || entry.pengurusPosition,
      });
    }

    for (const r of residents) {
      if (seenResidentUids.has(r.uid) || byKey.has(r.uid)) continue;
      byKey.set(r.uid, r);
    }

    return Array.from(byKey.values()).sort((a, b) => {
      const blockCmp = (a.houseBlock || '').localeCompare(b.houseBlock || '', 'id', { numeric: true });
      if (blockCmp !== 0) return blockCmp;
      return (a.displayName || '').localeCompare(b.displayName || '', 'id');
    });
  }, [registryEntries, residents]);

  const residentMap = React.useMemo(() => {
    const map = new Map<string, ResidentPublic>();
    for (const r of residentDatabaseList) {
      map.set(r.uid, r);
      if (r.registryId) map.set(r.registryId, r);
    }
    for (const r of residents) {
      map.set(r.uid, r);
      if (r.registryId) map.set(r.registryId, r);
    }
    return map;
  }, [residentDatabaseList, residents]);

  const duesParticipantResidentList = React.useMemo(
    () => residentDatabaseList.filter((r) => !isDuesExemptCoordinator(r)),
    [residentDatabaseList]
  );

  const nonParticipantResidentList = React.useMemo(
    () =>
      residentDatabaseList.filter(
        (r) =>
          isNonParticipantStatus(r.residentStatus) &&
          r.accountRole !== 'koordinator' &&
          !String(r.pengurusPosition || '').startsWith('koord_') &&
          !duesParticipantResidentList.some((active) => active.uid === r.uid)
      ),
    [duesParticipantResidentList, residentDatabaseList]
  );

  const allAdminResidentList = React.useMemo(
    () => [...duesParticipantResidentList, ...nonParticipantResidentList],
    [duesParticipantResidentList, nonParticipantResidentList]
  );

  const defaultStartMonth = getNextActionableDuesMonth(
    profile,
    transactions,
    currentMonth
  );

  const resolvedInitialTab =
    (!isPengurus &&
      (initialFilterTab === 'mine' || initialFilterTab === 'income' || initialFilterTab === 'expense')) ||
    (isDuesExemptSelf && initialFilterTab === 'mine')
      ? 'all'
      : initialFilterTab;
  const [filterTab, setFilterTab] = useState<
    'all' | 'income' | 'pending' | 'kurang_bayar' | 'mine' | 'expense'
  >(resolvedInitialTab);
  const [filterAccount, setFilterAccount] = useState<'all' | TransferAccountId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedBank, setCopiedBank] = useState(false);
  const [clickedAction, setClickedAction] = useState<'bayar' | 'catat' | 'copy' | 'kirim' | 'camera' | 'gallery' | 'simpan' | null>(null);
  const [highlightTxList, setHighlightTxList] = useState(false);
  const clickTimerRef = useRef<number | null>(null);
  const txHighlightTimerRef = useRef<number | null>(null);
  const transactionsSectionRef = useRef<HTMLDivElement | null>(null);
  const transactionListSectionRef = useRef<HTMLElement | null>(null);
  const adminFormScrollRef = useRef<HTMLDivElement | null>(null);
  const adminSubmitLockRef = useRef(false);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
      if (txHighlightTimerRef.current) window.clearTimeout(txHighlightTimerRef.current);
    };
  }, []);

  const focusTransactionsList = () => {
    setHighlightTxList(true);
    if (txHighlightTimerRef.current) window.clearTimeout(txHighlightTimerRef.current);
    txHighlightTimerRef.current = window.setTimeout(() => {
      setHighlightTxList(false);
    }, 1500);
    window.requestAnimationFrame(() => {
      transactionsSectionRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
      transactionListSectionRef.current?.focus({ preventScroll: true });
    });
  };

  const handleSelectAccountCard = (accountId: TransferAccountId) => {
    setFilterAccount(accountId);
    focusTransactionsList();
  };

  const triggerActionClick = (key: 'bayar' | 'catat' | 'copy' | 'kirim' | 'camera' | 'gallery' | 'simpan', callback: () => void) => {
    setClickedAction(key);
    if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    clickTimerRef.current = window.setTimeout(() => {
      setClickedAction(null);
    }, 450);
    callback();
  };

  useEffect(() => {
    const nextTab =
      (!isPengurus &&
        (initialFilterTab === 'mine' || initialFilterTab === 'income' || initialFilterTab === 'expense')) ||
      (isDuesExemptSelf && initialFilterTab === 'mine')
        ? 'all'
        : initialFilterTab;
    setFilterTab(nextTab);
  }, [initialFilterTab, isPengurus, isDuesExemptSelf, focusTransactionsKey]);

  useEffect(() => {
    if (focusTransactionsKey > 0 && !openPaymentModalInitially) {
      const timer = window.setTimeout(() => {
        transactionsSectionRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [focusTransactionsKey, openPaymentModalInitially]);

  const [showDuesForm, setShowDuesForm] = useState(
    openPaymentModalInitially && !isDuesExemptSelf
  );
  const [showAdminEntryForm, setShowAdminEntryForm] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Resident dues submission form state (unified 1..N categories)
  interface SplitDuesItem {
    id: string;
    existingTxId?: string;
    category: TransactionCategory;
    billingMonth: string;
    periodMonths: number;
    amount: string;
    notes: string;
  }
  interface SplitDuesDraft {
    paymentMethod: PaymentMethod;
    proofImageData: string;
    items: SplitDuesItem[];
  }

  const splitItemCounterRef = useRef(1);
  const nextSplitItemId = () => {
    splitItemCounterRef.current += 1;
    return `split_cat_${splitItemCounterRef.current}`;
  };

  const createSplitDuesItem = (
    category: TransactionCategory,
    startMonth: string,
    nominalAmount?: number
  ): SplitDuesItem => {
    const isIuran = isResidentDuesCategory(category);
    const resolvedAmount =
      typeof nominalAmount === 'number'
        ? formatNominalInput(nominalAmount)
        : isIuran
        ? formatNominalInput(calculatePeriodDuesTarget(profile, transactions, startMonth, 1).totalAmount)
        : '';
    return {
      id: nextSplitItemId(),
      category,
      billingMonth: startMonth,
      periodMonths: 1,
      amount: resolvedAmount,
      notes: '',
    };
  };

  const createSplitDuesDraft = (startMonth: string, nominalAmount?: number): SplitDuesDraft => ({
    paymentMethod: 'transfer',
    proofImageData: '',
    items: [createSplitDuesItem('iuran_rt', startMonth, nominalAmount)],
  });

  const [splitDuesDraft, setSplitDuesDraft] = useState<SplitDuesDraft>(() =>
    createSplitDuesDraft(defaultStartMonth)
  );

  const resetAllDuesDrafts = (startMonth: string, nominalAmount?: number) => {
    setSplitDuesDraft(createSplitDuesDraft(startMonth, nominalAmount));
  };

  const adminIncomeCategoryGroups = React.useMemo(
    () => buildCategoryGroupsFromRecords(categories, 'income'),
    [categories]
  );

  const adminExpenseCategoryGroups = React.useMemo(
    () => buildCategoryGroupsFromRecords(categories, 'expense'),
    [categories]
  );

  const isCoordinatorExpenseRestricted =
    isExpenseTransferOnlyKas || Boolean(assignedCoordinatorAccount);

  const effectiveAdminExpenseCategoryGroups = React.useMemo(() => {
    if (!isCoordinatorExpenseRestricted) return adminExpenseCategoryGroups;
    const kegiatanGroups = adminExpenseCategoryGroups
      .map((group) => {
        const isKegiatanGroup = group.groupLabel.trim().toUpperCase().includes('KEGIATAN');
        const items = isKegiatanGroup
          ? group.items
          : group.items.filter((item) => String(item.id).startsWith('kegiatan_'));
        return {
          ...group,
          items,
        };
      })
      .filter((group) => group.items.length > 0);
    if (kegiatanGroups.length > 0) return kegiatanGroups;
    return TRANSACTION_CATEGORY_GROUPS.expense.filter((g) =>
      g.groupLabel.trim().toUpperCase().includes('KEGIATAN')
    );
  }, [adminExpenseCategoryGroups, isCoordinatorExpenseRestricted]);

  const residentPaymentCategoryGroups = React.useMemo(
    () =>
      buildCategoryGroupsFromRecords(categories, 'income', { residentOnly: true }).map(
        (group) => ({
          label: group.groupLabel,
          options: group.items.map((item) => ({
            value: item.id,
            label: item.label,
            description: item.description,
          })),
        })
      ),
    [categories]
  );

  const handleAddSplitCategory = () => {
    setFormError(null);
    const allOptions = residentPaymentCategoryGroups.flatMap((g) => g.options);
    const usedIds = new Set(splitDuesDraft.items.map((it) => it.category));
    const nextOption =
      allOptions.find((opt) => !usedIds.has(opt.value as TransactionCategory)) ||
      allOptions.find((opt) => opt.value === 'pendapatan_lainnya') ||
      allOptions[0];
    const nextCategory = (nextOption?.value as TransactionCategory) || 'pendapatan_lainnya';
    setSplitDuesDraft((prev) => ({
      ...prev,
      items: [...prev.items, createSplitDuesItem(nextCategory, defaultStartMonth)],
    }));
  };

  const handleUpdateSplitItem = (itemId: string, patch: Partial<SplitDuesItem>) => {
    setSplitDuesDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    }));
  };

  const handleRemoveSplitItem = (itemId: string) => {
    setSplitDuesDraft((prev) => {
      if (prev.items.length <= 1) return prev;
      return {
        ...prev,
        items: prev.items.filter((item) => item.id !== itemId),
      };
    });
  };

  const splitGrandTotal = splitDuesDraft.items.reduce(
    (sum, item) => sum + parseNominalInput(item.amount),
    0
  );
  const splitHasIuranRt = splitDuesDraft.items.some((item) =>
    isResidentDuesCategory(item.category)
  );

  useEffect(() => {
    if (openPaymentModalInitially && !isDuesExemptSelf) {
      const nextStart = getNextActionableDuesMonth(profile, transactions, currentMonth);
      const nextTarget = calculatePeriodDuesTarget(profile, transactions, nextStart, 1);
      resetAllDuesDrafts(nextStart, nextTarget.totalAmount);
      setShowDuesForm(true);
    }
  }, [openPaymentModalInitially, isDuesExemptSelf, currentMonth, profile, transactions]);

  useEffect(() => {
    if (!showDuesForm) {
      const nextTarget = calculatePeriodDuesTarget(profile, transactions, defaultStartMonth, 1);
      resetAllDuesDrafts(defaultStartMonth, nextTarget.totalAmount);
    }
  }, [defaultStartMonth, profile, transactions, showDuesForm]);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Admin verification rejection modal & loading state
  const [rejectingTx, setRejectingTx] = useState<KasTransaction | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [verifyingTxId, setVerifyingTxId] = useState<string | null>(null);

  const handleVerifyTransaction = async (
    tx: KasTransaction,
    decision: 'approved' | 'rejected',
    rejectionReason?: string
  ) => {
    if (verifyingTxId) return;
    setVerifyingTxId(tx.id);
    try {
      await onAdminVerifyTransaction(tx, decision, rejectionReason);
    } catch {
      // Error feedback is already surfaced by the parent handler toast
    } finally {
      setVerifyingTxId((current) => (current === tx.id ? null : current));
    }
  };

  // Admin cashflow entry form (income / expense / transfer)
  const [adminType, setAdminType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [adminCategory, setAdminCategory] = useState<TransactionCategory>(
    isCoordinatorExpenseRestricted ? 'kegiatan_biaya_pelaksanaan' : 'biaya_operasional'
  );
  const [adminResidentUid, setAdminResidentUid] = useState('');
  const [includeNonParticipantResidents, setIncludeNonParticipantResidents] = useState(false);
  const [adminTitle, setAdminTitle] = useState('');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(false);
  const [adminAmount, setAdminAmount] = useState('');
  const [adminMonth, setAdminMonth] = useState(getCurrentYearMonth());
  const [adminMethod, setAdminMethod] = useState<PaymentMethod>('tunai');
  const [adminNotes, setAdminNotes] = useState('');
  const [adminProofImageData, setAdminProofImageData] = useState('');
  const [categoryManuallyEdited, setCategoryManuallyEdited] = useState(false);
  const [accountManuallyEdited, setAccountManuallyEdited] = useState(false);

  // Custom Transaction Date & Time (khusus Admin & Bendahara)
  const [adminTxDateText, setAdminTxDateText] = useState(() => formatDateDdMmmYy(new Date()));
  const [adminTxTimeText, setAdminTxTimeText] = useState(() => formatTime24h(new Date()));
  const [adminTxDateTimeCustom, setAdminTxDateTimeCustom] = useState(false);

  // Edit/resubmit context when Catat Transaksi modal is opened from an existing transaction
  const [adminEditContext, setAdminEditContext] = useState<{
    mode: 'edit' | 'resubmit';
    primaryTx: KasTransaction;
    splitGroupTxs?: KasTransaction[];
  } | null>(null);

  const [transferSourceTxIds, setTransferSourceTxIds] = useState<string[]>([]);
  const [openedFromTransferShortcut, setOpenedFromTransferShortcut] = useState(false);
  const [showTransferLinker, setShowTransferLinker] = useState(false);
  const [transferLinkerSearch, setTransferLinkerSearch] = useState('');

  const closeAdminEntryModal = () => {
    setShowAdminEntryForm(false);
    setAdminEditContext(null);
    setTransferSourceTxIds([]);
    setOpenedFromTransferShortcut(false);
    setShowTransferLinker(false);
    setTransferLinkerSearch('');
    setIncludeNonParticipantResidents(false);
  };

  const resetAdminTxDateTimeToNow = () => {
    const baseDate =
      (adminEditContext?.mode === 'edit'
        ? resolveTransactionDate(adminEditContext.primaryTx.createdAt)
        : null) ?? new Date();
    setAdminTxDateText(formatDateDdMmmYy(baseDate));
    setAdminTxTimeText(formatTime24h(baseDate));
    setAdminTxDateTimeCustom(false);
  };

  const resolveAdminTransactionDateIso = (): { iso?: string; error?: string } => {
    if (!canSetCustomTransactionDateTime || !adminTxDateTimeCustom) {
      return { iso: undefined };
    }
    const parsedDate = parseIndonesianDateInput(adminTxDateText);
    if (!parsedDate) {
      return {
        error:
          'Tanggal transaksi tidak valid. Gunakan format ddmmmyy atau 6 angka ddmmyy (contoh: 151262 untuk 15 Desember 1962).',
      };
    }
    const parsedTime = parseTime24hInput(adminTxTimeText);
    if (!parsedTime) {
      return {
        error:
          'Jam transaksi tidak valid. Gunakan format 24 jam HH:mm atau 4 angka HHmm (contoh: 2130 untuk jam 21:30).',
      };
    }
    return { iso: combineIndonesianDateTimeToIso(parsedDate, parsedTime) };
  };

  const createAdminSplitItem = (
    category: TransactionCategory,
    startMonth: string,
    resident: ResidentPublic | null
  ): SplitDuesItem => {
    const isIuran = isResidentDuesCategory(category);
    const resolvedAmount =
      isIuran && resident
        ? formatNominalInput(calculatePeriodDuesTarget(resident, transactions, startMonth, 1).totalAmount)
        : '';
    return {
      id: nextSplitItemId(),
      category,
      billingMonth: startMonth,
      periodMonths: 1,
      amount: resolvedAmount,
      notes: '',
    };
  };

  const [adminSplitDraft, setAdminSplitDraft] = useState<{
    proofImageData: string;
    items: SplitDuesItem[];
  }>(() => ({
    proofImageData: '',
    items: [createAdminSplitItem('iuran_rt', getCurrentYearMonth(), null)],
  }));

  const adminIncomeSelectGroups = React.useMemo(
    () =>
      adminIncomeCategoryGroups.map((group) => ({
        label: group.groupLabel,
        options: group.items.map((item) => ({
          value: item.id,
          label: item.label,
          description: item.description,
        })),
      })),
    [adminIncomeCategoryGroups]
  );

  const resetAdminSplitDraft = (
    resident: ResidentPublic | null = null,
    startMonth: string = getCurrentYearMonth(),
    initialCategory: TransactionCategory = 'iuran_rt'
  ) => {
    setAdminSplitDraft({
      proofImageData: '',
      items: [createAdminSplitItem(initialCategory, startMonth, resident)],
    });
  };

  const adminSplitGrandTotal = adminSplitDraft.items.reduce(
    (sum, item) => sum + parseNominalInput(item.amount),
    0
  );
  const adminIncomeHasIuranRt = adminSplitDraft.items.some((item) =>
    isResidentDuesCategory(item.category)
  );

  useEffect(() => {
    if (isCoordinatorExpenseRestricted && adminType === 'expense') {
      const isValidCoordinatorExpenseCat = effectiveAdminExpenseCategoryGroups.some((g) =>
        g.items.some((item) => item.id === adminCategory)
      );
      if (!isValidCoordinatorExpenseCat) {
        const fallbackCat =
          effectiveAdminExpenseCategoryGroups[0]?.items[0]?.id || 'kegiatan_biaya_pelaksanaan';
        setAdminCategory(fallbackCat);
      }
    }
  }, [isCoordinatorExpenseRestricted, adminType, adminCategory, effectiveAdminExpenseCategoryGroups]);

  const isScopedCoordinator = Boolean(assignedCoordinatorAccount && !canRecordIncomeOrVerify);

  const accountSummaries = computeFinancialAccountSummaries(
    transactions,
    financialAccounts,
    activities
  );
  type TransferEndpointId = 'keu_rt_bank' | 'keu_rt_tunai' | TransferAccountId;
  const parseTransferEndpoint = (
    endpoint: TransferEndpointId
  ): { accountId: TransferAccountId; fixedChannel: 'tunai' | 'transfer' | null } => {
    if (endpoint === 'keu_rt_bank') {
      return { accountId: 'keu_rt', fixedChannel: 'transfer' };
    }
    if (endpoint === 'keu_rt_tunai') {
      return { accountId: 'keu_rt', fixedChannel: 'tunai' };
    }
    return { accountId: endpoint, fixedChannel: null };
  };

  const keuRtBreakdown = getAccountMethodBalanceBreakdown(transactions, 'keu_rt', {
    accountsOverride: financialAccounts,
    activitiesOverride: activities,
  });

  const allTransferAccountIds: TransferAccountId[] = [
    ...accountSummaries.accounts.map((a) => a.meta.id),
    ...accountSummaries.coordinatorAccounts.map((c) => c.meta.id),
  ];

  // For managers (non-scoped-coordinator), Keu. RT is split into Keu. RT · Bank and Keu. RT · Tunai
  const allTransferEndpointIds: TransferEndpointId[] = [
    ...(accountSummaries.byId['keu_rt'] ? (['keu_rt_bank', 'keu_rt_tunai'] as TransferEndpointId[]) : []),
    ...accountSummaries.accounts.filter((a) => a.meta.id !== 'keu_rt').map((a) => a.meta.id),
    ...accountSummaries.coordinatorAccounts.map((c) => c.meta.id),
  ];

  // Account transfer (Pindah Buku) source & target
  // Koordinator: strictly 1-way from their own account -> Keu. RT
  const [transferFrom, setTransferFrom] = useState<TransferEndpointId>(
    isScopedCoordinator && assignedCoordinatorAccount ? assignedCoordinatorAccount : 'keu_rt_bank'
  );
  const [transferTo, setTransferTo] = useState<TransferEndpointId>(
    isScopedCoordinator && assignedCoordinatorAccount ? 'keu_rt' : 'keu_rt_tunai'
  );
  const [transferPaymentMethod, setTransferPaymentMethod] = useState<'transfer' | 'tunai'>('tunai');
  const [expenseSourceAccount, setExpenseSourceAccount] = useState<TransferAccountId>(
    isScopedCoordinator && assignedCoordinatorAccount ? assignedCoordinatorAccount : 'keu_rt'
  );
  const [expensePaymentMethod, setExpensePaymentMethod] = useState<'transfer' | 'tunai'>('tunai');

  // Opening balance (Saldo Awal) edit modal state
  const [editingOpeningAccount, setEditingOpeningAccount] =
    useState<TransferAccountId | null>(null);
  const [openingAmount, setOpeningAmount] = useState('');
  const [openingTunaiAmount, setOpeningTunaiAmount] = useState('');
  const [openingTransferAmount, setOpeningTransferAmount] = useState('');
  const [openingPaymentMethod, setOpeningPaymentMethod] = useState<'tunai' | 'transfer'>('tunai');
  const [openingNotes, setOpeningNotes] = useState('');
  const [openingDateText, setOpeningDateText] = useState(() => formatDateDdMmmYy(new Date()));
  const [openingTimeText, setOpeningTimeText] = useState(() => formatTime24h(new Date()));
  const [openingDateTimeCustom, setOpeningDateTimeCustom] = useState(false);
  const [openingError, setOpeningError] = useState<string | null>(null);
  const [savingOpening, setSavingOpening] = useState(false);

  // Transaction history edit, resubmit & cancel modal state (aligned with Catat Transaksi)
  const editFormScrollRef = useRef<HTMLDivElement | null>(null);
  const [editingTx, setEditingTx] = useState<KasTransaction | null>(null);
  const [editTxMode, setEditTxMode] = useState<'edit' | 'resubmit'>('edit');
  const [editTxType, setEditTxType] = useState<TransactionType>('income');
  const [editTxCategory, setEditTxCategory] = useState<TransactionCategory>('iuran_rt');
  const [editTxTitle, setEditTxTitle] = useState('');
  const [editTxAmount, setEditTxAmount] = useState('');
  const [editTxBillingMonth, setEditTxBillingMonth] = useState(currentMonth);
  const [editTxPaymentMethod, setEditTxPaymentMethod] = useState<PaymentMethod>('tunai');
  const [editTxResidentUid, setEditTxResidentUid] = useState('');
  const [editExpenseSourceAccount, setEditExpenseSourceAccount] =
    useState<TransferAccountId>('keu_rt');
  const [editExpensePaymentMethod, setEditExpensePaymentMethod] = useState<'transfer' | 'tunai'>(
    'tunai'
  );
  const [editTransferFrom, setEditTransferFrom] = useState<TransferEndpointId>('keu_rt_bank');
  const [editTransferTo, setEditTransferTo] = useState<TransferEndpointId>('keu_rt_tunai');
  const [editTransferPaymentMethod, setEditTransferPaymentMethod] = useState<'transfer' | 'tunai'>(
    'tunai'
  );
  const [editTxDateText, setEditTxDateText] = useState(() => formatDateDdMmmYy(new Date()));
  const [editTxTimeText, setEditTxTimeText] = useState(() => formatTime24h(new Date()));
  const [editTxDateTimeCustom, setEditTxDateTimeCustom] = useState(false);
  const [editTxStatus, setEditTxStatus] = useState<TransactionStatus>('approved');
  const [editTxNotes, setEditTxNotes] = useState('');
  const [editTxProofImageData, setEditTxProofImageData] = useState('');
  const [editTxError, setEditTxError] = useState<string | null>(null);
  const [savingEditTx, setSavingEditTx] = useState(false);

  const [cancellingTx, setCancellingTx] = useState<KasTransaction | null>(null);
  const [cancelTxReason, setCancelTxReason] = useState('');
  const [cancelPairedTransfer, setCancelPairedTransfer] = useState(true);
  const [cancelTxError, setCancelTxError] = useState<string | null>(null);
  const [cancellingTxBusy, setCancellingTxBusy] = useState(false);

  // Temporary development permanent delete modal state
  const [deletingTx, setDeletingTx] = useState<KasTransaction | null>(null);
  const [deletePairedTransfer, setDeletePairedTransfer] = useState(true);
  const [deleteTxError, setDeleteTxError] = useState<string | null>(null);
  const [deletingTxBusy, setDeletingTxBusy] = useState(false);

  // Temporary development bulk permanent delete state
  const [bulkSelectMode, setBulkSelectMode] = useState(false);
  const [selectedBulkDeleteIds, setSelectedBulkDeleteIds] = useState<string[]>([]);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);
  const [bulkDeletingBusy, setBulkDeletingBusy] = useState(false);

  useBodyScrollLock(
    showDuesForm ||
      showAdminEntryForm ||
      Boolean(editingOpeningAccount) ||
      Boolean(editingTx) ||
      Boolean(cancellingTx) ||
      Boolean(deletingTx) ||
      bulkDeleteModalOpen ||
      Boolean(previewImage) ||
      Boolean(rejectingTx)
  );

  const effectiveExpenseSourceAccount: TransferAccountId =
    isScopedCoordinator && assignedCoordinatorAccount
      ? assignedCoordinatorAccount
      : expenseSourceAccount;
  const activeAccountMeta = getTransferAccountMeta(
    adminType === 'expense' ? effectiveExpenseSourceAccount : adminMethod
  );
  const parsedAdminAmount = parseNominalInput(adminAmount);
  const effectiveTransferFromEndpoint: TransferEndpointId =
    isScopedCoordinator && assignedCoordinatorAccount ? assignedCoordinatorAccount : transferFrom;
  const effectiveTransferToEndpoint: TransferEndpointId =
    isScopedCoordinator && assignedCoordinatorAccount ? 'keu_rt' : transferTo;
  const transferFromParsed = parseTransferEndpoint(effectiveTransferFromEndpoint);
  const transferToParsed = parseTransferEndpoint(effectiveTransferToEndpoint);
  const effectiveTransferFromAccount: TransferAccountId = transferFromParsed.accountId;
  const effectiveTransferToAccount: TransferAccountId = transferToParsed.accountId;
  const effectiveTransferFromKind = accountSummaries.allById[effectiveTransferFromAccount]?.meta.kind;
  const effectiveTransferFromChannel: 'tunai' | 'transfer' =
    transferFromParsed.fixedChannel ??
    (effectiveTransferFromKind === 'receivable' || effectiveTransferFromKind === 'liability'
      ? transferToParsed.fixedChannel
      : null) ??
    transferPaymentMethod;
  const effectiveTransferToChannel: 'tunai' | 'transfer' =
    transferToParsed.fixedChannel ?? effectiveTransferFromChannel;
  const isKeuRtInternalChannelTransfer =
    effectiveTransferFromAccount === 'keu_rt' &&
    effectiveTransferToAccount === 'keu_rt' &&
    effectiveTransferFromChannel !== effectiveTransferToChannel;

  const transferPreviewSpecs = getTransferLegSpecs(
    effectiveTransferFromAccount,
    effectiveTransferToAccount,
    parsedAdminAmount,
    {
      fromChannel:
        effectiveTransferFromAccount === 'keu_rt' ? effectiveTransferFromChannel : undefined,
      toChannel: effectiveTransferToAccount === 'keu_rt' ? effectiveTransferToChannel : undefined,
    }
  );

  const adminEditExcludeIds = React.useMemo(
    () =>
      adminEditContext && adminEditContext.mode === 'edit'
        ? adminEditContext.splitGroupTxs && adminEditContext.splitGroupTxs.length > 0
          ? adminEditContext.splitGroupTxs.map((t) => t.id)
          : [adminEditContext.primaryTx.id]
        : undefined,
    [adminEditContext]
  );
  const adminEditBaseTransactions = React.useMemo(
    () =>
      adminEditExcludeIds && adminEditExcludeIds.length > 0
        ? transactions.filter((t) => !adminEditExcludeIds.includes(t.id))
        : transactions,
    [adminEditExcludeIds, transactions]
  );

  const adminFormAccountSummaries = React.useMemo(
    () =>
      adminEditExcludeIds && adminEditExcludeIds.length > 0
        ? computeFinancialAccountSummaries(
            adminEditBaseTransactions,
            financialAccounts,
            activities
          )
        : accountSummaries,
    [accountSummaries, activities, adminEditBaseTransactions, adminEditExcludeIds, financialAccounts]
  );

  const adminFormKeuRtBreakdown = React.useMemo(
    () =>
      adminEditExcludeIds && adminEditExcludeIds.length > 0
        ? getAccountMethodBalanceBreakdown(transactions, 'keu_rt', {
            excludeTxIds: adminEditExcludeIds,
            accountsOverride: financialAccounts,
            activitiesOverride: activities,
          })
        : keuRtBreakdown,
    [activities, adminEditExcludeIds, financialAccounts, keuRtBreakdown, transactions]
  );

  const expenseSourceBreakdown = getAccountMethodBalanceBreakdown(
    transactions,
    effectiveExpenseSourceAccount,
    {
      excludeTxIds: adminEditExcludeIds,
      accountsOverride: financialAccounts,
      activitiesOverride: activities,
    }
  );
  const expenseBalanceCheck = validateSourceAccountBalance({
    transactions,
    sourceAccountId: effectiveExpenseSourceAccount,
    channel: expensePaymentMethod,
    amount: parsedAdminAmount,
    excludeTxIds: adminEditExcludeIds,
    accountsOverride: financialAccounts,
    activitiesOverride: activities,
  });

  const transferSourceBreakdown = getAccountMethodBalanceBreakdown(
    transactions,
    effectiveTransferFromAccount,
    {
      excludeTxIds: adminEditExcludeIds,
      accountsOverride: financialAccounts,
      activitiesOverride: activities,
    }
  );
  const transferDestBreakdown = getAccountMethodBalanceBreakdown(
    transactions,
    effectiveTransferToAccount,
    {
      excludeTxIds: adminEditExcludeIds,
      accountsOverride: financialAccounts,
      activitiesOverride: activities,
    }
  );
  const formatEndpointDropdownLabel = (
    endpoint: TransferEndpointId,
    summaries: typeof accountSummaries,
    keuRtSplit: typeof keuRtBreakdown
  ): string => {
    if (endpoint === 'keu_rt_bank') {
      return `Keu. RT · Bank (${formatRupiah(keuRtSplit.transferBalance)})`;
    }
    if (endpoint === 'keu_rt_tunai') {
      return `Keu. RT · Tunai (${formatRupiah(keuRtSplit.tunaiBalance)})`;
    }
    const summary = summaries.allById[endpoint];
    if (!summary) return getPaymentMethodLabel(endpoint);
    if (summary.meta.kind === 'liability' || summary.meta.kind === 'receivable') {
      return `${summary.meta.label} (${summary.meta.balanceLabel}: ${formatRupiah(
        summary.balance
      )})`;
    }
    return `${summary.meta.label} (${formatRupiah(summary.balance)})`;
  };

  const buildExpenseSourceGroups = (
    summaries: typeof accountSummaries,
    currentSource?: TransferAccountId
  ): SelectOptionGroup[] => {
    const coreOptions = summaries.accounts
      .filter((acc) => acc.meta.kind !== 'receivable' || acc.meta.id === currentSource)
      .map((acc) => ({
        value: acc.meta.id,
        label:
          acc.meta.kind === 'liability' || acc.meta.kind === 'receivable'
            ? `${acc.meta.label} (${acc.meta.balanceLabel}: ${formatRupiah(acc.balance)})`
            : `${acc.meta.label} (${formatRupiah(acc.balance)})`,
      }));
    const coordOptions = summaries.coordinatorAccounts.map((coord) => ({
      value: coord.meta.id,
      label: `${coord.meta.label} (${formatRupiah(coord.balance)})`,
    }));
    const includedValues = new Set([
      ...coreOptions.map((o) => o.value),
      ...coordOptions.map((o) => o.value),
    ]);
    const extraFallback =
      currentSource && !includedValues.has(currentSource)
        ? [
            {
              value: currentSource,
              label: `${getPaymentMethodLabel(currentSource)} (${formatRupiah(
                summaries.allById[currentSource]?.balance || 0
              )})`,
            },
          ]
        : [];
    return [
      {
        label: 'AKUN KEUANGAN RT',
        options: [...extraFallback, ...coreOptions],
      },
      ...(coordOptions.length > 0
        ? [
            {
              label: 'AKUN KEGIATAN',
              options: coordOptions,
            },
          ]
        : []),
    ];
  };

  const buildTransferFromGroups = (
    summaries: typeof accountSummaries,
    keuRtSplit: typeof keuRtBreakdown,
    currentFromEndpoint?: TransferEndpointId
  ): SelectOptionGroup[] => {
    const keuRtOptions = summaries.byId['keu_rt']
      ? [
          {
            value: 'keu_rt_bank',
            label: formatEndpointDropdownLabel('keu_rt_bank', summaries, keuRtSplit),
          },
          {
            value: 'keu_rt_tunai',
            label: formatEndpointDropdownLabel('keu_rt_tunai', summaries, keuRtSplit),
          },
        ]
      : [];

    const otherCoreOptions = summaries.accounts
      .filter((acc) => {
        if (acc.meta.id === 'keu_rt') return false;
        const isCurrent = acc.meta.id === currentFromEndpoint;
        if (acc.meta.kind === 'liability') {
          return isCurrent;
        }
        if (acc.meta.kind === 'receivable') {
          return acc.balance > 0 || isCurrent;
        }
        return true;
      })
      .map((acc) => ({
        value: acc.meta.id,
        label: formatEndpointDropdownLabel(acc.meta.id, summaries, keuRtSplit),
      }));

    const coordOptions = summaries.coordinatorAccounts.map((coord) => ({
      value: coord.meta.id,
      label: formatEndpointDropdownLabel(coord.meta.id, summaries, keuRtSplit),
    }));

    const included = new Set([
      ...keuRtOptions.map((o) => o.value),
      ...otherCoreOptions.map((o) => o.value),
      ...coordOptions.map((o) => o.value),
    ]);
    const currentFromFallback =
      currentFromEndpoint && !included.has(currentFromEndpoint)
        ? [
            {
              value: currentFromEndpoint,
              label: formatEndpointDropdownLabel(currentFromEndpoint, summaries, keuRtSplit),
            },
          ]
        : [];

    const groups: SelectOptionGroup[] = [];
    if (currentFromFallback.length > 0 || keuRtOptions.length > 0 || otherCoreOptions.length > 0) {
      groups.push({
        label: 'AKUN KEUANGAN',
        options: [...currentFromFallback, ...keuRtOptions, ...otherCoreOptions],
      });
    }
    if (coordOptions.length > 0) {
      groups.push({
        label: 'AKUN KEGIATAN',
        options: coordOptions,
      });
    }
    return groups;
  };

  const buildTransferToGroups = (
    fromEndpoint: TransferEndpointId,
    summaries: typeof accountSummaries,
    keuRtSplit: typeof keuRtBreakdown,
    currentToEndpoint?: TransferEndpointId
  ): SelectOptionGroup[] => {
    const fromParsed = parseTransferEndpoint(fromEndpoint);
    const fromAccount = fromParsed.accountId;
    const fromKind = summaries.allById[fromAccount]?.meta.kind;
    const isFromCoordinator = isCoordinatorAccountId(fromAccount);

    const keuRtOptions: { value: string; label: string }[] = [];
    if (summaries.byId['keu_rt']) {
      if (fromEndpoint !== 'keu_rt_bank') {
        keuRtOptions.push({
          value: 'keu_rt_bank',
          label: formatEndpointDropdownLabel('keu_rt_bank', summaries, keuRtSplit),
        });
      }
      if (fromEndpoint !== 'keu_rt_tunai') {
        keuRtOptions.push({
          value: 'keu_rt_tunai',
          label: formatEndpointDropdownLabel('keu_rt_tunai', summaries, keuRtSplit),
        });
      }
    }

    const otherCoreOptions = summaries.accounts
      .filter((acc) => {
        if (acc.meta.id === 'keu_rt' || acc.meta.id === fromAccount) return false;
        const isCurrent = acc.meta.id === currentToEndpoint;
        if (fromKind === 'receivable' || fromKind === 'liability' || isFromCoordinator) {
          return acc.meta.kind === 'asset' || isCurrent;
        }
        if (acc.meta.kind === 'liability' || acc.meta.kind === 'credit') {
          return acc.balance > 0 || isCurrent;
        }
        return true;
      })
      .map((acc) => ({
        value: acc.meta.id,
        label: formatEndpointDropdownLabel(acc.meta.id, summaries, keuRtSplit),
      }));

    const coordOptions =
      fromKind === 'receivable'
        ? []
        : summaries.coordinatorAccounts
            .filter((coord) => coord.meta.id !== fromAccount)
            .map((coord) => ({
              value: coord.meta.id,
              label: formatEndpointDropdownLabel(coord.meta.id, summaries, keuRtSplit),
            }));

    const included = new Set([
      ...keuRtOptions.map((o) => o.value),
      ...otherCoreOptions.map((o) => o.value),
      ...coordOptions.map((o) => o.value),
    ]);
    const currentToFallback =
      currentToEndpoint &&
      currentToEndpoint !== fromEndpoint &&
      !included.has(currentToEndpoint)
        ? [
            {
              value: currentToEndpoint,
              label: formatEndpointDropdownLabel(currentToEndpoint, summaries, keuRtSplit),
            },
          ]
        : [];

    const groups: SelectOptionGroup[] = [];
    if (currentToFallback.length > 0 || keuRtOptions.length > 0 || otherCoreOptions.length > 0) {
      groups.push({
        label: 'AKUN KEUANGAN',
        options: [...currentToFallback, ...keuRtOptions, ...otherCoreOptions],
      });
    }
    if (coordOptions.length > 0) {
      groups.push({
        label: 'AKUN KEGIATAN',
        options: coordOptions,
      });
    }
    return groups;
  };

  const getGroupOptionValues = (groups: SelectOptionGroup[]): string[] =>
    groups.flatMap((g) => g.options.map((o) => o.value));

  const canSwapTransferPair = (
    fromEndpoint: TransferEndpointId,
    toEndpoint: TransferEndpointId,
    summaries: typeof accountSummaries,
    keuRtSplit: typeof keuRtBreakdown
  ): boolean => {
    if (fromEndpoint === toEndpoint) return false;
    const validFromIds = new Set(getGroupOptionValues(buildTransferFromGroups(summaries, keuRtSplit)));
    if (!validFromIds.has(toEndpoint)) return false;
    const validToIds = new Set(
      getGroupOptionValues(buildTransferToGroups(toEndpoint, summaries, keuRtSplit))
    );
    return validToIds.has(fromEndpoint);
  };

  useEffect(() => {
    if (isScopedCoordinator && assignedCoordinatorAccount) {
      if (transferFrom !== assignedCoordinatorAccount) {
        setTransferFrom(assignedCoordinatorAccount);
      }
      if (transferTo !== 'keu_rt') {
        setTransferTo('keu_rt');
      }
      if (expenseSourceAccount !== assignedCoordinatorAccount) {
        setExpenseSourceAccount(assignedCoordinatorAccount);
      }
    } else {
      const editFallbackFrom = adminEditContext ? transferFrom : undefined;
      const editFallbackTo = adminEditContext ? transferTo : undefined;
      const validFromIds = getGroupOptionValues(
        buildTransferFromGroups(adminFormAccountSummaries, adminFormKeuRtBreakdown, editFallbackFrom)
      ) as TransferEndpointId[];
      const validFromSet = new Set<string>(validFromIds);
      const nextFrom: TransferEndpointId = validFromSet.has(transferFrom)
        ? transferFrom
        : validFromIds[0] || 'keu_rt_bank';
      if (nextFrom !== transferFrom) {
        setTransferFrom(nextFrom);
      }
      const validToIds = getGroupOptionValues(
        buildTransferToGroups(
          nextFrom,
          adminFormAccountSummaries,
          adminFormKeuRtBreakdown,
          editFallbackTo
        )
      ) as TransferEndpointId[];
      const validToSet = new Set<string>(validToIds);
      if (!validToSet.has(transferTo) || transferTo === nextFrom) {
        const fallbackTo: TransferEndpointId =
          validToIds.find((id) => id !== nextFrom) || 'keu_rt_tunai';
        setTransferTo(fallbackTo);
      }
      const validExpenseIds = new Set(
        getGroupOptionValues(
          buildExpenseSourceGroups(
            adminFormAccountSummaries,
            adminEditContext ? expenseSourceAccount : undefined
          )
        )
      );
      if (!validExpenseIds.has(expenseSourceAccount)) {
        setExpenseSourceAccount('keu_rt');
      }
    }
  }, [
    isScopedCoordinator,
    assignedCoordinatorAccount,
    adminEditContext,
    transferFrom,
    transferTo,
    expenseSourceAccount,
    adminFormAccountSummaries,
    adminFormKeuRtBreakdown,
    financialAccounts,
    activities,
  ]);

  const transferBalanceCheck = validateSourceAccountBalance({
    transactions,
    sourceAccountId: effectiveTransferFromAccount,
    channel: effectiveTransferFromChannel,
    amount: parsedAdminAmount,
    excludeTxIds: adminEditExcludeIds,
    enforceForDelta: transferPreviewSpecs.fromDelta < 0 ? 'negative' : 'none',
    accountsOverride: financialAccounts,
    activitiesOverride: activities,
  });
  const transferDestDebtCheck = validateTransferDestinationBalance({
    transactions,
    destinationAccountId: effectiveTransferToAccount,
    amount: transferSourceTxIds.length > 0 && effectiveTransferFromAccount === 'keu_rt' ? 0 : parsedAdminAmount,
    excludeTxIds: adminEditExcludeIds,
    accountsOverride: financialAccounts,
    activitiesOverride: activities,
  });

  const isInsufficientSourceBalance =
    !submitting &&
    parsedAdminAmount > 0 &&
    ((adminType === 'expense' && !expenseBalanceCheck.sufficient) ||
      (adminType === 'transfer' && !transferBalanceCheck.sufficient));
  const isTransferDestOverpaid =
    !submitting &&
    adminType === 'transfer' &&
    !(transferSourceTxIds.length > 0 && effectiveTransferFromAccount === 'keu_rt' && new Set(transferSourceTxIds.map((id) => { const tx = transactions.find((t) => t.id === id); return tx ? (activities.find((act) => act.categoryId === String(tx.category || '') || act.accountId === String(tx.category || '') || act.accountId === tx.paymentMethod)?.accountId || effectiveTransferToAccount) : effectiveTransferToAccount; })).size > 1) &&
    parsedAdminAmount > 0 &&
    !transferDestDebtCheck.valid;

  const selectedAdminResident = React.useMemo(
    () => allAdminResidentList.find((r) => r.uid === adminResidentUid) || null,
    [adminResidentUid, allAdminResidentList]
  );

  const adminResidentSelectGroups = React.useMemo<SelectOptionGroup[] | undefined>(() => {
    if (!includeNonParticipantResidents) return undefined;
    return [
      {
        label: `Non-Partisipan / Eks-Warga (${nonParticipantResidentList.length})`,
        options:
          nonParticipantResidentList.length > 0
            ? nonParticipantResidentList.map((r) => ({
                value: r.uid,
                label: `${r.displayName} (${r.houseBlock || '-'}) · Non-Partisipan`,
              }))
            : [
                {
                  value: '__empty_non_partisipan__',
                  label: 'Belum ada data warga Non-Partisipan',
                  disabled: true,
                },
              ],
      },
    ];
  }, [includeNonParticipantResidents, nonParticipantResidentList]);

  const adminResidentDropdownHeader = (
    <label className="flex items-center justify-between gap-2 px-1 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <input
          type="checkbox"
          checked={includeNonParticipantResidents}
          onChange={(e) => setIncludeNonParticipantResidents(e.target.checked)}
          className="w-3.5 h-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
        />
        <span className="truncate">Hanya Non-Partisipan / Eks-Warga</span>
      </span>
      <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">
        {nonParticipantResidentList.length}
      </span>
    </label>
  );
  const LEGACY_ACTIVITY_CATEGORY_IDS = new Set([
    'iuran_17an_rt',
    'iuran_17an_rw',
    'iuran_pkk',
    'arisan',
    'panitia_dasolin',
    'panitia_17an_rt',
    'panitia_17an_rw',
    'panitia_pkk',
    'panitia_arisan',
  ]);

  const isActivityIncomeCategory = (category: TransactionCategory): boolean => {
    const cat = String(category || '');
    if (!cat) return false;
    if (cat.startsWith('keg_') || cat.startsWith('kegiatan_')) return true;
    if (LEGACY_ACTIVITY_CATEGORY_IDS.has(cat)) return true;
    if (activities.some((act) => act.categoryId === cat || act.accountId === cat)) {
      return true;
    }
    return categories.some(
      (c) =>
        c.id === cat &&
        c.type === 'income' &&
        c.groupLabel.trim().toUpperCase().includes('KEGIATAN')
    );
  };

  const isStatusTrackedIncomeCategory = (category: TransactionCategory): boolean =>
    isResidentDuesCategory(category) || isActivityIncomeCategory(category);

  const computeResidentCategoryHistory = (
    resident: ResidentPublic,
    category: TransactionCategory,
    targetMonth: string,
    txList: KasTransaction[] = adminEditBaseTransactions
  ) => {
    const safeMonth = /^\d{4}-\d{2}$/.test(targetMonth) ? targetMonth : currentMonth;
    const catTxs = txList
      .filter(
        (t) =>
          isTransactionForResident(t, resident) &&
          t.type === 'income' &&
          t.category === category &&
          !isTransactionCancelledOrRejected(t)
      )
      .sort((a, b) => {
        const monthCmp = (b.billingMonth || '').localeCompare(a.billingMonth || '');
        if (monthCmp !== 0) return monthCmp;
        return String(b.id).localeCompare(String(a.id));
      });

    const approvedTotal = catTxs
      .filter((t) => t.status === 'approved' || t.status === 'kurang_bayar')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const pendingTotal = catTxs
      .filter((t) => t.status === 'pending')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const monthTxs = catTxs.filter((t) => t.billingMonth === safeMonth);
    const monthApprovedTotal = monthTxs
      .filter((t) => t.status === 'approved' || t.status === 'kurang_bayar')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const monthPendingTotal = monthTxs
      .filter((t) => t.status === 'pending')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const paidMonths = Array.from(
      new Set(
        catTxs
          .map((t) => t.billingMonth)
          .filter((m): m is string => /^\d{4}-\d{2}$/.test(m || ''))
      )
    ).sort((a, b) => b.localeCompare(a));

    const paidMonthsSet = new Set(paidMonths);
    let nextSuggestedMonth = safeMonth;
    if (paidMonthsSet.has(nextSuggestedMonth)) {
      let probe = addMonthsToYearMonth(nextSuggestedMonth, 1);
      let guard = 0;
      while (paidMonthsSet.has(probe) && guard < 24) {
        probe = addMonthsToYearMonth(probe, 1);
        guard += 1;
      }
      nextSuggestedMonth = probe;
    }

    return {
      categoryLabel: getCategoryLabel(category),
      totalCount: catTxs.length,
      approvedTotal,
      pendingTotal,
      monthTxs,
      monthApprovedTotal,
      monthPendingTotal,
      latestTx: catTxs[0] || null,
      paidMonths,
      isSelectedMonthPaid: monthTxs.length > 0,
      nextSuggestedMonth,
    };
  };

  const getSyncedSplitItemForResident = (
    item: SplitDuesItem,
    resident: ResidentPublic | null,
    preferredMonth?: string
  ): SplitDuesItem => {
    const baseMonth =
      preferredMonth && /^\d{4}-\d{2}$/.test(preferredMonth)
        ? preferredMonth
        : /^\d{4}-\d{2}$/.test(item.billingMonth)
        ? item.billingMonth
        : currentMonth;
    if (!resident) {
      return isResidentDuesCategory(item.category) ? { ...item, amount: '' } : item;
    }
    if (isResidentDuesCategory(item.category)) {
      const effectiveMonth = getNextActionableDuesMonth(
        resident,
        adminEditBaseTransactions,
        baseMonth
      );
      const target = calculatePeriodDuesTarget(
        resident,
        adminEditBaseTransactions,
        effectiveMonth,
        item.periodMonths
      );
      return {
        ...item,
        billingMonth: effectiveMonth,
        amount: target.totalAmount > 0 ? formatNominalInput(target.totalAmount) : '',
      };
    }
    if (isActivityIncomeCategory(item.category)) {
      const hist = computeResidentCategoryHistory(
        resident,
        item.category,
        baseMonth,
        adminEditBaseTransactions
      );
      const effectiveMonth = hist.isSelectedMonthPaid ? hist.nextSuggestedMonth : baseMonth;
      return {
        ...item,
        billingMonth: effectiveMonth,
      };
    }
    return item;
  };

  const handleAddAdminSplitCategory = () => {
    setFormError(null);
    const allOptions = adminIncomeSelectGroups.flatMap((g) => g.options);
    const usedIds = new Set(adminSplitDraft.items.map((it) => it.category));
    const nextOption =
      allOptions.find((opt) => !usedIds.has(opt.value as TransactionCategory)) ||
      allOptions.find((opt) => opt.value === 'pendapatan_lainnya') ||
      allOptions[0];
    const nextCategory = (nextOption?.value as TransactionCategory) || 'pendapatan_lainnya';
    const rawNewItem = createAdminSplitItem(
      nextCategory,
      adminMonth || currentMonth,
      selectedAdminResident
    );
    const syncedNewItem = getSyncedSplitItemForResident(
      rawNewItem,
      selectedAdminResident,
      currentMonth
    );
    setAdminSplitDraft((prev) => ({
      ...prev,
      items: [...prev.items, syncedNewItem],
    }));
  };

  const handleUpdateAdminSplitItem = (itemId: string, patch: Partial<SplitDuesItem>) => {
    setAdminSplitDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    }));
  };

  const handleRemoveAdminSplitItem = (itemId: string) => {
    setAdminSplitDraft((prev) => {
      if (prev.items.length <= 1) return prev;
      return {
        ...prev,
        items: prev.items.filter((item) => item.id !== itemId),
      };
    });
  };

  const handleAdminSplitFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressProofImage(file);
      setAdminSplitDraft((prev) => ({ ...prev, proofImageData: compressed }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto bukti.');
    }
  };

  const handleAdminSingleProofChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressProofImage(file);
      setAdminProofImageData(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto bukti.');
    }
  };

  const openAccountEntry = (accountId: TransferAccountId, type: 'income' | 'expense') => {
    const effectiveType: 'income' | 'expense' =
      isExpenseTransferOnlyKas && type === 'income' ? 'expense' : type;
    setAdminEditContext(null);
    setTransferSourceTxIds([]);
    setOpenedFromTransferShortcut(false);
    setShowTransferLinker(false);
    setTransferLinkerSearch('');
    setFormError(null);
    setFormSuccess(null);
    const nextCat: TransactionCategory =
      isCoordinatorExpenseRestricted && effectiveType === 'expense'
        ? effectiveAdminExpenseCategoryGroups[0]?.items[0]?.id || 'kegiatan_biaya_pelaksanaan'
        : getDefaultCategoryForAccount(accountId, effectiveType);
    setAdminMethod(
      isCoordinatorAccountId(accountId) || accountId === 'keu_rt' ? 'tunai' : accountId
    );
    setExpenseSourceAccount(
      isScopedCoordinator && assignedCoordinatorAccount ? assignedCoordinatorAccount : accountId
    );
    setExpensePaymentMethod('tunai');
    setAdminType(effectiveType);
    setAdminCategory(nextCat);
    setAdminResidentUid('');
    setIncludeNonParticipantResidents(false);
    setAdminMonth(getCurrentYearMonth());
    setAdminTitle('');
    setAdminAmount('');
    setAdminNotes('');
    setAdminProofImageData('');
    resetAdminSplitDraft(
      null,
      getCurrentYearMonth(),
      effectiveType === 'income' ? nextCat : 'iuran_rt'
    );
    setTitleManuallyEdited(false);
    setCategoryManuallyEdited(false);
    setAccountManuallyEdited(true);
    const now = new Date();
    setAdminTxDateText(formatDateDdMmmYy(now));
    setAdminTxTimeText(formatTime24h(now));
    setAdminTxDateTimeCustom(false);
    setShowDuesForm(false);
    setShowAdminEntryForm(true);
  };

  const resolveTransactionDate = (ts: unknown): Date | null => {
    if (!ts) return null;
    let d: Date;
    if (
      typeof ts === 'object' &&
      'toDate' in ts &&
      typeof (ts as { toDate: () => Date }).toDate === 'function'
    ) {
      d = (ts as { toDate: () => Date }).toDate();
    } else if (
      typeof ts === 'object' &&
      'seconds' in ts &&
      typeof (ts as { seconds: number }).seconds === 'number'
    ) {
      d = new Date((ts as { seconds: number }).seconds * 1000);
    } else if (ts instanceof Date) {
      d = ts;
    } else if (typeof ts === 'string' || typeof ts === 'number') {
      d = new Date(ts);
    } else {
      return null;
    }
    return Number.isNaN(d.getTime()) ? null : d;
  };

  const getKeuRtOpeningBreakdown = () => {
    const legacyTx = transactions.find((t) => t.id === getOpeningBalanceRecordId('keu_rt'));
    const tunaiTx = transactions.find((t) => t.id === getOpeningBalanceRecordId('keu_rt', 'tunai'));
    const bankTx = transactions.find(
      (t) => t.id === getOpeningBalanceRecordId('keu_rt', 'transfer')
    );
    let tunai = tunaiTx ? Math.max(0, Number(tunaiTx.amount) || 0) : 0;
    let bank = bankTx ? Math.max(0, Number(bankTx.amount) || 0) : 0;
    if (legacyTx) {
      const legacyAmt = Math.max(0, Number(legacyTx.amount) || 0);
      if (getTransactionPaymentChannel(legacyTx) === 'transfer') {
        bank += legacyAmt;
      } else {
        tunai += legacyAmt;
      }
    }
    return { tunai, bank, legacyTx, tunaiTx, bankTx };
  };

  const openOpeningBalanceModal = (accountId: TransferAccountId) => {
    if (!canEditOpeningBalance) return;
    setEditingOpeningAccount(accountId);
    if (accountId === 'keu_rt') {
      const { tunai, bank, legacyTx, tunaiTx, bankTx } = getKeuRtOpeningBreakdown();
      const refTx = tunaiTx || bankTx || legacyTx;
      const baseDate = resolveTransactionDate(refTx?.createdAt) ?? new Date();
      setOpeningTunaiAmount(tunai > 0 ? formatNominalInput(tunai) : '');
      setOpeningTransferAmount(bank > 0 ? formatNominalInput(bank) : '');
      setOpeningAmount(tunai + bank > 0 ? formatNominalInput(tunai + bank) : '');
      setOpeningPaymentMethod('tunai');
      const rawNotes = (tunaiTx?.notes || bankTx?.notes || legacyTx?.notes || '').trim();
      const cleanedNotes = rawNotes
        .replace(/^Saldo awal (?:akun )?Keu\.\s*RT(?:\s+(?:Tunai|Bank\s*\/\s*Transfer))?$/i, '')
        .replace(/\s*\(?\s*Metode:\s*(Transfer|Tunai)\s*\)?$/i, '')
        .trim();
      setOpeningNotes(cleanedNotes);
      setOpeningDateText(formatDateDdMmmYy(baseDate));
      setOpeningTimeText(formatTime24h(baseDate));
      setOpeningDateTimeCustom(false);
      setOpeningError(null);
      return;
    }

    const existing = transactions.find((t) => t.id === getOpeningBalanceRecordId(accountId));
    const currentOpening = accountSummaries.allById[accountId]?.openingBalance || 0;
    const baseDate = resolveTransactionDate(existing?.createdAt) ?? new Date();
    setOpeningAmount(currentOpening > 0 ? formatNominalInput(currentOpening) : '');
    setOpeningTunaiAmount('');
    setOpeningTransferAmount('');
    setOpeningPaymentMethod(existing ? getTransactionPaymentChannel(existing) : 'tunai');
    const cleanedNotes = (existing?.notes || '')
      .replace(/\s*\(?\s*Metode:\s*(Transfer|Tunai)\s*\)?$/i, '')
      .trim();
    setOpeningNotes(cleanedNotes);
    setOpeningDateText(formatDateDdMmmYy(baseDate));
    setOpeningTimeText(formatTime24h(baseDate));
    setOpeningDateTimeCustom(false);
    setOpeningError(null);
  };

  const handleOpeningBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOpeningAccount || !canEditOpeningBalance) return;
    setOpeningError(null);

    const isKeuRtSplit = editingOpeningAccount === 'keu_rt';
    const parsedTunai =
      openingTunaiAmount.trim() === '' ? 0 : parseNominalInput(openingTunaiAmount);
    const parsedTransfer =
      openingTransferAmount.trim() === '' ? 0 : parseNominalInput(openingTransferAmount);
    const parsedSingle = openingAmount.trim() === '' ? 0 : parseNominalInput(openingAmount);
    const totalParsed = isKeuRtSplit ? parsedTunai + parsedTransfer : parsedSingle;

    if (
      isKeuRtSplit
        ? Number.isNaN(parsedTunai) ||
          parsedTunai < 0 ||
          Number.isNaN(parsedTransfer) ||
          parsedTransfer < 0
        : Number.isNaN(parsedSingle) || parsedSingle < 0
    ) {
      setOpeningError('Masukkan nominal saldo awal yang valid (minimal Rp 0).');
      return;
    }

    let customTransactionDateIso: string | undefined;
    if (totalParsed > 0 && openingDateTimeCustom) {
      const parsedDate = parseIndonesianDateInput(openingDateText);
      if (!parsedDate) {
        setOpeningError(
          'Tanggal transaksi tidak valid. Gunakan format ddmmmyy atau 6 angka ddmmyy (contoh: 151262 untuk 15 Desember 1962).'
        );
        return;
      }
      const parsedTime = parseTime24hInput(openingTimeText);
      if (!parsedTime) {
        setOpeningError(
          'Jam transaksi tidak valid. Gunakan format 24 jam HH:mm atau 4 angka HHmm (contoh: 2130 untuk jam 21:30).'
        );
        return;
      }
      customTransactionDateIso = combineIndonesianDateTimeToIso(parsedDate, parsedTime);
    }

    setSavingOpening(true);
    try {
      await onAdminSetOpeningBalance({
        accountId: editingOpeningAccount,
        amount: totalParsed,
        ...(isKeuRtSplit
          ? { tunaiAmount: parsedTunai, transferAmount: parsedTransfer }
          : { paymentMethod: openingPaymentMethod }),
        notes: openingNotes.trim(),
        transactionDateIso: customTransactionDateIso,
      });
      setEditingOpeningAccount(null);
    } catch (err) {
      setOpeningError(
        err instanceof Error ? err.message : 'Gagal menyimpan saldo awal akun keuangan.'
      );
    } finally {
      setSavingOpening(false);
    }
  };

  const openTransferModal = (
    defaultFrom: TransferEndpointId = 'keu_rt_bank',
    preferredTo?: TransferEndpointId
  ) => {
    setAdminEditContext(null);
    setTransferSourceTxIds([]);
    setOpenedFromTransferShortcut(false);
    setShowTransferLinker(false);
    setTransferLinkerSearch('');
    setFormError(null);
    setFormSuccess(null);
    if (isScopedCoordinator && assignedCoordinatorAccount) {
      setTransferFrom(assignedCoordinatorAccount);
      setTransferTo('keu_rt');
      setAdminMethod(assignedCoordinatorAccount);
    } else {
      const mappedFrom: TransferEndpointId =
        defaultFrom === 'keu_rt' ? 'keu_rt_bank' : defaultFrom;
      const validFromIds = getGroupOptionValues(
        buildTransferFromGroups(accountSummaries, keuRtBreakdown)
      ) as TransferEndpointId[];
      const validFrom: TransferEndpointId = validFromIds.includes(mappedFrom)
        ? mappedFrom
        : validFromIds[0] || 'keu_rt_bank';
      const mappedTo: TransferEndpointId | undefined =
        preferredTo === 'keu_rt' ? 'keu_rt_bank' : preferredTo;
      const validToIds = getGroupOptionValues(
        buildTransferToGroups(validFrom, accountSummaries, keuRtBreakdown)
      ) as TransferEndpointId[];
      const defaultTo: TransferEndpointId =
        mappedTo && mappedTo !== validFrom && validToIds.includes(mappedTo)
          ? mappedTo
          : validToIds.find((id) => id !== validFrom) || 'keu_rt_tunai';
      setTransferFrom(validFrom);
      setTransferTo(defaultTo);
      if (validFrom === 'keu_rt_bank' || defaultTo === 'keu_rt_bank') {
        setTransferPaymentMethod('transfer');
      } else if (validFrom === 'keu_rt_tunai' || defaultTo === 'keu_rt_tunai') {
        setTransferPaymentMethod('tunai');
      }
      setAdminMethod(parseTransferEndpoint(validFrom).accountId);
    }
    setAdminType('transfer');
    setAdminTitle('');
    setTitleManuallyEdited(false);
    setAdminAmount('');
    setAdminNotes('');
    setAdminProofImageData('');
    setAdminMonth(getCurrentYearMonth());
    setAccountManuallyEdited(true);
    const now = new Date();
    setAdminTxDateText(formatDateDdMmmYy(now));
    setAdminTxTimeText(formatTime24h(now));
    setAdminTxDateTimeCustom(false);
    setShowDuesForm(false);
    setShowAdminEntryForm(true);
  };

  const openDebtShortcutFromExpense = () => {
    if (adminEditContext || !accountSummaries.byId['pihak_ketiga_lainnya']) return;
    setFormError(null);
    setExpenseSourceAccount('pihak_ketiga_lainnya');
    setAccountManuallyEdited(true);
    if (!adminCategory || adminCategory === 'bayar_hutang') {
      setAdminCategory('biaya_operasional');
    }
    setFormSuccess(
      'Sumber dana dialihkan ke Hutang / Talangan (pihak ke-3). Pengeluaran ini tercatat sebagai kewajiban RT tanpa mengurangi kas Keu. RT.'
    );
    adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const findActivityForTransaction = (tx: KasTransaction): ActivityRecord | null => {
    const cat = String(tx.category || '');
    return (
      activities.find(
        (act) =>
          act.categoryId === cat ||
          act.accountId === cat ||
          act.accountId === tx.paymentMethod
      ) || null
    );
  };

  const isActivityCategoryTransaction = (tx: KasTransaction): boolean => {
    if (
      tx.type !== 'income' ||
      tx.status !== 'approved' ||
      isInternalTransferCategory(tx.category) ||
      tx.category === 'saldo_awal' ||
      normalizeTransferAccount(tx.paymentMethod) !== 'keu_rt'
    ) {
      return false;
    }
    const cat = String(tx.category || '');
    if (cat.startsWith('keg_') || cat.startsWith('kegiatan_')) return true;
    if (LEGACY_ACTIVITY_CATEGORY_IDS.has(cat)) return true;
    if (activities.some((act) => act.categoryId === cat || act.accountId === cat)) {
      return true;
    }
    const catRec = categories.find((c) => c.id === cat);
    if (catRec && (catRec.groupLabel || '').toUpperCase().includes('KEGIATAN')) {
      return true;
    }
    return false;
  };

  const openTransferModalFromTransaction = (
    tx: KasTransaction,
    matchedActivity: ActivityRecord | null
  ) => {
    setAdminEditContext(null);
    setTransferSourceTxIds([tx.id]);
    setOpenedFromTransferShortcut(true);
    setShowTransferLinker(false);
    setTransferLinkerSearch('');
    setFormError(null);
    setFormSuccess(null);
    const txChannel = getTransactionPaymentChannel(tx);
    const defaultFrom: TransferEndpointId = accountSummaries.allById['keu_rt']
      ? txChannel === 'transfer'
        ? 'keu_rt_bank'
        : 'keu_rt_tunai'
      : allTransferEndpointIds[0] || 'keu_rt_bank';
    const validToIds = getGroupOptionValues(
      buildTransferToGroups(defaultFrom, accountSummaries, keuRtBreakdown)
    ) as TransferEndpointId[];
    const preferredTo: TransferEndpointId =
      matchedActivity &&
      accountSummaries.allById[matchedActivity.accountId] &&
      matchedActivity.accountId !== defaultFrom &&
      validToIds.includes(matchedActivity.accountId)
        ? matchedActivity.accountId
        : accountSummaries.coordinatorAccounts.find((c) => c.meta.id !== defaultFrom)?.meta.id ||
          validToIds.find((id) => id !== defaultFrom) ||
          'keu_rt_tunai';
    setTransferFrom(defaultFrom);
    setTransferTo(preferredTo);
    setTransferPaymentMethod(txChannel);
    setAdminMethod(parseTransferEndpoint(defaultFrom).accountId);
    setAdminAmount(tx.amount > 0 ? formatNominalInput(tx.amount) : '');
    setAdminMonth(tx.billingMonth || currentMonth);
    setAdminNotes(
      `Pindah buku ${getCategoryLabel(tx.category)}${
        tx.residentName ? ` (${tx.residentName}${tx.houseBlock ? ` · ${tx.houseBlock}` : ''})` : ''
      }`
    );
    setAdminTitle('');
    setTitleManuallyEdited(false);
    setAdminProofImageData('');
    setAdminType('transfer');
    setAccountManuallyEdited(true);
    const now = new Date();
    setAdminTxDateText(formatDateDdMmmYy(now));
    setAdminTxTimeText(formatTime24h(now));
    setAdminTxDateTimeCustom(false);
    setShowDuesForm(false);
    setShowAdminEntryForm(true);
  };

  // Map activity income tx.id -> active Pindah Buku transaction (exact single/multi ID link + legacy fallback)
  const transferredSourceTxMap = React.useMemo(() => {
    const map = new Map<string, KasTransaction>();
    const activeTransfers = transactions.filter(
      (t) =>
        t.category === 'pindah_buku' &&
        t.status !== 'cancelled' &&
        t.status !== 'rejected'
    );
    const usedTransferIds = new Set<string>();

    // Pass 1: exact links via transferSourceTxIds / transferSourceTxId
    for (const transferTx of activeTransfers) {
      const explicitIds =
        transferTx.transferSourceTxIds && transferTx.transferSourceTxIds.length > 0
          ? transferTx.transferSourceTxIds
          : transferTx.transferSourceTxId
          ? [transferTx.transferSourceTxId]
          : [];
      if (explicitIds.length > 0) {
        for (const srcId of explicitIds) {
          if (srcId) map.set(srcId, transferTx);
        }
        usedTransferIds.add(transferTx.id);
      }
    }

    // Pass 2: fallback for historical Pindah Buku recorded before transferSourceTxId existed
    const remainingTransfers = activeTransfers.filter((t) => !usedTransferIds.has(t.id));
    if (remainingTransfers.length > 0) {
      const activityTxs = transactions.filter(
        (t) => !map.has(t.id) && isActivityCategoryTransaction(t)
      );
      for (const actTx of activityTxs) {
        const catSig = `pindah buku ${getCategoryLabel(actTx.category).toLowerCase()}`;
        const resNameLower = (actTx.residentName || '').trim().toLowerCase();
        const match = remainingTransfers.find((tr) => {
          if (usedTransferIds.has(tr.id)) return false;
          if (tr.amount !== actTx.amount) return false;
          if ((tr.billingMonth || '') !== (actTx.billingMonth || '')) return false;
          const notesLower = (tr.notes || '').toLowerCase();
          if (!notesLower.includes(catSig)) return false;
          if (resNameLower && !notesLower.includes(resNameLower)) return false;
          return true;
        });
        if (match) {
          map.set(actTx.id, match);
          usedTransferIds.add(match.id);
        }
      }
    }

    return map;
  }, [transactions, activities, categories]);

  // Activity income transactions eligible to be linked in the Pindah Buku tab
  const linkableActivityTransactions = React.useMemo(() => {
    const editingPrimaryId = adminEditContext?.primaryTx.id || null;
    const selectedSet = new Set(transferSourceTxIds);
    const list = transactions.filter((t) => {
      if (!isActivityCategoryTransaction(t)) return false;
      if (selectedSet.has(t.id)) return true;
      const existingTransfer = transferredSourceTxMap.get(t.id);
      if (!existingTransfer) return true;
      return Boolean(editingPrimaryId && existingTransfer.id === editingPrimaryId);
    });
    return list.sort((a, b) => {
      const aSelected = selectedSet.has(a.id) ? 1 : 0;
      const bSelected = selectedSet.has(b.id) ? 1 : 0;
      if (aSelected !== bSelected) return bSelected - aSelected;
      const aMatch = findActivityForTransaction(a)?.accountId === effectiveTransferToAccount ? 1 : 0;
      const bMatch = findActivityForTransaction(b)?.accountId === effectiveTransferToAccount ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      const aMs = resolveTransactionDate(a.createdAt)?.getTime() || 0;
      const bMs = resolveTransactionDate(b.createdAt)?.getTime() || 0;
      return bMs - aMs;
    });
  }, [
    transactions,
    transferredSourceTxMap,
    transferSourceTxIds,
    adminEditContext,
    effectiveTransferToAccount,
    activities,
    categories,
  ]);

  const buildLinkedTransferNotes = (selectedTxs: KasTransaction[]): string => {
    if (selectedTxs.length === 0) return '';
    if (selectedTxs.length === 1) {
      const tx = selectedTxs[0];
      return `Pindah buku ${getCategoryLabel(tx.category)}${
        tx.residentName ? ` (${tx.residentName}${tx.houseBlock ? ` · ${tx.houseBlock}` : ''})` : ''
      }`;
    }
    const uniqueCats = Array.from(new Set(selectedTxs.map((t) => getCategoryLabel(t.category))));
    const catSummary =
      uniqueCats.length <= 2 ? uniqueCats.join(' & ') : `${uniqueCats[0]} dkk`;
    const names = selectedTxs
      .map((t) => t.residentName?.trim())
      .filter((n): n is string => Boolean(n));
    const namePreview =
      names.length <= 3
        ? names.join(', ')
        : `${names.slice(0, 2).join(', ')} +${names.length - 2} lainnya`;
    return `Pindah buku ${catSummary} (${selectedTxs.length} transaksi${
      namePreview ? `: ${namePreview}` : ''
    })`;
  };

  // Group selected linked activity transactions by their target activity account
  const linkedTransferAccountGroups = React.useMemo(() => {
    if (transferSourceTxIds.length === 0) return [];
    const byAccount = new Map<
      TransferAccountId,
      {
        accountId: TransferAccountId;
        label: string;
        txs: KasTransaction[];
        totalAmount: number;
        hasMatchedActivity: boolean;
      }
    >();
    for (const id of transferSourceTxIds) {
      const tx = transactions.find((t) => t.id === id);
      if (!tx) continue;
      const act = findActivityForTransaction(tx);
      const targetAcc: TransferAccountId = act?.accountId || effectiveTransferToAccount;
      const existing = byAccount.get(targetAcc);
      if (existing) {
        existing.txs.push(tx);
        existing.totalAmount += Math.max(0, Number(tx.amount) || 0);
        if (act?.accountId) existing.hasMatchedActivity = true;
      } else {
        byAccount.set(targetAcc, {
          accountId: targetAcc,
          label: getPaymentMethodLabel(targetAcc),
          txs: [tx],
          totalAmount: Math.max(0, Number(tx.amount) || 0),
          hasMatchedActivity: Boolean(act?.accountId),
        });
      }
    }
    return Array.from(byAccount.values());
  }, [transferSourceTxIds, transactions, activities, categories, effectiveTransferToAccount]);

  const isMultiDestinationTransfer =
    !adminEditContext &&
    effectiveTransferFromAccount === 'keu_rt' &&
    linkedTransferAccountGroups.length > 1;

  const linkedTransferMismatchedGroups = React.useMemo(() => {
    if (isMultiDestinationTransfer) return [];
    return linkedTransferAccountGroups.filter(
      (g) => g.hasMatchedActivity && g.accountId !== effectiveTransferToAccount
    );
  }, [isMultiDestinationTransfer, linkedTransferAccountGroups, effectiveTransferToAccount]);

  const applyLinkedTransferSelection = (nextIds: string[], syncAmountAndNotes = true) => {
    const cleanIds = Array.from(new Set(nextIds));
    setTransferSourceTxIds(cleanIds);
    setFormError(null);
    if (!syncAmountAndNotes) return;
    const selectedTxs = cleanIds
      .map((id) => transactions.find((t) => t.id === id))
      .filter((t): t is KasTransaction => Boolean(t));
    if (selectedTxs.length > 0) {
      // Auto-sync destination account when all selected linked transactions belong to 1 activity account
      if (!adminEditContext && effectiveTransferFromAccount === 'keu_rt') {
        const matchedAccounts = Array.from(
          new Set(
            selectedTxs
              .map((t) => findActivityForTransaction(t)?.accountId)
              .filter((acc): acc is TransferAccountId => Boolean(acc))
          )
        );
        if (
          matchedAccounts.length === 1 &&
          matchedAccounts[0] !== effectiveTransferFromAccount &&
          allTransferEndpointIds.includes(matchedAccounts[0])
        ) {
          setTransferTo(matchedAccounts[0]);
        }
      }
      const sumAmount = selectedTxs.reduce((sum, t) => sum + t.amount, 0);
      if (sumAmount > 0) {
        setAdminAmount(formatNominalInput(sumAmount));
      }
      if (!adminNotes.trim() || adminNotes.trim().startsWith('Pindah buku ')) {
        setAdminNotes(buildLinkedTransferNotes(selectedTxs));
      }
    } else if (!adminEditContext && adminNotes.trim().startsWith('Pindah buku ')) {
      setAdminNotes('');
    }
  };

  const renderAccountIcon = (id: TransferAccountId, className = 'w-4 h-4') => {
    const meta = getTransferAccountMeta(id);
    if (meta.kind === 'coordinator') {
      return <Users className={className} />;
    }
    if (id === 'keu_rt') {
      return <Landmark className={className} />;
    }
    if (id === 'pinjaman' || meta.kind === 'receivable') {
      return <HandCoins className={className} />;
    }
    if (meta.kind === 'liability') {
      return <ReceiptText className={className} />;
    }
    if (meta.kind === 'credit') {
      return <CreditCard className={className} />;
    }
    return <Banknote className={className} />;
  };

  const canModifyTransaction = (tx: KasTransaction): boolean => {
    return isTransactionOwnedByUser(tx, profile);
  };

  // Temporary development helper: allow kas managers or transaction creator to permanently delete test records
  const canDeleteTransaction = (tx: KasTransaction): boolean => {
    if (tx.isOfflinePending || tx.category === 'saldo_awal') return false;
    if (canRecordIncomeOrVerify) return true;
    return isTransactionOwnedByUser(tx, profile);
  };

  const findPairedTransferTx = (
    tx: KasTransaction,
    includeCancelled = false
  ): KasTransaction | null => {
    if (!isInternalTransferCategory(tx.category)) return null;
    const oppositeCategory: TransactionCategory =
      tx.category === 'pindah_buku_masuk' ? 'pindah_buku_keluar' : 'pindah_buku_masuk';
    const txTime = typeof tx.createdAt === 'string' ? Date.parse(tx.createdAt) : NaN;
    const candidates = transactions.filter(
      (other) =>
        other.id !== tx.id &&
        other.category === oppositeCategory &&
        other.amount === tx.amount &&
        other.billingMonth === tx.billingMonth &&
        other.residentUid === tx.residentUid &&
        (includeCancelled || other.status !== 'cancelled') &&
        !other.isOfflinePending
    );
    if (candidates.length === 0) return null;
    if (!Number.isNaN(txTime)) {
      const sorted = candidates
        .map((c) => ({
          tx: c,
          diff: Math.abs(
            (typeof c.createdAt === 'string' ? Date.parse(c.createdAt) : NaN) - txTime
          ),
        }))
        .filter((item) => !Number.isNaN(item.diff) && item.diff <= 15000)
        .sort((a, b) => a.diff - b.diff);
      return sorted[0]?.tx || null;
    }
    return null;
  };

  const stripSplitPaymentTag = (rawNotes: string): string =>
    (rawNotes || '')
      .replace(/\s*\(\s*Pembayaran Pisah\s+\d+\/\d+[^)]*\)\s*/gi, ' ')
      .replace(/\s*Pembayaran Pisah\s+\d+\/\d+(?:\s*·\s*Total\s+[^\n()]+)?\s*/gi, ' ')
      .trim();

  const findSplitIncomeSiblings = (tx: KasTransaction): KasTransaction[] | null => {
    if (tx.type !== 'income') return null;
    const match = (tx.notes || '').match(/Pembayaran Pisah\s+(\d+)\/(\d+)/i);
    if (!match) return null;
    const totalCount = Number(match[2]) || 0;
    if (totalCount < 2) return null;
    const txDate = resolveTransactionDate(tx.createdAt);
    const txMs = txDate ? txDate.getTime() : NaN;
    const txCancelledOrRejected = isTransactionCancelledOrRejected(tx);

    const siblings = transactions
      .filter((other) => {
        if (other.type !== 'income' || other.isOfflinePending) return false;
        if (txCancelledOrRejected) {
          if (other.status !== tx.status) return false;
        } else if (isTransactionCancelledOrRejected(other)) {
          return false;
        }
        if (other.residentUid !== tx.residentUid) return false;
        if (other.paymentMethod !== tx.paymentMethod) return false;
        const m = (other.notes || '').match(/Pembayaran Pisah\s+(\d+)\/(\d+)/i);
        if (!m || Number(m[2]) !== totalCount) return false;
        if (!Number.isNaN(txMs)) {
          const otherDate = resolveTransactionDate(other.createdAt);
          const otherMs = otherDate ? otherDate.getTime() : NaN;
          if (Number.isNaN(otherMs) || Math.abs(otherMs - txMs) > 5000) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ma = (a.notes || '').match(/Pembayaran Pisah\s+(\d+)\/\d+/i);
        const mb = (b.notes || '').match(/Pembayaran Pisah\s+(\d+)\/\d+/i);
        return (Number(ma?.[1]) || 0) - (Number(mb?.[1]) || 0);
      });

    if (!siblings.some((s) => s.id === tx.id)) {
      siblings.push(tx);
    }
    return siblings.length > 0 ? siblings : [tx];
  };

  const openEditTransactionModal = (tx: KasTransaction, mode: 'edit' | 'resubmit' = 'edit') => {
    // 1. Saldo Awal -> langsung buka jendela Edit Saldo Awal akun terkait
    if (mode === 'edit' && canEditOpeningBalance && tx.category === 'saldo_awal') {
      openOpeningBalanceModal(normalizeTransferAccount(tx.paymentMethod));
      return;
    }

    const txAccount = normalizeTransferAccount(tx.paymentMethod);
    const txChannel = getTransactionPaymentChannel(tx);
    const singleTransfer = getSingleTransferDetails(tx);
    const splitSiblings =
      !singleTransfer && tx.type === 'income' ? findSplitIncomeSiblings(tx) : null;

    const canRouteToAdminModal =
      canManageKas &&
      tx.category !== 'pindah_buku_keluar' &&
      tx.category !== 'pindah_buku_masuk' &&
      !(isExpenseTransferOnlyKas && tx.type === 'income');

    // 2. Pengurus / Admin / Bendahara -> buka jendela Catat Transaksi pada tab & sub-tab asli
    if (canRouteToAdminModal) {
      setTransferSourceTxIds([]);
      setOpenedFromTransferShortcut(false);
      setShowTransferLinker(false);
      setTransferLinkerSearch('');
      setFormError(null);
      setFormSuccess(null);
      setEditingTx(null);

      const parsedBaseDate =
        (mode === 'edit' ? resolveTransactionDate(tx.createdAt) : null) ?? new Date();
      setAdminTxDateText(formatDateDdMmmYy(parsedBaseDate));
      setAdminTxTimeText(formatTime24h(parsedBaseDate));
      setAdminTxDateTimeCustom(false);

      if (singleTransfer) {
        const fromEndpoint: TransferEndpointId =
          singleTransfer.fromAccount === 'keu_rt'
            ? singleTransfer.fromChannel === 'transfer'
              ? 'keu_rt_bank'
              : 'keu_rt_tunai'
            : singleTransfer.fromAccount;
        const toEndpoint: TransferEndpointId =
          singleTransfer.toAccount === 'keu_rt'
            ? singleTransfer.toChannel === 'transfer'
              ? 'keu_rt_bank'
              : 'keu_rt_tunai'
            : singleTransfer.toAccount;
        const linkedForThisTransfer = Array.from(transferredSourceTxMap.entries())
          .filter(([, tr]) => tr.id === tx.id)
          .map(([srcId]) => srcId);
        const initialLinkedIds = Array.from(
          new Set([
            ...(tx.transferSourceTxIds || []),
            ...(tx.transferSourceTxId ? [tx.transferSourceTxId] : []),
            ...linkedForThisTransfer,
          ])
        );
        setTransferSourceTxIds(initialLinkedIds);
        setTransferFrom(fromEndpoint);
        setTransferTo(toEndpoint);
        setTransferPaymentMethod(singleTransfer.fromChannel);
        setAdminMethod(singleTransfer.fromAccount);
        setAdminAmount(formatNominalInput(tx.amount));
        setAdminMonth(tx.billingMonth || currentMonth);
        setAdminTitle(tx.title || '');
        setTitleManuallyEdited(Boolean((tx.title || '').trim()));
        setAdminNotes(tx.notes || '');
        setAdminType('transfer');
        setAccountManuallyEdited(true);
        setAdminEditContext({ mode, primaryTx: tx });
      } else if (tx.type === 'expense') {
        const cleanedNotes =
          txAccount !== 'keu_rt'
            ? (tx.notes || '').replace(/\s*\(?\s*Metode:\s*(Transfer|Tunai)\s*\)?$/i, '').trim()
            : tx.notes || '';
        setExpenseSourceAccount(
          isScopedCoordinator && assignedCoordinatorAccount ? assignedCoordinatorAccount : txAccount
        );
        setExpensePaymentMethod(txChannel);
        setAdminMethod(
          txAccount === 'keu_rt' ? (txChannel === 'transfer' ? 'transfer' : 'tunai') : txAccount
        );
        setAdminCategory(tx.category);
        setCategoryManuallyEdited(true);
        setAccountManuallyEdited(true);
        setAdminResidentUid('');
        setAdminMonth(tx.billingMonth || currentMonth);
        setAdminAmount(formatNominalInput(tx.amount));
        setAdminTitle(tx.title || getTransactionDisplayTitle(tx));
        setTitleManuallyEdited(true);
        setAdminNotes(cleanedNotes);
        setAdminProofImageData(tx.proofImageData || '');
        setAdminType('expense');
        setAdminEditContext({ mode, primaryTx: tx });
      } else {
        const groupTxs = splitSiblings && splitSiblings.length > 0 ? splitSiblings : [tx];
        const isSplitGroupEdit = Boolean(splitSiblings && splitSiblings.length > 0);
        const matchedResident = allAdminResidentList.find(
          (r) =>
            r.uid === tx.residentUid ||
            (r.registryId && r.registryId === tx.residentUid) ||
            (tx.residentName &&
              r.displayName.trim().toLowerCase() === tx.residentName.trim().toLowerCase())
        );
        const resolvedMethod: PaymentMethod =
          txAccount === 'keu_rt'
            ? txChannel === 'transfer'
              ? 'transfer'
              : 'tunai'
            : tx.paymentMethod || 'tunai';
        setAdminMethod(resolvedMethod);
        setAdminCategory(tx.category);
        setCategoryManuallyEdited(true);
        setAccountManuallyEdited(true);
        setAdminResidentUid(matchedResident?.uid || '');
        setIncludeNonParticipantResidents(
          Boolean(matchedResident && isNonParticipantStatus(matchedResident.residentStatus))
        );
        setAdminMonth(tx.billingMonth || currentMonth);
        setAdminAmount(formatNominalInput(tx.amount));
        setAdminTitle(isSplitGroupEdit ? '' : tx.title || getTransactionDisplayTitle(tx));
        setTitleManuallyEdited(!isSplitGroupEdit);
        setAdminNotes('');
        setAdminProofImageData('');
        setAdminType('income');
        setAdminSplitDraft({
          proofImageData:
            groupTxs.find((s) => s.proofImageData)?.proofImageData || tx.proofImageData || '',
          items: groupTxs.map((s) => {
            const pMatch = (s.title || '').match(/\b(\d+)\s+Bulan\b/i);
            const pMonths = pMatch ? Math.max(1, Math.min(12, Number(pMatch[1]) || 1)) : 1;
            return {
              id: nextSplitItemId(),
              existingTxId: s.id,
              category: s.category,
              billingMonth: s.billingMonth || currentMonth,
              periodMonths: pMonths,
              amount: formatNominalInput(s.amount),
              notes: stripSplitPaymentTag(s.notes || ''),
            };
          }),
        });
        setAdminEditContext(
          isSplitGroupEdit && splitSiblings
            ? { mode, primaryTx: tx, splitGroupTxs: splitSiblings }
            : { mode, primaryTx: tx }
        );
      }

      setShowDuesForm(false);
      setShowAdminEntryForm(true);
      return;
    }

    // 3. Fallback untuk warga non-pengurus atau transaksi pindah buku legacy berpasangan
    setEditingTx(tx);
    setEditTxMode(mode);
    setEditTxType(tx.type);
    setEditTxCategory(tx.category);
    setEditTxTitle(tx.title || getTransactionDisplayTitle(tx));
    setEditTxAmount(formatNominalInput(tx.amount));
    setEditTxBillingMonth(tx.billingMonth || currentMonth);

    if (singleTransfer) {
      const fromEndpoint: TransferEndpointId =
        singleTransfer.fromAccount === 'keu_rt'
          ? singleTransfer.fromChannel === 'transfer'
            ? 'keu_rt_bank'
            : 'keu_rt_tunai'
          : singleTransfer.fromAccount;
      const toEndpoint: TransferEndpointId =
        singleTransfer.toAccount === 'keu_rt'
          ? singleTransfer.toChannel === 'transfer'
            ? 'keu_rt_bank'
            : 'keu_rt_tunai'
          : singleTransfer.toAccount;
      setEditTransferFrom(fromEndpoint);
      setEditTransferTo(toEndpoint);
      setEditTransferPaymentMethod(singleTransfer.fromChannel);
    } else {
      setEditTransferFrom('keu_rt_bank');
      setEditTransferTo('keu_rt_tunai');
      setEditTransferPaymentMethod(txChannel);
    }

    setEditExpenseSourceAccount(
      isScopedCoordinator && assignedCoordinatorAccount ? assignedCoordinatorAccount : txAccount
    );
    setEditExpensePaymentMethod(txChannel);

    if (txAccount === 'keu_rt') {
      setEditTxPaymentMethod(txChannel === 'transfer' ? 'transfer' : 'tunai');
    } else {
      setEditTxPaymentMethod(tx.paymentMethod || 'tunai');
    }

    const matchedResident = allAdminResidentList.find(
      (r) =>
        r.uid === tx.residentUid ||
        (r.registryId && r.registryId === tx.residentUid) ||
        (tx.residentName &&
          r.displayName.trim().toLowerCase() === tx.residentName.trim().toLowerCase())
    );
    setEditTxResidentUid(matchedResident?.uid || '');
    setIncludeNonParticipantResidents(
      Boolean(matchedResident && isNonParticipantStatus(matchedResident.residentStatus))
    );

    const rawNotes = tx.notes || '';
    const cleanedNotes =
      tx.type === 'expense' && txAccount !== 'keu_rt' && !singleTransfer
        ? rawNotes.replace(/\s*\(?\s*Metode:\s*(Transfer|Tunai)\s*\)?$/i, '').trim()
        : rawNotes;
    setEditTxNotes(cleanedNotes);

    const parsedBaseDate =
      (mode === 'edit' ? resolveTransactionDate(tx.createdAt) : null) ?? new Date();
    setEditTxDateText(formatDateDdMmmYy(parsedBaseDate));
    setEditTxTimeText(formatTime24h(parsedBaseDate));
    setEditTxDateTimeCustom(false);

    setEditTxStatus(
      mode === 'resubmit'
        ? canRecordIncomeOrVerify
          ? 'approved'
          : tx.type === 'income'
          ? 'pending'
          : 'approved'
        : tx.status
    );
    setEditTxProofImageData(tx.proofImageData || '');
    setEditTxError(null);
  };

  const handleEditTxProofChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEditTxError(null);
    try {
      const compressed = await compressProofImage(file);
      setEditTxProofImageData(compressed);
    } catch (err) {
      setEditTxError(err instanceof Error ? err.message : 'Gagal memproses foto bukti.');
    }
  };

  const handleEditTransactionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    if (editTxMode === 'resubmit' && !onResubmitTransaction) return;
    if (editTxMode === 'edit' && !onUpdateTransaction) return;
    setEditTxError(null);

    const parsedAmount = parseNominalInput(editTxAmount);
    if (!parsedAmount || parsedAmount <= 0) {
      setEditTxError('Nominal transaksi harus lebih dari Rp 0.');
      editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    let customTransactionDateIso: string | undefined;
    if (canSetCustomTransactionDateTime && editTxDateTimeCustom) {
      const parsedDate = parseIndonesianDateInput(editTxDateText);
      if (!parsedDate) {
        setEditTxError(
          'Tanggal transaksi tidak valid. Gunakan format ddmmmyy atau 6 angka ddmmyy (contoh: 151262 untuk 15 Desember 1962).'
        );
        editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const parsedTime = parseTime24hInput(editTxTimeText);
      if (!parsedTime) {
        setEditTxError(
          'Jam transaksi tidak valid. Gunakan format 24 jam HH:mm atau 4 angka HHmm (contoh: 2130 untuk jam 21:30).'
        );
        editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      customTransactionDateIso = combineIndonesianDateTimeToIso(parsedDate, parsedTime);
    }

    const isSingleTransferEdit =
      editingTx.category === 'pindah_buku' && Boolean(getSingleTransferDetails(editingTx));
    const excludeIds = editTxMode === 'edit' ? [editingTx.id] : undefined;

    if (isSingleTransferEdit) {
      const resolvedFromEndpoint: TransferEndpointId =
        isScopedCoordinator && assignedCoordinatorAccount
          ? assignedCoordinatorAccount
          : editTransferFrom;
      const resolvedToEndpoint: TransferEndpointId =
        isScopedCoordinator && assignedCoordinatorAccount ? 'keu_rt' : editTransferTo;
      const fromParsed = parseTransferEndpoint(resolvedFromEndpoint);
      const toParsed = parseTransferEndpoint(resolvedToEndpoint);
      const resolvedFromAccount: TransferAccountId = fromParsed.accountId;
      const resolvedToAccount: TransferAccountId = toParsed.accountId;
      const resolvedFromKind = accountSummaries.allById[resolvedFromAccount]?.meta.kind;
      const resolvedFromChannel: 'tunai' | 'transfer' =
        fromParsed.fixedChannel ??
        (resolvedFromKind === 'receivable' || resolvedFromKind === 'liability'
          ? toParsed.fixedChannel
          : null) ??
        editTransferPaymentMethod;
      const resolvedToChannel: 'tunai' | 'transfer' =
        toParsed.fixedChannel ?? resolvedFromChannel;
      const isKeuRtInternal =
        resolvedFromAccount === 'keu_rt' &&
        resolvedToAccount === 'keu_rt' &&
        resolvedFromChannel !== resolvedToChannel;

      if (resolvedFromAccount === resolvedToAccount && !isKeuRtInternal) {
        setEditTxError('Akun asal dan akun tujuan pindah buku tidak boleh sama.');
        editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const specs = getTransferLegSpecs(resolvedFromAccount, resolvedToAccount, parsedAmount, {
        fromChannel: resolvedFromAccount === 'keu_rt' ? resolvedFromChannel : undefined,
        toChannel: resolvedToAccount === 'keu_rt' ? resolvedToChannel : undefined,
      });
      const transferCheck = validateSourceAccountBalance({
        transactions,
        sourceAccountId: resolvedFromAccount,
        channel: resolvedFromChannel,
        amount: parsedAmount,
        excludeTxIds: excludeIds,
        enforceForDelta: specs.fromDelta < 0 ? 'negative' : 'none',
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!transferCheck.sufficient) {
        setEditTxError(
          transferCheck.errorMessage ||
            'Saldo akun sumber tidak mencukupi untuk melakukan pindah buku.'
        );
        editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const destDebtCheck = validateTransferDestinationBalance({
        transactions,
        destinationAccountId: resolvedToAccount,
        amount: parsedAmount,
        excludeTxIds: excludeIds,
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!destDebtCheck.valid) {
        setEditTxError(
          destDebtCheck.errorMessage ||
            'Nominal pelunasan melebihi sisa kewajiban pada akun tujuan.'
        );
        editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const resolvedTransferTitle = editTxTitle.trim() || specs.defaultTitle;
      const sourcePaymentMethod: PaymentMethod =
        resolvedFromAccount === 'keu_rt'
          ? resolvedFromChannel === 'transfer'
            ? 'transfer'
            : 'tunai'
          : resolvedFromAccount;

      setSavingEditTx(true);
      try {
        const payload = {
          type: specs.fromType,
          category: editingTx.category,
          title: resolvedTransferTitle,
          amount: parsedAmount,
          billingMonth: editTxBillingMonth || currentMonth,
          paymentMethod: sourcePaymentMethod,
          notes: editTxNotes.trim(),
          proofImageData: editTxProofImageData,
          status: canRecordIncomeOrVerify ? editTxStatus : editingTx.status,
          transactionDateIso: customTransactionDateIso,
          transferFromAccount: resolvedFromAccount,
          transferToAccount: resolvedToAccount,
          transferFromChannel: resolvedFromChannel,
          transferToChannel: resolvedToChannel,
        };
        if (editTxMode === 'resubmit' && onResubmitTransaction) {
          await onResubmitTransaction(editingTx, payload);
        } else if (onUpdateTransaction) {
          await onUpdateTransaction(editingTx, payload);
        }
        setEditingTx(null);
      } catch (err) {
        setEditTxError(
          err instanceof Error
            ? err.message
            : editTxMode === 'resubmit'
            ? 'Gagal mengirim ulang transaksi.'
            : 'Gagal memperbarui transaksi.'
        );
        editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } finally {
        setSavingEditTx(false);
      }
      return;
    }

    if (!editTxTitle.trim()) {
      setEditTxError('Nama atau keterangan transaksi wajib diisi.');
      editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    let resolvedPaymentMethod: PaymentMethod = editTxPaymentMethod;
    let resolvedNotes = editTxNotes.trim();
    const isSpecialKind =
      isInternalTransferCategory(editingTx.category) || editingTx.category === 'saldo_awal';

    if (editTxType === 'expense' && !isSpecialKind) {
      const resolvedExpenseAccount: TransferAccountId =
        isScopedCoordinator && assignedCoordinatorAccount
          ? assignedCoordinatorAccount
          : editExpenseSourceAccount;
      const effectiveStatus = canRecordIncomeOrVerify ? editTxStatus : editingTx.status;
      if (effectiveStatus === 'approved' || effectiveStatus === 'kurang_bayar') {
        const expenseCheck = validateSourceAccountBalance({
          transactions,
          sourceAccountId: resolvedExpenseAccount,
          channel: editExpensePaymentMethod,
          amount: parsedAmount,
          excludeTxIds: excludeIds,
          accountsOverride: financialAccounts,
          activitiesOverride: activities,
        });
        if (!expenseCheck.sufficient) {
          setEditTxError(
            expenseCheck.errorMessage ||
              'Saldo akun sumber tidak mencukupi untuk melakukan transaksi pengeluaran.'
          );
          editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }
      if (resolvedExpenseAccount === 'keu_rt') {
        resolvedPaymentMethod = editExpensePaymentMethod === 'transfer' ? 'transfer' : 'tunai';
      } else {
        resolvedPaymentMethod = resolvedExpenseAccount;
        const methodTag = `Metode: ${editExpensePaymentMethod === 'transfer' ? 'Transfer' : 'Tunai'}`;
        resolvedNotes = resolvedNotes ? `${resolvedNotes} (${methodTag})` : methodTag;
      }
    }

    const selectedEditResident =
      editTxType === 'income' && !isSpecialKind && editTxResidentUid
        ? allAdminResidentList.find((r) => r.uid === editTxResidentUid) || null
        : null;
    const residentFamStatus = selectedEditResident
      ? getResidentFamilyStatusForMonth(
          selectedEditResident,
          editTxBillingMonth || currentMonth,
          transactions
        )
      : undefined;

    setSavingEditTx(true);
    try {
      const payload = {
        type: editTxType,
        category: editTxCategory,
        title: editTxTitle.trim(),
        amount: parsedAmount,
        billingMonth: editTxBillingMonth || currentMonth,
        paymentMethod: resolvedPaymentMethod,
        notes: resolvedNotes,
        proofImageData: editTxProofImageData,
        status: canRecordIncomeOrVerify ? editTxStatus : editingTx.status,
        transactionDateIso: customTransactionDateIso,
        ...(selectedEditResident
          ? {
              residentUid: selectedEditResident.uid,
              residentName: selectedEditResident.displayName,
              houseBlock: selectedEditResident.houseBlock,
              familyStatus: residentFamStatus,
            }
          : {}),
      };
      if (editTxMode === 'resubmit' && onResubmitTransaction) {
        await onResubmitTransaction(editingTx, payload);
      } else if (onUpdateTransaction) {
        await onUpdateTransaction(editingTx, payload);
      }
      setEditingTx(null);
    } catch (err) {
      setEditTxError(
        err instanceof Error
          ? err.message
          : editTxMode === 'resubmit'
          ? 'Gagal mengirim ulang transaksi.'
          : 'Gagal memperbarui transaksi.'
      );
      editFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSavingEditTx(false);
    }
  };

  const openCancelTransactionModal = (tx: KasTransaction) => {
    setCancellingTx(tx);
    setCancelTxReason('');
    setCancelPairedTransfer(true);
    setCancelTxError(null);
  };

  const handleConfirmCancelTransaction = async () => {
    if (!cancellingTx || !onCancelTransaction) return;
    setCancelTxError(null);
    setCancellingTxBusy(true);
    try {
      const paired = findPairedTransferTx(cancellingTx);
      await onCancelTransaction(
        cancellingTx,
        cancelTxReason.trim(),
        cancelPairedTransfer && paired && canModifyTransaction(paired) ? paired.id : undefined
      );
      setCancellingTx(null);
    } catch (err) {
      setCancelTxError(
        err instanceof Error ? err.message : 'Gagal membatalkan transaksi.'
      );
    } finally {
      setCancellingTxBusy(false);
    }
  };

  const openDeleteTransactionModal = (tx: KasTransaction) => {
    setDeletingTx(tx);
    setDeletePairedTransfer(true);
    setDeleteTxError(null);
  };

  const handleConfirmDeleteTransaction = async () => {
    if (!deletingTx || !onDeleteTransaction) return;
    setDeleteTxError(null);
    setDeletingTxBusy(true);
    try {
      const paired = findPairedTransferTx(deletingTx, true);
      await onDeleteTransaction(
        deletingTx,
        deletePairedTransfer && paired && canDeleteTransaction(paired) ? paired.id : undefined
      );
      setDeletingTx(null);
    } catch (err) {
      setDeleteTxError(
        err instanceof Error ? err.message : 'Gagal menghapus transaksi secara permanen.'
      );
    } finally {
      setDeletingTxBusy(false);
    }
  };

  const toggleBulkSelectTx = (txId: string) => {
    setSelectedBulkDeleteIds((prev) =>
      prev.includes(txId) ? prev.filter((id) => id !== txId) : [...prev, txId]
    );
  };

  const exitBulkSelectMode = () => {
    setBulkSelectMode(false);
    setSelectedBulkDeleteIds([]);
    setBulkDeleteError(null);
  };

  const handleConfirmBulkDeleteTransactions = async (txList: KasTransaction[]) => {
    if (!onDeleteTransactionsBulk || txList.length === 0) return;
    setBulkDeleteError(null);
    setBulkDeletingBusy(true);
    try {
      await onDeleteTransactionsBulk(txList);
      setBulkDeleteModalOpen(false);
      setBulkSelectMode(false);
      setSelectedBulkDeleteIds([]);
    } catch (err) {
      setBulkDeleteError(
        err instanceof Error ? err.message : 'Gagal menghapus transaksi secara massal.'
      );
    } finally {
      setBulkDeletingBusy(false);
    }
  };

  const getTxTimestampMs = (ts: unknown): number => {
    if (!ts) return Number.MAX_SAFE_INTEGER;
    if (
      typeof ts === 'object' &&
      ts !== null &&
      'toDate' in ts &&
      typeof (ts as { toDate: () => Date }).toDate === 'function'
    ) {
      const ms = (ts as { toDate: () => Date }).toDate().getTime();
      return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
    }
    if (ts instanceof Date) {
      const ms = ts.getTime();
      return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
    }
    if (typeof ts === 'string' || typeof ts === 'number') {
      const ms = new Date(ts).getTime();
      return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
    }
    return Number.MAX_SAFE_INTEGER;
  };

  const pendingList = transactions
    .filter((t) => t.status === 'pending')
    .sort((a, b) => getTxTimestampMs(a.createdAt) - getTxTimestampMs(b.createdAt));

  // Khusus Koordinator: hanya melihat transaksi yang terkait dengan kegiatannya (akun/kategori)
  // Khusus Warga: hanya menampilkan transaksi pribadi
  const baseTransactions = isScopedCoordinator && assignedCoordinatorAccount
    ? transactions.filter((t) => isTransactionScopedToCoordinator(t, assignedCoordinatorAccount))
    : isPengurus
    ? transactions
    : transactions.filter((t) => isTransactionForResident(t, profile));

  const visiblePendingList = baseTransactions.filter((t) => t.status === 'pending');

  const keuRtRunningBalanceMap = React.useMemo(() => {
    if (!isPengurus || isScopedCoordinator) {
      return new Map();
    }
    return computeAccountRunningMethodBalances(transactions, 'keu_rt', {
      accountsOverride: financialAccounts,
      activitiesOverride: activities,
    });
  }, [isPengurus, isScopedCoordinator, transactions, financialAccounts, activities]);

  const formatSaldoRupiah = (amount: number): string => {
    const safe = Math.round(Number(amount) || 0);
    const absFormatted = new Intl.NumberFormat('id-ID', {
      maximumFractionDigits: 0,
    }).format(Math.abs(safe));
    return `${safe < 0 ? '-' : ''}Rp. ${absFormatted}`;
  };

  const getTransactionCalendarMonthKey = (tx: KasTransaction): string => {
    const ms = getTxTimestampMs(tx.createdAt);
    if (Number.isFinite(ms) && ms !== Number.MAX_SAFE_INTEGER) {
      const date = new Date(ms);
      if (!Number.isNaN(date.getTime())) {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        return `${y}-${m}`;
      }
    }
    if (tx.billingMonth && /^\d{4}-\d{2}$/.test(tx.billingMonth)) {
      return tx.billingMonth;
    }
    return 'unknown';
  };

  const isMonthStillUnderpaid = (tx: KasTransaction) => {
    if (
      tx.type !== 'income' ||
      !isResidentDuesCategory(tx.category) ||
      isTransactionCancelledOrRejected(tx)
    ) {
      return false;
    }
    const txFamily = tx.familyStatus || residentMap.get(tx.residentUid)?.familyStatus || 'umum';
    const effectiveResident: ResidentPublic = residentMap.get(tx.residentUid) || {
      uid: tx.residentUid,
      displayName: tx.residentName,
      houseBlock: tx.houseBlock,
      residentStatus: 'tetap',
      familyStatus: txFamily,
      elderlyMode: false,
      communityId: 'warga_rt',
    };
    const ledger = calculateResidentLedger(effectiveResident, transactions, tx.billingMonth);
    return ledger.status === 'kurang_bayar';
  };

  const underpaidList = baseTransactions.filter((t) => isMonthStillUnderpaid(t));

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredTransactions = baseTransactions.filter((tx) => {
    if (!isPengurus && !isTransactionForResident(tx, profile)) return false;
    if (filterTab === 'income' && (tx.category === 'pindah_buku' || tx.type !== 'income')) {
      return false;
    }
    if (filterTab === 'pending' && tx.status !== 'pending') return false;
    if (filterTab === 'kurang_bayar' && !isMonthStillUnderpaid(tx)) {
      return false;
    }
    if (filterTab === 'mine' && !isTransactionForResident(tx, profile)) return false;
    if (filterTab === 'expense' && (tx.category === 'pindah_buku' || tx.type !== 'expense')) {
      return false;
    }
    if (filterAccount !== 'all') {
      const matchesPrimary = normalizeTransferAccount(tx.paymentMethod) === filterAccount;
      const matchesTransferFrom = Boolean(
        tx.transferFromAccount && normalizeTransferAccount(tx.transferFromAccount) === filterAccount
      );
      const matchesTransferTo = Boolean(
        tx.transferToAccount && normalizeTransferAccount(tx.transferToAccount) === filterAccount
      );
      if (!matchesPrimary && !matchesTransferFrom && !matchesTransferTo) {
        return false;
      }
    }

    if (normalizedSearch) {
      const flowText =
        tx.category === 'pindah_buku'
          ? 'pindah buku transfer'
          : tx.type === 'income'
          ? 'penerimaan pemasukan masuk'
          : 'pengeluaran keluar';
      const revText = `${isTransactionResubmitted(tx) ? 'pembaruan' : ''} ${
        tx.status === 'cancelled' ? 'batal dibatalkan' : ''
      }`;
      const hay = `${getTransactionDisplayTitle(tx)} ${tx.title} ${tx.residentName} ${tx.houseBlock} ${getCategoryLabel(tx.category)} ${getPaymentMethodLabel(tx.paymentMethod)} ${getTransactionMethodDisplayLabel(tx)} ${getTransactionPaymentMethodLabel(tx)} ${tx.notes || ''} ${flowText} ${revText}`.toLowerCase();
      return hay.includes(normalizedSearch);
    }
    return true;
  });

  const handleCopyAccount = async () => {
    if (!rtSettings.bankAccountNumber) return;
    try {
      const cleanAccountNumber = rtSettings.bankAccountNumber.replace(/\D/g, '');
      await navigator.clipboard.writeText(cleanAccountNumber);
      setCopiedBank(true);
      window.setTimeout(() => setCopiedBank(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressProofImage(file);
      setSplitDuesDraft((prev) => ({ ...prev, proofImageData: compressed }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal memproses foto bukti.');
    }
  };

  const handleDuesSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const items = splitDuesDraft.items;
    if (items.length === 0) {
      setFormError('Tambahkan minimal 1 kategori pembayaran.');
      return;
    }

    for (let idx = 0; idx < items.length; idx += 1) {
      const item = items[idx];
      if (isResidentDuesCategory(item.category)) {
        const itemTarget = calculatePeriodDuesTarget(
          profile,
          transactions,
          item.billingMonth,
          item.periodMonths
        );
        const startAlreadyPaid = itemTarget.alreadyPaidMonths.includes(item.billingMonth);
        const startHasPending = itemTarget.pendingMonths.includes(item.billingMonth);
        if (
          itemTarget.allSelectedSettled ||
          itemTarget.allSelectedSettledOrPending ||
          startAlreadyPaid ||
          startHasPending
        ) {
          const nextActionable = getNextActionableDuesMonth(
            profile,
            transactions,
            item.billingMonth
          );
          const periodText =
            item.periodMonths > 1
              ? `${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(itemTarget.endMonth)}`
              : formatMonthLabel(item.billingMonth);
          const statusReason =
            itemTarget.allSelectedSettled || startAlreadyPaid
              ? 'sudah Lunas'
              : 'sudah memiliki pembayaran menunggu verifikasi';
          setFormError(
            `Pembayaran ganda dicegah: Iuran RT bulan ${periodText} ${statusReason}. Silakan sinkronkan Mulai Bulan Tagihan ke ${formatMonthLabel(nextActionable)}.`
          );
          return;
        }
      }
      const parsed = parseNominalInput(item.amount);
      if (!parsed || parsed < 1000) {
        setFormError(
          items.length > 1
            ? `Masukkan nominal minimal Rp 1.000 pada Kategori #${idx + 1} (${getCategoryLabel(item.category)}).`
            : 'Masukkan nominal pembayaran minimal Rp 1.000.'
        );
        return;
      }
    }

    if (splitDuesDraft.paymentMethod !== 'tunai' && !splitDuesDraft.proofImageData) {
      setFormError('Mohon unggah foto bukti pembayaran agar admin dapat memverifikasi.');
      return;
    }

    const totalNominal = items.reduce((sum, item) => sum + parseNominalInput(item.amount), 0);

    const submissionItems = items.map((item, idx) => {
      const itemAmount = parseNominalInput(item.amount);
      const itemIsIuran = isResidentDuesCategory(item.category);
      const trimmedItemNotes = item.notes.trim();
      let itemTitle = `${getCategoryLabel(item.category)} ${formatMonthLabel(item.billingMonth)}`;

      if (itemIsIuran) {
        const itemPreview = previewPaymentPeriodCoverage(
          profile,
          transactions,
          item.billingMonth,
          itemAmount
        );
        const itemTarget = calculatePeriodDuesTarget(
          profile,
          transactions,
          item.billingMonth,
          item.periodMonths
        );
        const coveredCount = itemPreview.coveredCount;
        const effectiveMonths =
          coveredCount > 1 && itemPreview.endMonth ? coveredCount : item.periodMonths;
        const effectiveEndMonth =
          coveredCount > 1 && itemPreview.endMonth ? itemPreview.endMonth : itemTarget.endMonth;
        itemTitle =
          effectiveMonths > 1
            ? `Iuran RT ${effectiveMonths} Bulan (${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(effectiveEndMonth)})`
            : `Iuran RT ${formatMonthLabel(item.billingMonth)}`;
      } else if (item.periodMonths > 1) {
        const endMonth = addMonthsToYearMonth(item.billingMonth, item.periodMonths - 1);
        itemTitle = `${getCategoryLabel(item.category)} ${item.periodMonths} Bulan (${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(endMonth)})`;
      }

      const splitTag =
        items.length > 1
          ? `Pembayaran Pisah ${idx + 1}/${items.length} · Total ${formatRupiah(totalNominal)}`
          : '';
      const itemNotes = splitTag
        ? trimmedItemNotes
          ? `${trimmedItemNotes} (${splitTag})`
          : splitTag
        : trimmedItemNotes;

      return {
        category: item.category,
        title: itemTitle,
        amount: itemAmount,
        billingMonth: item.billingMonth,
        paymentMethod: splitDuesDraft.paymentMethod,
        proofImageData: splitDuesDraft.proofImageData,
        notes: itemNotes,
      };
    });

    setSubmitting(true);
    try {
      if (submissionItems.length === 1) {
        await onSubmitDues(submissionItems[0]);
      } else if (onSubmitDuesBatch) {
        await onSubmitDuesBatch(submissionItems);
      } else {
        for (const entry of submissionItems) {
          await onSubmitDues(entry);
        }
      }
      setFormSuccess(
        isOnline
          ? items.length > 1
            ? `Bukti pembayaran gabungan (${items.length} kategori · total ${formatRupiah(totalNominal)}) berhasil dikirim dan menunggu verifikasi admin RT.`
            : 'Bukti pembayaran berhasil dikirim dan menunggu verifikasi admin RT.'
          : 'Tersimpan di antrean offline. Akan dikirim otomatis saat internet kembali terhubung.'
      );
      setShowDuesForm(false);
      onCloseInitialPaymentModal?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengirim pembayaran.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminEntrySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminSubmitLockRef.current || submitting) return;
    setFormError(null);
    setFormSuccess(null);
    const numAmount = parseNominalInput(adminAmount);

    const resolvedDateCheck = resolveAdminTransactionDateIso();
    if (resolvedDateCheck.error) {
      setFormError(resolvedDateCheck.error);
      adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const customTransactionDateIso = resolvedDateCheck.iso;

    if (adminType === 'transfer') {
      const resolvedFromEndpoint: TransferEndpointId =
        isScopedCoordinator && assignedCoordinatorAccount
          ? assignedCoordinatorAccount
          : transferFrom;
      const resolvedToEndpoint: TransferEndpointId =
        isScopedCoordinator && assignedCoordinatorAccount ? 'keu_rt' : transferTo;
      const fromParsed = parseTransferEndpoint(resolvedFromEndpoint);
      const toParsed = parseTransferEndpoint(resolvedToEndpoint);
      const resolvedFromAccount: TransferAccountId = fromParsed.accountId;
      const resolvedToAccount: TransferAccountId = toParsed.accountId;
      const resolvedFromKind = accountSummaries.allById[resolvedFromAccount]?.meta.kind;
      const resolvedFromChannel: 'tunai' | 'transfer' =
        fromParsed.fixedChannel ??
        (resolvedFromKind === 'receivable' || resolvedFromKind === 'liability'
          ? toParsed.fixedChannel
          : null) ??
        transferPaymentMethod;
      const resolvedToChannel: 'tunai' | 'transfer' =
        toParsed.fixedChannel ?? resolvedFromChannel;
      const isSameAccountChannelTransfer =
        resolvedFromAccount === 'keu_rt' &&
        resolvedToAccount === 'keu_rt' &&
        resolvedFromChannel !== resolvedToChannel;

      const multiDestGroups =
        !adminEditContext &&
        resolvedFromAccount === 'keu_rt' &&
        linkedTransferAccountGroups.length > 1
          ? linkedTransferAccountGroups
          : null;

      if (multiDestGroups) {
        const selfTargetGroup = multiDestGroups.find((g) => g.accountId === resolvedFromAccount);
        if (selfTargetGroup) {
          setFormError(
            `Transaksi kegiatan untuk akun ${selfTargetGroup.label} tidak dapat dipindahbukukan ke akun sumber yang sama.`
          );
          adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const combinedAmount = multiDestGroups.reduce((sum, g) => sum + g.totalAmount, 0);
        if (combinedAmount <= 0) {
          setFormError('Nominal pindah buku tidak valid.');
          adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const multiBalanceCheck = validateSourceAccountBalance({
          transactions,
          sourceAccountId: resolvedFromAccount,
          channel: resolvedFromChannel,
          amount: combinedAmount,
          excludeTxIds: adminEditExcludeIds,
          enforceForDelta: 'negative',
          accountsOverride: financialAccounts,
          activitiesOverride: activities,
        });
        if (!multiBalanceCheck.sufficient) {
          setFormError(
            multiBalanceCheck.errorMessage ||
              'Saldo akun sumber tidak mencukupi untuk total pindah buku ke beberapa akun.'
          );
          adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }

        const trimmedNotes = adminNotes.trim();
        const isAutoNotes = !trimmedNotes || trimmedNotes.startsWith('Pindah buku ');
        const sourceDisplayLabel =
          resolvedFromChannel === 'transfer' ? 'Keu. RT (Bank)' : 'Keu. RT (Tunai)';

        const batchItems = multiDestGroups.map((group) => ({
          fromAccount: resolvedFromAccount,
          toAccount: group.accountId,
          fromChannel: resolvedFromChannel,
          toChannel: resolvedFromChannel,
          amount: group.totalAmount,
          billingMonth: adminMonth,
          title: adminTitle.trim(),
          notes: isAutoNotes
            ? buildLinkedTransferNotes(group.txs)
            : `${trimmedNotes} · ${buildLinkedTransferNotes(group.txs)}`,
          transactionDateIso: customTransactionDateIso,
          sourceTransactionIds: group.txs.map((t) => t.id),
        }));

        adminSubmitLockRef.current = true;
        setSubmitting(true);
        try {
          if (onAdminTransferAccountsBatch) {
            await onAdminTransferAccountsBatch(batchItems);
          } else {
            for (const item of batchItems) {
              await onAdminTransferAccounts(item);
            }
          }
          if (openedFromTransferShortcut) {
            closeAdminEntryModal();
            return;
          }
          const summaryList = multiDestGroups
            .map((g) => `${g.label} (${formatRupiah(g.totalAmount)} · ${g.txs.length} trx)`)
            .join(', ');
          setFormSuccess(
            `${multiDestGroups.length} transaksi pindah buku dari ${sourceDisplayLabel} berhasil dicatat sesuai akun masing-masing: ${summaryList}.`
          );
          setAdminTitle('');
          setAdminAmount('');
          setAdminNotes('');
          setTransferSourceTxIds([]);
          setShowTransferLinker(false);
          setTransferLinkerSearch('');
          setCategoryManuallyEdited(false);
          adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        } catch (err) {
          setFormError(err instanceof Error ? err.message : 'Gagal memproses pindah buku.');
          adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        } finally {
          adminSubmitLockRef.current = false;
          setSubmitting(false);
        }
        return;
      }

      if (linkedTransferMismatchedGroups.length > 0) {
        const mismatchLabels = linkedTransferMismatchedGroups.map((g) => g.label).join(', ');
        setFormError(
          `Tautan transaksi kegiatan milik akun ${mismatchLabels} tidak sesuai dengan Akun Tujuan (${getPaymentMethodLabel(
            resolvedToAccount
          )}). Sesuaikan Akun Tujuan atau lepas tautan transaksi yang berbeda akun.`
        );
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (resolvedFromAccount === resolvedToAccount && !isSameAccountChannelTransfer) {
        setFormError('Akun asal dan akun tujuan pindah buku tidak boleh sama.');
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (!numAmount || numAmount <= 0) {
        setFormError('Masukkan nominal pindah buku yang valid.');
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const submitTransferSpecs = getTransferLegSpecs(
        resolvedFromAccount,
        resolvedToAccount,
        numAmount,
        {
          fromChannel: resolvedFromAccount === 'keu_rt' ? resolvedFromChannel : undefined,
          toChannel: resolvedToAccount === 'keu_rt' ? resolvedToChannel : undefined,
        }
      );
      const submitTransferCheck = validateSourceAccountBalance({
        transactions,
        sourceAccountId: resolvedFromAccount,
        channel: resolvedFromChannel,
        amount: numAmount,
        excludeTxIds: adminEditExcludeIds,
        enforceForDelta: submitTransferSpecs.fromDelta < 0 ? 'negative' : 'none',
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!submitTransferCheck.sufficient) {
        setFormError(
          submitTransferCheck.errorMessage ||
            'Saldo akun sumber tidak mencukupi untuk melakukan pindah buku.'
        );
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const submitDestDebtCheck = validateTransferDestinationBalance({
        transactions,
        destinationAccountId: resolvedToAccount,
        amount: numAmount,
        excludeTxIds: adminEditExcludeIds,
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!submitDestDebtCheck.valid) {
        setFormError(
          submitDestDebtCheck.errorMessage ||
            'Nominal pelunasan melebihi sisa kewajiban pada akun tujuan.'
        );
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const trimmedNotes = adminNotes.trim();
      const sourceDisplayLabel =
        resolvedFromAccount === 'keu_rt'
          ? resolvedFromChannel === 'transfer'
            ? 'Keu. RT (Bank)'
            : 'Keu. RT (Tunai)'
          : getPaymentMethodLabel(resolvedFromAccount);
      const targetDisplayLabel =
        resolvedToAccount === 'keu_rt'
          ? resolvedToChannel === 'transfer'
            ? 'Keu. RT (Bank)'
            : 'Keu. RT (Tunai)'
          : getPaymentMethodLabel(resolvedToAccount);

      adminSubmitLockRef.current = true;
      setSubmitting(true);
      try {
        if (adminEditContext) {
          const resolvedTransferTitle =
            adminTitle.trim() || `Pindah Buku: ${sourceDisplayLabel} → ${targetDisplayLabel}`;
          const transferPayload = {
            type: 'transfer' as TransactionType,
            category: 'pindah_buku' as TransactionCategory,
            title: resolvedTransferTitle,
            amount: numAmount,
            billingMonth: adminMonth,
            paymentMethod: resolvedFromAccount as PaymentMethod,
            notes: trimmedNotes,
            proofImageData: adminEditContext.primaryTx.proofImageData || '',
            status:
              adminEditContext.mode === 'resubmit'
                ? ('approved' as TransactionStatus)
                : adminEditContext.primaryTx.status,
            transactionDateIso: customTransactionDateIso,
            transferFromAccount: resolvedFromAccount,
            transferToAccount: resolvedToAccount,
            transferFromChannel: resolvedFromChannel,
            transferToChannel: resolvedToChannel,
            transferSourceTxIds,
          };
          if (adminEditContext.mode === 'resubmit' && onResubmitTransaction) {
            await onResubmitTransaction(adminEditContext.primaryTx, transferPayload);
          } else if (onUpdateTransaction) {
            await onUpdateTransaction(adminEditContext.primaryTx, transferPayload);
          }
          closeAdminEntryModal();
          return;
        }

        const linkedCount = transferSourceTxIds.length;
        await onAdminTransferAccounts({
          fromAccount: resolvedFromAccount,
          toAccount: resolvedToAccount,
          fromChannel: resolvedFromChannel,
          toChannel: resolvedToChannel,
          amount: numAmount,
          billingMonth: adminMonth,
          title: adminTitle.trim(),
          notes: trimmedNotes,
          transactionDateIso: customTransactionDateIso,
          sourceTransactionIds: linkedCount > 0 ? transferSourceTxIds : undefined,
        });
        if (openedFromTransferShortcut) {
          closeAdminEntryModal();
          return;
        }
        setFormSuccess(
          `Pindah buku ${sourceDisplayLabel} → ${targetDisplayLabel} sebesar ${formatRupiah(
            numAmount
          )} berhasil dicatat${
            linkedCount > 0 ? ` (${linkedCount} transaksi kegiatan ditautkan)` : ''
          }.`
        );
        setAdminTitle('');
        setAdminAmount('');
        setAdminNotes('');
        setTransferSourceTxIds([]);
        setShowTransferLinker(false);
        setTransferLinkerSearch('');
        setCategoryManuallyEdited(false);
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Gagal memproses pindah buku.');
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } finally {
        adminSubmitLockRef.current = false;
        setSubmitting(false);
      }
      return;
    }

    if (isExpenseTransferOnlyKas && adminType === 'income') {
      setFormError('Jabatan Anda hanya memiliki akses khusus Pengeluaran dan Pindah Buku.');
      adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const effectiveAdminResident = adminType === 'income' ? selectedAdminResident : null;
    const fallbackEditPrimary = adminEditContext?.primaryTx || null;
    const hasEditResidentFallback = Boolean(
      adminEditContext && (fallbackEditPrimary?.residentUid || fallbackEditPrimary?.residentName)
    );

    if (adminType === 'income') {
      const items = adminSplitDraft.items;
      if (items.length === 0) {
        setFormError('Tambahkan minimal 1 kategori pembayaran.');
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const hasIuranItem = items.some((it) => isResidentDuesCategory(it.category));
      if (hasIuranItem && !effectiveAdminResident && !hasEditResidentFallback) {
        setFormError('Pilih Nama Warga dari database terlebih dahulu untuk transaksi Iuran RT.');
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      for (let idx = 0; idx < items.length; idx += 1) {
        const item = items[idx];
        if (!adminEditContext && isResidentDuesCategory(item.category) && effectiveAdminResident) {
          const itemTarget = calculatePeriodDuesTarget(
            effectiveAdminResident,
            adminEditBaseTransactions,
            item.billingMonth,
            item.periodMonths
          );
          const startAlreadyPaid = itemTarget.alreadyPaidMonths.includes(item.billingMonth);
          const startHasPending = itemTarget.pendingMonths.includes(item.billingMonth);
          if (
            itemTarget.allSelectedSettled ||
            itemTarget.allSelectedSettledOrPending ||
            startAlreadyPaid ||
            startHasPending
          ) {
            const nextActionable = getNextActionableDuesMonth(
              effectiveAdminResident,
              adminEditBaseTransactions,
              item.billingMonth
            );
            const periodText =
              item.periodMonths > 1
                ? `${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(itemTarget.endMonth)}`
                : formatMonthLabel(item.billingMonth);
            const statusReason =
              itemTarget.allSelectedSettled || startAlreadyPaid
                ? 'sudah Lunas'
                : `sudah memiliki pembayaran menunggu verifikasi (${formatRupiah(itemTarget.pendingCoveredAmount)})`;
            setFormError(
              `Pembayaran ganda dicegah: Iuran RT ${effectiveAdminResident.displayName} untuk ${periodText} ${statusReason}. Sinkronkan Mulai Bulan Tagihan ke ${formatMonthLabel(nextActionable)}.`
            );
            adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
        }
        const parsed = parseNominalInput(item.amount);
        if (!parsed || parsed <= 0) {
          setFormError(
            items.length > 1
              ? `Masukkan nominal transaksi yang valid pada Kategori #${idx + 1} (${getCategoryLabel(item.category)}).`
              : 'Masukkan nominal transaksi yang valid.'
          );
          adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
      }

      const resolvedSplitResidentUid =
        effectiveAdminResident?.uid || (hasEditResidentFallback ? fallbackEditPrimary?.residentUid || '' : '');
      const resolvedSplitResidentName =
        effectiveAdminResident?.displayName ||
        (hasEditResidentFallback ? fallbackEditPrimary?.residentName || '' : '');
      const resolvedSplitHouseBlock =
        effectiveAdminResident?.houseBlock ||
        (hasEditResidentFallback ? fallbackEditPrimary?.houseBlock || '' : '');

      const totalNominal = items.reduce((sum, item) => sum + parseNominalInput(item.amount), 0);

      const submissionItems = items.map((item, idx) => {
        const itemAmount = parseNominalInput(item.amount);
        const itemIsIuran = isResidentDuesCategory(item.category);
        const trimmedItemNotes = item.notes.trim();
        const nameSuffix = resolvedSplitResidentName ? ` · ${resolvedSplitResidentName}` : '';
        let itemTitle = `${getCategoryLabel(item.category)} ${formatMonthLabel(item.billingMonth)}${nameSuffix}`;

        if (items.length === 1 && adminTitle.trim()) {
          itemTitle = adminTitle.trim();
        } else if (itemIsIuran && effectiveAdminResident) {
          const itemPreview = previewPaymentPeriodCoverage(
            effectiveAdminResident,
            adminEditBaseTransactions,
            item.billingMonth,
            itemAmount
          );
          const itemTarget = calculatePeriodDuesTarget(
            effectiveAdminResident,
            adminEditBaseTransactions,
            item.billingMonth,
            item.periodMonths
          );
          const coveredCount = itemPreview.coveredCount;
          const effectiveMonths =
            coveredCount > 1 && itemPreview.endMonth ? coveredCount : item.periodMonths;
          const effectiveEndMonth =
            coveredCount > 1 && itemPreview.endMonth ? itemPreview.endMonth : itemTarget.endMonth;
          const periodLabel =
            effectiveMonths > 1
              ? `Iuran RT ${effectiveMonths} Bulan (${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(effectiveEndMonth)})`
              : `Iuran RT ${formatMonthLabel(item.billingMonth)}`;
          itemTitle = `${periodLabel}${nameSuffix}`;
        } else if (item.periodMonths > 1) {
          const endMonth = addMonthsToYearMonth(item.billingMonth, item.periodMonths - 1);
          itemTitle = `${getCategoryLabel(item.category)} ${item.periodMonths} Bulan (${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(endMonth)})${nameSuffix}`;
        }

        const splitTag =
          items.length > 1
            ? `Pembayaran Pisah ${idx + 1}/${items.length} · Total ${formatRupiah(totalNominal)}`
            : '';
        const itemNotes = splitTag
          ? trimmedItemNotes
            ? `${trimmedItemNotes} (${splitTag})`
            : splitTag
          : trimmedItemNotes;
        const residentFamStatus = effectiveAdminResident
          ? getResidentFamilyStatusForMonth(
              effectiveAdminResident,
              item.billingMonth,
              adminEditBaseTransactions
            )
          : fallbackEditPrimary?.familyStatus;

        return {
          existingTxId: item.existingTxId,
          type: 'income' as const,
          category: item.category,
          title: itemTitle,
          amount: itemAmount,
          billingMonth: item.billingMonth,
          paymentMethod: adminMethod,
          proofImageData: adminSplitDraft.proofImageData,
          notes: itemNotes,
          residentUid: resolvedSplitResidentUid || undefined,
          residentName: resolvedSplitResidentName || undefined,
          houseBlock: resolvedSplitHouseBlock || undefined,
          familyStatus: residentFamStatus,
          periodMonths: itemIsIuran ? item.periodMonths : undefined,
          transactionDateIso: customTransactionDateIso,
        };
      });

      setSubmitting(true);
      try {
        if (adminEditContext) {
          const wasSplitGroup = Boolean(
            adminEditContext.splitGroupTxs && adminEditContext.splitGroupTxs.length > 1
          );
          if (!wasSplitGroup && submissionItems.length === 1) {
            const single = submissionItems[0];
            const editPayload = {
              type: 'income' as TransactionType,
              category: single.category,
              title: single.title,
              amount: single.amount,
              billingMonth: single.billingMonth,
              paymentMethod: single.paymentMethod,
              notes: single.notes,
              proofImageData: single.proofImageData || '',
              status:
                adminEditContext.mode === 'resubmit'
                  ? canRecordIncomeOrVerify
                    ? ('approved' as TransactionStatus)
                    : ('pending' as TransactionStatus)
                  : adminEditContext.primaryTx.status,
              transactionDateIso: customTransactionDateIso,
              residentUid: single.residentUid || adminEditContext.primaryTx.residentUid,
              residentName: single.residentName || adminEditContext.primaryTx.residentName,
              houseBlock: single.houseBlock || adminEditContext.primaryTx.houseBlock,
              familyStatus: single.familyStatus,
            };
            if (adminEditContext.mode === 'resubmit' && onResubmitTransaction) {
              await onResubmitTransaction(adminEditContext.primaryTx, editPayload);
            } else if (onUpdateTransaction) {
              await onUpdateTransaction(adminEditContext.primaryTx, editPayload);
            }
          } else if (adminEditContext.mode === 'edit' && onUpdateAdminSplitGroup) {
            await onUpdateAdminSplitGroup(
              adminEditContext.splitGroupTxs && adminEditContext.splitGroupTxs.length > 0
                ? adminEditContext.splitGroupTxs
                : [adminEditContext.primaryTx],
              submissionItems
            );
          } else if (onAdminCreateTransactionBatch) {
            await onAdminCreateTransactionBatch(submissionItems);
          } else {
            for (const entry of submissionItems) {
              await onAdminCreateTransaction(entry);
            }
          }
          closeAdminEntryModal();
          return;
        }

        if (submissionItems.length === 1) {
          await onAdminCreateTransaction(submissionItems[0]);
        } else if (onAdminCreateTransactionBatch) {
          await onAdminCreateTransactionBatch(submissionItems);
        } else {
          for (const entry of submissionItems) {
            await onAdminCreateTransaction(entry);
          }
        }
        const accLabel = getPaymentMethodLabel(adminMethod);
        const residentSuffix = resolvedSplitResidentName ? ` (${resolvedSplitResidentName})` : '';
        setFormSuccess(
          items.length > 1
            ? `Penerimaan Gabungan (${items.length} kategori${resolvedSplitResidentName ? ` · ${resolvedSplitResidentName}` : ''}) via ${accLabel} sebesar ${formatRupiah(totalNominal)} berhasil dicatat.`
            : `Penerimaan ${getCategoryLabel(submissionItems[0].category)}${residentSuffix} via ${accLabel} sebesar ${formatRupiah(totalNominal)} berhasil dicatat.`
        );
        setAdminResidentUid('');
        setIncludeNonParticipantResidents(false);
        setAdminTitle('');
        setTitleManuallyEdited(false);
        setAdminAmount('');
        setAdminNotes('');
        resetAdminSplitDraft(null, items[0]?.billingMonth || getCurrentYearMonth());
        setCategoryManuallyEdited(false);
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const resolvedTitle = adminTitle.trim();
    if (!resolvedTitle) {
      setFormError('Masukkan keterangan transaksi.');
      adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!numAmount || numAmount <= 0) {
      setFormError('Masukkan nominal transaksi yang valid.');
      adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    try {
      const isValidCoordinatorExpense =
        !isCoordinatorExpenseRestricted ||
        effectiveAdminExpenseCategoryGroups.some((g) =>
          g.items.some((item) => item.id === adminCategory)
        );
      if (!isValidCoordinatorExpense) {
        setFormError('Koordinator hanya dapat memilih kategori pengeluaran KEGIATAN.');
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        setSubmitting(false);
        return;
      }
      const effectiveCategory: TransactionCategory = adminCategory;
      const isCoordinatorExpense = isScopedCoordinator && Boolean(assignedCoordinatorAccount);
      const trimmedAdminNotes = adminNotes.trim();
      const resolvedExpenseAccount: TransferAccountId =
        isCoordinatorExpense && assignedCoordinatorAccount
          ? assignedCoordinatorAccount
          : expenseSourceAccount;
      const submitExpenseCheck = validateSourceAccountBalance({
        transactions,
        sourceAccountId: resolvedExpenseAccount,
        channel: expensePaymentMethod,
        amount: numAmount,
        excludeTxIds: adminEditExcludeIds,
        accountsOverride: financialAccounts,
        activitiesOverride: activities,
      });
      if (!submitExpenseCheck.sufficient) {
        setFormError(
          submitExpenseCheck.errorMessage ||
            'Saldo akun sumber tidak mencukupi untuk melakukan transaksi pengeluaran.'
        );
        adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        setSubmitting(false);
        return;
      }
      const expenseMethodTag = `Metode: ${
        expensePaymentMethod === 'transfer' ? 'Transfer' : 'Tunai'
      }`;
      let effectiveSubmitMethod: PaymentMethod;
      let effectiveSubmitNotes: string;
      if (resolvedExpenseAccount === 'keu_rt') {
        effectiveSubmitMethod = expensePaymentMethod === 'transfer' ? 'transfer' : 'tunai';
        effectiveSubmitNotes = trimmedAdminNotes;
      } else {
        effectiveSubmitMethod = resolvedExpenseAccount;
        effectiveSubmitNotes = trimmedAdminNotes
          ? `${trimmedAdminNotes} (${expenseMethodTag})`
          : expenseMethodTag;
      }

      if (adminEditContext) {
        const editPayload = {
          type: 'expense' as TransactionType,
          category: effectiveCategory,
          title: resolvedTitle,
          amount: numAmount,
          billingMonth: adminMonth,
          paymentMethod: effectiveSubmitMethod,
          notes: effectiveSubmitNotes,
          proofImageData: adminProofImageData,
          status:
            adminEditContext.mode === 'resubmit'
              ? ('approved' as TransactionStatus)
              : adminEditContext.primaryTx.status,
          transactionDateIso: customTransactionDateIso,
        };
        if (adminEditContext.mode === 'resubmit' && onResubmitTransaction) {
          await onResubmitTransaction(adminEditContext.primaryTx, editPayload);
        } else if (onUpdateTransaction) {
          await onUpdateTransaction(adminEditContext.primaryTx, editPayload);
        }
        closeAdminEntryModal();
        return;
      }

      await onAdminCreateTransaction({
        type: 'expense',
        category: effectiveCategory,
        title: resolvedTitle,
        amount: numAmount,
        billingMonth: adminMonth,
        paymentMethod: effectiveSubmitMethod,
        proofImageData: adminProofImageData || undefined,
        notes: effectiveSubmitNotes,
        transactionDateIso: customTransactionDateIso,
      });
      const accLabel = getPaymentMethodLabel(effectiveSubmitMethod);
      setFormSuccess(
        `Pengeluaran akun ${accLabel} sebesar ${formatRupiah(numAmount)} berhasil dicatat.`
      );
      setAdminResidentUid('');
      setAdminTitle('');
      setTitleManuallyEdited(false);
      setAdminAmount('');
      setAdminNotes('');
      setAdminProofImageData('');
      setCategoryManuallyEdited(false);
      adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
      adminFormScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-6">
      {/* Header & Action Buttons */}
      <div className="sticky top-12 sm:top-14 lg:top-16 z-20 -mx-3 sm:-mx-6 px-3 sm:px-6 py-2 sm:py-3 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 print:static print:border-0 print:bg-transparent">
        <div>
          <h1 className="text-base sm:text-2xl font-extrabold tracking-tight leading-tight text-slate-900 dark:text-slate-100">
            Kas Warga & Verifikasi Iuran
          </h1>
          <p className="text-[11px] sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5 sm:mt-1 leading-snug">
            Unggah bukti transfer untuk verifikasi real-time · Transaksi transparan
          </p>
        </div>

        <div
          className={
            canManageKas && !isDuesExemptSelf
              ? 'grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto'
              : 'flex items-center gap-2 sm:gap-3 w-full sm:w-auto'
          }
        >
          {!isDuesExemptSelf && (
            <button
              type="button"
              onClick={() =>
                triggerActionClick('bayar', () => {
                  setFormError(null);
                  const nextTarget = calculatePeriodDuesTarget(profile, transactions, defaultStartMonth, 1);
                  resetAllDuesDrafts(defaultStartMonth, nextTarget.totalAmount);
                  setAdminEditContext(null);
                  setShowDuesForm(true);
                  setShowAdminEntryForm(false);
                })
              }
              className={`w-full sm:w-auto min-h-[42px] sm:min-h-[48px] px-3 sm:px-4 rounded-xl border font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap cursor-pointer touch-manipulation select-none active:scale-[0.98] ${
                clickedAction === 'bayar' || showDuesForm
                  ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Bayar Iuran</span>
            </button>
          )}

          {canManageKas && (
            <button
              type="button"
              onClick={() =>
                triggerActionClick('catat', () => {
                  setFormError(null);
                  setFormSuccess(null);
                  setCategoryManuallyEdited(false);
                  setAccountManuallyEdited(false);
                  setAdminEditContext(null);
                  if (!showAdminEntryForm) {
                    setAdminType('expense');
                    setAdminMethod('tunai');
                    setExpenseSourceAccount(
                      isScopedCoordinator && assignedCoordinatorAccount
                        ? assignedCoordinatorAccount
                        : 'keu_rt'
                    );
                    setExpensePaymentMethod('tunai');
                    setAdminCategory(
                      isCoordinatorExpenseRestricted
                        ? effectiveAdminExpenseCategoryGroups[0]?.items[0]?.id ||
                            'kegiatan_biaya_pelaksanaan'
                        : 'biaya_operasional'
                    );
                    if (isCoordinatorExpenseRestricted) {
                      setAccountManuallyEdited(true);
                    }
                    setAdminResidentUid('');
                    setIncludeNonParticipantResidents(false);
                    setAdminMonth(getCurrentYearMonth());
                    setAdminAmount('');
                    setAdminTitle('');
                    setAdminNotes('');
                    setAdminProofImageData('');
                    resetAdminSplitDraft(null, getCurrentYearMonth());
                    setTitleManuallyEdited(false);
                    const now = new Date();
                    setAdminTxDateText(formatDateDdMmmYy(now));
                    setAdminTxTimeText(formatTime24h(now));
                    setAdminTxDateTimeCustom(false);
                  }
                  setShowAdminEntryForm((v) => !v);
                  setShowDuesForm(false);
                })
              }
              className={`w-full sm:w-auto min-h-[42px] sm:min-h-[48px] px-3 sm:px-4 rounded-xl border font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap cursor-pointer touch-manipulation select-none active:scale-[0.98] ${
                clickedAction === 'catat' || showAdminEntryForm
                  ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Catat Transaksi</span>
            </button>
          )}
        </div>
      </div>

      {formSuccess && (
        <div className="rounded-xl sm:rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 sm:p-4 text-xs sm:text-sm font-medium text-emerald-900 dark:text-emerald-200">
          {formSuccess}
        </div>
      )}

      {/* Family Tariff & Current Month Payment Status Banner */}
      <div className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-4">
        {isDuesExemptSelf ? (
          <div className="space-y-0.5 sm:space-y-1">
            <p className="text-[11px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-400 leading-snug">
              {isNonParticipantStatus(profile.residentStatus) && !assignedCoordinatorAccount
                ? 'Status Hunian · Non-Partisipan Iuran'
                : 'Akun Panitia / Koordinator · Non-Partisipan Iuran'}
            </p>
            <p className="text-[13px] sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
              Tidak Memiliki Kewajiban Membayar Iuran RT
            </p>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
              {isNonParticipantStatus(profile.residentStatus) && !assignedCoordinatorAccount
                ? 'Status hunian Anda ditetapkan sebagai Non-Partisipan oleh Admin sehingga tidak dihitung sebagai partisipan KK dan tidak memiliki kewajiban membayar iuran bulanan RT.'
                : 'Akun jabatan ini tidak dihitung sebagai partisipan KK dan dikhususkan untuk pencatatan pengeluaran serta pindah buku.'}
            </p>
          </div>
        ) : (
          <div className="space-y-0.5 sm:space-y-1">
            <p className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 leading-snug">
              Status Keluarga: {FAMILY_STATUS_LABELS[myFamilyStatus]} · Tarif Wajib{' '}
              <span className="font-mono-num text-slate-700 dark:text-slate-200">
                {formatRupiah(myRequiredTariff)}/bulan
              </span>
            </p>
            {(profile.familyStatus || 'umum') !== myFamilyStatus && (
              <p className="text-[11px] sm:text-xs font-medium text-amber-700 dark:text-amber-400 leading-snug">
                Perubahan ke {FAMILY_STATUS_LABELS[profile.familyStatus || 'umum']} berlaku mulai bulan berikutnya; iuran {formatMonthLabel(currentMonth)} tetap terkunci.
              </p>
            )}
            <p className="text-[13px] sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
              {myDuesSummary.status === 'lunas'
                ? myPaidCoverage.streakMonthsCount > 1
                  ? `Iuran ${formatMonthLabel(currentMonth)}: Lunas  ${myPaidCoverage.streakMonthsCount} Bulan Terbayar`
                  : `Iuran ${formatMonthLabel(currentMonth)}: Lunas`
                : myDuesSummary.status === 'kurang_bayar'
                ? `Iuran ${formatMonthLabel(currentMonth)}: Kurang Bayar (${formatRupiah(myDuesSummary.shortfall)})`
                : myDuesSummary.status === 'menunggu'
                ? `Iuran ${formatMonthLabel(currentMonth)}: Menunggu Verifikasi (${formatRupiah(myDuesSummary.pendingPaid)})`
                : `Iuran ${formatMonthLabel(currentMonth)}: Belum Bayar (${formatRupiah(myRequiredTariff)})`}
            </p>
            {myDuesSummary.status === 'lunas' && myPaidCoverage.streakStartMonth && myPaidCoverage.streakEndMonth && (
              <p className="text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-400 leading-snug">
                Periode terbayar: {formatMonthLabel(myPaidCoverage.streakStartMonth)}
                {myPaidCoverage.streakEndMonth !== myPaidCoverage.streakStartMonth
                  ? ` – ${formatMonthLabel(myPaidCoverage.streakEndMonth)}`
                  : ''}{' '}
                ({myPaidCoverage.remainingMonthsFromRef} bulan mulai bulan ini
                {myPaidCoverage.totalPaidMonths > myPaidCoverage.streakMonthsCount
                  ? ` · total ${myPaidCoverage.totalPaidMonths} bulan terbayar`
                  : ''}
                )
              </p>
            )}
            {myDuesSummary.carryOverFromPrev > 0 && (
              <p className="text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-400 leading-snug">
                Termasuk saldo lebih bulan sebelumnya: {formatRupiah(myDuesSummary.carryOverFromPrev)}
              </p>
            )}
            {myDuesSummary.status === 'lunas' && myPaidCoverage.partialCarryOverForNext > 0 && (
              <p className="text-[11px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-400 leading-snug">
                Sisa saldo {formatRupiah(myPaidCoverage.partialCarryOverForNext)} otomatis menjadi saldo {formatMonthLabel(myPaidCoverage.nextUnpaidMonth)}
              </p>
            )}
          </div>
        )}

        {!isDuesExemptSelf && myDuesSummary.status === 'kurang_bayar' && (
          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
            <button
              type="button"
              onClick={() => {
                resetAllDuesDrafts(
                  currentMonth,
                  myDuesSummary.shortfall > 0 ? myDuesSummary.shortfall : myRequiredTariff
                );
                setShowDuesForm(true);
                setShowAdminEntryForm(false);
              }}
              className="min-h-[38px] sm:min-h-[44px] px-3.5 sm:px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Lunasi Kekurangan ({formatRupiah(myDuesSummary.shortfall)})
            </button>
          </div>
        )}
      </div>

      {/* Akun Keuangan: Koordinator hanya melihat akun kegiatannya sendiri; Pengurus RT melihat semua akun */}
      {isPengurus && isScopedCoordinator && assignedCoordinatorAccount && (() => {
        const coord = accountSummaries.coordinatorById[assignedCoordinatorAccount];
        const coordMeta = getCoordinatorActivityMeta(assignedCoordinatorAccount);
        if (!coord || !coordMeta) return null;
        return (
          <section
            aria-label={`Akun Keuangan ${coordMeta.accountLabel}`}
            className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/70 p-3 sm:p-5 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  Akun Keuangan · {coordMeta.accountLabel}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  Kewenangan khusus {coordMeta.koordLabel} untuk kegiatan <strong>{coordMeta.activityName}</strong>
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-[10.5px] sm:text-xs font-semibold text-indigo-800 dark:text-indigo-300 font-mono-num tabular-nums self-start sm:self-auto">
                Saldo: {formatRupiah(coord.balance)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
              <div className="rounded-2xl border border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/25 p-3.5 flex flex-col justify-between gap-2.5">
                <button
                  type="button"
                  onClick={focusTransactionsList}
                  className="w-full text-left space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-400">
                        <Users className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {coord.meta.label}
                      </span>
                    </div>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 shrink-0">
                      {coord.txCount} trx
                    </span>
                  </div>

                  <div>
                    <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                      {coord.meta.balanceLabel}
                    </p>
                    <p
                      className={`font-mono-num text-base sm:text-lg font-extrabold tabular-nums leading-tight mt-0.5 ${
                        coord.balance < 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatRupiah(coord.balance)}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-indigo-200/70 dark:border-indigo-800/70 text-[10px] leading-tight">
                    <div className="min-w-0">
                      <p className="text-slate-500 dark:text-slate-400 truncate">
                        {coord.meta.incomeLabel}
                      </p>
                      <p className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400 tabular-nums truncate">
                        +{formatRupiah(coord.income)}
                      </p>
                    </div>
                    <div className="min-w-0 text-right">
                      <p className="text-slate-500 dark:text-slate-400 truncate">
                        {coord.meta.expenseLabel}
                      </p>
                      <p className="font-mono-num font-bold text-red-600 dark:text-red-400 tabular-nums truncate">
                        -{formatRupiah(coord.expense)}
                      </p>
                    </div>
                  </div>
                </button>

                {canEditOpeningBalance && (
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => openOpeningBalanceModal(coord.meta.id)}
                      title={
                        coord.openingBalance > 0
                          ? `Saldo awal saat ini: ${formatRupiah(coord.openingBalance)}`
                          : `Masukkan saldo awal ${coord.meta.label}`
                      }
                      className="w-full min-h-[34px] px-2.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-indigo-700 dark:hover:bg-indigo-700 hover:border-indigo-700 dark:hover:border-indigo-700 hover:text-white dark:hover:text-white active:bg-indigo-700 active:text-white text-[10.5px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                    >
                      <Pencil className="w-3 h-3 shrink-0" />
                      <span>Edit Saldo Awal</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {isPengurus && !isScopedCoordinator && (
        <section
          aria-label="Akun Keuangan RT"
          className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-5 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-[13px] sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Akun Keuangan RT ({accountSummaries.accounts.length} Akun)
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                Ketuk kartu akun untuk menyaring riwayat mutasi. Tambah/hapus akun melalui menu Pengaturan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10.5px] sm:text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 font-semibold text-emerald-800 dark:text-emerald-300 font-mono-num tabular-nums">
                Kas RT: {formatRupiah(accountSummaries.liquidCashTotal)}
              </span>
              {accountSummaries.totalReceivable !== 0 && (
                <>
                  <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 font-semibold text-sky-800 dark:text-sky-300 font-mono-num tabular-nums">
                    Piutang RT: {formatRupiah(accountSummaries.totalReceivable)}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 font-bold text-teal-800 dark:text-teal-300 font-mono-num tabular-nums">
                    Total Aset RT: {formatRupiah(accountSummaries.totalAssets)}
                  </span>
                </>
              )}
              {accountSummaries.totalLiability !== 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 font-semibold text-amber-800 dark:text-amber-300 font-mono-num tabular-nums">
                  Hutang RT: {formatRupiah(accountSummaries.totalLiability)}
                </span>
              )}
              {accountSummaries.totalCoordinatorBalance !== 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 font-semibold text-indigo-800 dark:text-indigo-300 font-mono-num tabular-nums">
                  Dana Kegiatan: {formatRupiah(accountSummaries.totalCoordinatorBalance)}
                </span>
              )}
              {filterAccount !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFilterAccount('all')}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 text-white font-semibold cursor-pointer hover:opacity-90"
                >
                  Semua Akun
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
            {accountSummaries.accounts.map((acc) => {
              const isSelected = filterAccount === acc.meta.id;
              const isLiabilityOrCredit =
                acc.meta.kind === 'liability' || acc.meta.kind === 'credit';
              const isReceivable = acc.meta.kind === 'receivable';
              return (
                <div
                  key={acc.meta.id}
                  className={`rounded-2xl border p-3 flex flex-col justify-between gap-2.5 transition-all ${
                    isSelected
                      ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/30 ring-1 ring-emerald-500/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectAccountCard(acc.meta.id)}
                    className="w-full text-left space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            acc.meta.kind === 'asset'
                              ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400'
                              : isReceivable
                              ? 'bg-sky-100 dark:bg-sky-950/80 text-sky-700 dark:text-sky-400'
                              : 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {renderAccountIcon(acc.meta.id, 'w-3.5 h-3.5')}
                        </span>
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                          {acc.meta.label}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                        {acc.txCount} trx
                      </span>
                    </div>

                    <div>
                      <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                        {acc.meta.balanceLabel}
                      </p>
                      <p
                        className={`font-mono-num text-sm sm:text-base font-extrabold tabular-nums leading-tight mt-0.5 ${
                          isLiabilityOrCredit && acc.balance > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : acc.balance < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {formatRupiah(acc.balance)}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800 text-[10px] leading-tight">
                      {isReceivable ? (
                        <>
                          <div className="min-w-0">
                            <p className="text-slate-500 dark:text-slate-400 truncate">
                              {acc.meta.expenseLabel}
                            </p>
                            <p className="font-mono-num font-bold text-sky-700 dark:text-sky-400 tabular-nums truncate">
                              {formatRupiah(acc.expense)}
                            </p>
                          </div>
                          <div className="min-w-0 text-right">
                            <p className="text-slate-500 dark:text-slate-400 truncate">
                              {acc.meta.incomeLabel}
                            </p>
                            <p className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400 tabular-nums truncate">
                              {formatRupiah(acc.income)}
                            </p>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="min-w-0">
                            <p className="text-slate-500 dark:text-slate-400 truncate">
                              {acc.meta.incomeLabel}
                            </p>
                            <p className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400 tabular-nums truncate">
                              +{formatRupiah(acc.income)}
                            </p>
                          </div>
                          <div className="min-w-0 text-right">
                            <p className="text-slate-500 dark:text-slate-400 truncate">
                              {acc.meta.expenseLabel}
                            </p>
                            <p className="font-mono-num font-bold text-red-600 dark:text-red-400 tabular-nums truncate">
                              -{formatRupiah(acc.expense)}
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  </button>

                  {((isReceivable || acc.meta.kind === 'liability') && canRecordIncomeOrVerify) ||
                  canEditOpeningBalance ? (
                    <div className="pt-0.5 flex flex-wrap items-center gap-1.5">
                      {isReceivable && canRecordIncomeOrVerify && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              openTransferModal(
                                keuRtBreakdown.transferBalance > 0 ||
                                  keuRtBreakdown.tunaiBalance <= 0
                                  ? 'keu_rt_bank'
                                  : 'keu_rt_tunai',
                                acc.meta.id
                              )
                            }
                            title={`Salurkan pinjaman dari Keu. RT ke ${acc.meta.label}`}
                            className="flex-1 min-h-[34px] px-2.5 rounded-lg border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 hover:bg-sky-600 hover:border-sky-600 hover:text-white dark:hover:bg-sky-600 dark:hover:text-white text-[10.5px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                          >
                            <ArrowLeftRight className="w-3 h-3 shrink-0" />
                            <span>Pinjamkan</span>
                          </button>
                          {acc.balance > 0 && (
                            <button
                              type="button"
                              onClick={() => openTransferModal(acc.meta.id, 'keu_rt_bank')}
                              title={`Catat pengembalian / pelunasan dari ${acc.meta.label} ke Keu. RT`}
                              className="flex-1 min-h-[34px] px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-700 hover:border-emerald-700 hover:text-white dark:hover:bg-emerald-700 dark:hover:text-white text-[10.5px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                            >
                              <ArrowDownLeft className="w-3 h-3 shrink-0" />
                              <span>Pelunasan</span>
                            </button>
                          )}
                        </>
                      )}
                      {acc.meta.kind === 'liability' && canRecordIncomeOrVerify && (
                        <>
                          <button
                            type="button"
                            onClick={() => openAccountEntry(acc.meta.id, 'expense')}
                            title="Catat pengeluaran baru yang ditalangi pihak ke-3 (tanpa masuk kas Keu. RT)"
                            className="flex-1 min-h-[34px] px-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 hover:bg-amber-600 hover:border-amber-600 hover:text-white dark:hover:bg-amber-600 dark:hover:text-white text-[10.5px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                          >
                            <Plus className="w-3 h-3 shrink-0" />
                            <span>Hutang / Talangan</span>
                          </button>
                          {acc.balance > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                openTransferModal(
                                  keuRtBreakdown.transferBalance > 0 ||
                                    keuRtBreakdown.tunaiBalance <= 0
                                    ? 'keu_rt_bank'
                                    : 'keu_rt_tunai',
                                  acc.meta.id
                                )
                              }
                              title={`Catat pelunasan hutang dari Keu. RT ke ${acc.meta.label}`}
                              className="flex-1 min-h-[34px] px-2.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-700 hover:border-emerald-700 hover:text-white dark:hover:bg-emerald-700 dark:hover:text-white text-[10.5px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                            >
                              <ArrowUpRight className="w-3 h-3 shrink-0" />
                              <span>Bayar Hutang</span>
                            </button>
                          )}
                        </>
                      )}
                      {canEditOpeningBalance && (
                        <button
                          type="button"
                          onClick={() => openOpeningBalanceModal(acc.meta.id)}
                          title={
                            acc.openingBalance > 0
                              ? `Saldo awal saat ini: ${formatRupiah(acc.openingBalance)}`
                              : `Masukkan saldo awal ${acc.meta.label}`
                          }
                          className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 active:text-white text-[10.5px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                        >
                          <Pencil className="w-3 h-3 shrink-0" />
                          <span>Edit Saldo Awal</span>
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* Akun Keuangan Kegiatan Dinamis */}
          {accountSummaries.coordinatorAccounts.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
                    Akun Keuangan Kegiatan ({accountSummaries.coordinatorAccounts.length})
                  </h3>
                  <p className="text-[10.5px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
                    Otomatis dibuat saat menambahkan Kegiatan baru di menu Pengaturan
                  </p>
                </div>
                <span className="text-[10.5px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-400 font-mono-num tabular-nums">
                  Total Saldo: {formatRupiah(accountSummaries.totalCoordinatorBalance)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                {accountSummaries.coordinatorAccounts.map((coord) => {
                  const isSelected = filterAccount === coord.meta.id;
                  return (
                    <div
                      key={coord.meta.id}
                      className={`rounded-2xl border p-3 flex flex-col justify-between gap-2.5 transition-all ${
                        isSelected
                          ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30 ring-1 ring-indigo-500/40'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectAccountCard(coord.meta.id)}
                        className="w-full text-left space-y-1.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-400">
                              <Users className="w-3.5 h-3.5" />
                            </span>
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {coord.meta.label}
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                            {coord.txCount} trx
                          </span>
                        </div>

                        <div>
                          <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                            {coord.meta.balanceLabel}
                          </p>
                          <p
                            className={`font-mono-num text-sm sm:text-base font-extrabold tabular-nums leading-tight mt-0.5 ${
                              coord.balance < 0
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {formatRupiah(coord.balance)}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-200/70 dark:border-slate-800 text-[10px] leading-tight">
                          <div className="min-w-0">
                            <p className="text-slate-500 dark:text-slate-400 truncate">
                              {coord.meta.incomeLabel}
                            </p>
                            <p className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400 tabular-nums truncate">
                              +{formatRupiah(coord.income)}
                            </p>
                          </div>
                          <div className="min-w-0 text-right">
                            <p className="text-slate-500 dark:text-slate-400 truncate">
                              {coord.meta.expenseLabel}
                            </p>
                            <p className="font-mono-num font-bold text-red-600 dark:text-red-400 tabular-nums truncate">
                              -{formatRupiah(coord.expense)}
                            </p>
                          </div>
                        </div>
                      </button>

                      {canEditOpeningBalance && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => openOpeningBalanceModal(coord.meta.id)}
                            title={
                              coord.openingBalance > 0
                                ? `Saldo awal saat ini: ${formatRupiah(coord.openingBalance)}`
                                : `Masukkan saldo awal ${coord.meta.label}`
                            }
                            className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 active:text-white text-[10.5px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation whitespace-nowrap"
                          >
                            <Pencil className="w-3 h-3 shrink-0" />
                            <span>Edit Saldo Awal</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Resident Dues Submission Popup Modal */}
      {showDuesForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pembayaran"
          onClick={() => {
            if (!submitting) {
              setShowDuesForm(false);
              onCloseInitialPaymentModal?.();
            }
          }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden touch-auto"
          >
            <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4" />
                </div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                  Pembayaran
                </h2>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setShowDuesForm(false);
                  onCloseInitialPaymentModal?.();
                }}
                aria-label="Tutup formulir pembayaran"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleDuesSubmit(e)}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              {/* Frozen Ringkasan Periode & Total Pembayaran (Tunggal / Gabungan) */}
              <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                {(() => {
                  const firstItem = splitDuesDraft.items[0];
                  const isSingleItem = splitDuesDraft.items.length === 1 && firstItem;
                  const firstIsIuran = isSingleItem && isResidentDuesCategory(firstItem.category);
                  const firstTarget = firstIsIuran
                    ? calculatePeriodDuesTarget(
                        profile,
                        transactions,
                        firstItem.billingMonth,
                        firstItem.periodMonths
                      )
                    : null;
                  const summaryDisplayTotal =
                    splitGrandTotal > 0
                      ? splitGrandTotal
                      : firstTarget
                      ? firstTarget.totalAmount
                      : 0;
                  const hasFirstConflict = Boolean(
                    firstTarget && (firstTarget.hasAlreadyPaidMonths || firstTarget.hasPendingMonths)
                  );

                  return (
                    <div
                      className={`rounded-xl border p-3 sm:p-3.5 text-xs space-y-1.5 max-h-40 overflow-y-auto no-scrollbar ${
                        hasFirstConflict
                          ? 'bg-amber-50/80 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800'
                          : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-800 dark:text-slate-200">
                        <span>
                          {isSingleItem ? (
                            firstIsIuran && firstTarget ? (
                              <>
                                Periode dipilih:{' '}
                                {firstItem.periodMonths === 1
                                  ? formatMonthLabel(firstItem.billingMonth)
                                  : `${formatMonthLabel(firstItem.billingMonth)} – ${formatMonthLabel(firstTarget.endMonth)} (${firstItem.periodMonths} Bulan)`}
                              </>
                            ) : (
                              <>
                                Kategori dipilih: {getCategoryLabel(firstItem.category)} (
                                {formatMonthLabel(firstItem.billingMonth)})
                              </>
                            )
                          ) : (
                            <>Ringkasan Pembayaran Gabungan ({splitDuesDraft.items.length} Kategori)</>
                          )}
                        </span>
                        <span
                          className={`font-mono-num ${
                            hasFirstConflict
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          Total: {formatRupiah(summaryDisplayTotal)}
                        </span>
                      </div>

                      {splitDuesDraft.items.map((item, idx) => {
                        const parsedAmt = parseNominalInput(item.amount);
                        const itemIsIuran = isResidentDuesCategory(item.category);
                        const prefix = splitDuesDraft.items.length > 1 ? `#${idx + 1} ` : '';
                        if (itemIsIuran) {
                          const itemTarget = calculatePeriodDuesTarget(
                            profile,
                            transactions,
                            item.billingMonth,
                            item.periodMonths
                          );
                          const nextActionable = getNextActionableDuesMonth(
                            profile,
                            transactions,
                            item.billingMonth
                          );
                          if (itemTarget.allSelectedSettled) {
                            return (
                              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 font-semibold text-amber-800 dark:text-amber-300">
                                <span>
                                  {prefix}Iuran {formatMonthLabel(item.billingMonth)} sudah Lunas. Tidak perlu dibayar ulang.
                                </span>
                                {nextActionable !== item.billingMonth && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFormError(null);
                                      const nextTarget = calculatePeriodDuesTarget(
                                        profile,
                                        transactions,
                                        nextActionable,
                                        item.periodMonths
                                      );
                                      handleUpdateSplitItem(item.id, {
                                        billingMonth: nextActionable,
                                        amount:
                                          nextTarget.totalAmount > 0
                                            ? formatNominalInput(nextTarget.totalAmount)
                                            : '',
                                      });
                                    }}
                                    className="underline font-bold cursor-pointer hover:text-emerald-700 dark:hover:text-emerald-300"
                                  >
                                    Sinkronkan ke {formatMonthLabel(nextActionable)}
                                  </button>
                                )}
                              </div>
                            );
                          }
                          if (itemTarget.allSelectedSettledOrPending) {
                            return (
                              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 font-semibold text-amber-800 dark:text-amber-300">
                                <span>
                                  {prefix}Iuran {formatMonthLabel(item.billingMonth)} sudah memiliki pembayaran menunggu verifikasi ({formatRupiah(itemTarget.pendingCoveredAmount)}).
                                </span>
                                {nextActionable !== item.billingMonth && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFormError(null);
                                      const nextTarget = calculatePeriodDuesTarget(
                                        profile,
                                        transactions,
                                        nextActionable,
                                        item.periodMonths
                                      );
                                      handleUpdateSplitItem(item.id, {
                                        billingMonth: nextActionable,
                                        amount:
                                          nextTarget.totalAmount > 0
                                            ? formatNominalInput(nextTarget.totalAmount)
                                            : '',
                                      });
                                    }}
                                    className="underline font-bold cursor-pointer hover:text-emerald-700 dark:hover:text-emerald-300"
                                  >
                                    Sinkronkan ke {formatMonthLabel(nextActionable)}
                                  </button>
                                )}
                              </div>
                            );
                          }
                          if (parsedAmt <= 0) return null;
                          const itemPreview = previewPaymentPeriodCoverage(
                            profile,
                            transactions,
                            item.billingMonth,
                            parsedAmt
                          );
                          if (itemPreview.coveredCount === 0 && itemPreview.shortfallInStartMonth > 0) {
                            return (
                              <p key={item.id} className="font-semibold text-amber-700 dark:text-amber-400">
                                {prefix}Nominal ({formatRupiah(parsedAmt)}) masih kurang {formatRupiah(itemPreview.shortfallInStartMonth)} untuk melunasi {formatMonthLabel(item.billingMonth)}. Status akan tercatat Kurang Bayar hingga dilunasi.
                              </p>
                            );
                          }
                          if (itemPreview.coveredCount >= 1 && itemPreview.endMonth) {
                            return (
                              <p key={item.id} className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {prefix}Nominal {formatRupiah(parsedAmt)} melunasi {itemPreview.coveredCount} bulan (
                                {itemPreview.coveredCount === 1
                                  ? formatMonthLabel(item.billingMonth)
                                  : `${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(itemPreview.endMonth)}`}
                                )
                                {itemPreview.remainderForNextMonth > 0
                                  ? ` + sisa saldo ${formatRupiah(itemPreview.remainderForNextMonth)} untuk bulan berikutnya`
                                  : '.'}
                              </p>
                            );
                          }
                          return null;
                        }

                        if (splitDuesDraft.items.length > 1 || parsedAmt > 0) {
                          return (
                            <p key={item.id} className="font-medium text-slate-600 dark:text-slate-300">
                              {prefix}
                              {getCategoryLabel(item.category)} · {formatMonthLabel(item.billingMonth)}
                              {item.periodMonths > 1 ? ` (${item.periodMonths} Bulan)` : ''}
                              {parsedAmt > 0 ? `: ${formatRupiah(parsedAmt)}` : ' (nominal belum diisi)'}
                            </p>
                          );
                        }
                        return null;
                      })}
                    </div>
                  );
                })()}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4">
                {formError && (
                  <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3.5 text-sm text-red-700 dark:text-red-300">
                    {formError}
                  </div>
                )}

                {splitHasIuranRt && myPaidCoverage.isReferenceMonthPaid && myPaidCoverage.streakEndMonth && (
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                    Iuran Anda sudah lunas hingga {formatMonthLabel(myPaidCoverage.streakEndMonth)} ({myPaidCoverage.totalPaidMonths} bulan terbayar). Pembayaran lanjutan otomatis dimulai dari {formatMonthLabel(myPaidCoverage.nextUnpaidMonth)}.
                  </div>
                )}

                {/* 1. Metode Pembayaran */}
                <div className="min-w-0">
                  <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    Metode Pembayaran
                  </label>
                  <DownwardSelect
                    value={splitDuesDraft.paymentMethod}
                    ariaLabel="Metode Pembayaran"
                    onChange={(val) =>
                      setSplitDuesDraft((prev) => ({
                        ...prev,
                        paymentMethod: val as PaymentMethod,
                      }))
                    }
                    options={[
                      { value: 'transfer', label: 'Transfer' },
                      { value: 'tunai', label: 'Tunai' },
                    ]}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                  />
                </div>

                {/* 2. Rekening RT + Salin Rekening (hanya muncul saat Transfer) */}
                {splitDuesDraft.paymentMethod === 'transfer' && rtSettings.bankAccountNumber && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
                      Rekening RT: {rtSettings.bankName || 'Bank'}{' '}
                      <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                        {rtSettings.bankAccountNumber}
                      </span>{' '}
                      an. {rtSettings.bankAccountHolder || 'Kas RT'}
                    </p>
                    <button
                      type="button"
                      onClick={() => triggerActionClick('copy', () => void handleCopyAccount())}
                      className={`w-full sm:w-auto min-h-[40px] sm:min-h-[42px] px-3.5 rounded-xl border font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer touch-manipulation select-none active:scale-[0.98] ${
                        copiedBank || clickedAction === 'copy'
                          ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                      }`}
                    >
                      {copiedBank ? (
                        <>
                          <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
                          <span>Disalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                          <span>Salin Rekening</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* 3. Blok-Blok Pembayaran Kategori (default 1 blok Iuran RT) */}
                <div className="space-y-3">
                  {splitDuesDraft.items.map((item, idx) => {
                    const itemIsIuran = isResidentDuesCategory(item.category);
                    const itemMonthSummary = itemIsIuran
                      ? getResidentMonthDuesSummary(profile, transactions, item.billingMonth)
                      : null;

                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-slate-900/50 p-3.5 sm:p-4 space-y-3"
                      >
                        {splitDuesDraft.items.length > 1 && (
                          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                              Kategori #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveSplitItem(item.id)}
                              aria-label={`Hapus kategori #${idx + 1}`}
                              className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:border-red-200 dark:hover:border-red-800 hover:text-red-600 dark:hover:text-red-400 inline-flex items-center gap-1 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                          <div className="min-w-0">
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                              Kategori
                            </label>
                            <DownwardSelect
                              value={item.category}
                              ariaLabel={`Kategori Pembayaran ${idx + 1}`}
                              onChange={(val) => {
                                const nextCat = val as TransactionCategory;
                                const wasIuran = isResidentDuesCategory(item.category);
                                const willBeIuran = isResidentDuesCategory(nextCat);
                                if (willBeIuran) {
                                  const nextTarget = calculatePeriodDuesTarget(
                                    profile,
                                    transactions,
                                    item.billingMonth,
                                    item.periodMonths
                                  );
                                  handleUpdateSplitItem(item.id, {
                                    category: nextCat,
                                    amount: formatNominalInput(nextTarget.totalAmount),
                                  });
                                } else {
                                  handleUpdateSplitItem(item.id, {
                                    category: nextCat,
                                    amount: wasIuran ? '' : item.amount,
                                  });
                                }
                              }}
                              groups={residentPaymentCategoryGroups}
                              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                            />
                            {getCategoryDescription(item.category) && (
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                {getCategoryDescription(item.category)}
                              </p>
                            )}
                          </div>

                          <div className="min-w-0">
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                              Catatan Tambahan (Opsional)
                            </label>
                            <input
                              type="text"
                              maxLength={250}
                              placeholder="Transfer dari rekening atas nama Budi"
                              value={item.notes}
                              onChange={(e) =>
                                handleUpdateSplitItem(item.id, { notes: e.target.value })
                              }
                              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                              {itemIsIuran ? 'Mulai Bulan Tagihan' : 'Mulai Bulan Pembayaran'}
                            </label>
                            <input
                              type="month"
                              value={item.billingMonth}
                              onChange={(e) => {
                                const nextMonth = e.target.value;
                                setFormError(null);
                                if (itemIsIuran) {
                                  const nextTarget = calculatePeriodDuesTarget(
                                    profile,
                                    transactions,
                                    nextMonth,
                                    item.periodMonths
                                  );
                                  handleUpdateSplitItem(item.id, {
                                    billingMonth: nextMonth,
                                    amount:
                                      nextTarget.totalAmount > 0
                                        ? formatNominalInput(nextTarget.totalAmount)
                                        : '',
                                  });
                                } else {
                                  handleUpdateSplitItem(item.id, {
                                    billingMonth: nextMonth,
                                  });
                                }
                              }}
                              required
                              className="w-full max-w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs sm:text-sm"
                            />
                          </div>

                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                              Periode Pembayaran
                            </label>
                            <DownwardSelect
                              value={String(item.periodMonths)}
                              ariaLabel={`Periode Pembayaran ${idx + 1}`}
                              onChange={(val) => {
                                const nextPeriod = Number(val) || 1;
                                setFormError(null);
                                if (itemIsIuran) {
                                  const nextTarget = calculatePeriodDuesTarget(
                                    profile,
                                    transactions,
                                    item.billingMonth,
                                    nextPeriod
                                  );
                                  handleUpdateSplitItem(item.id, {
                                    periodMonths: nextPeriod,
                                    amount:
                                      nextTarget.totalAmount > 0
                                        ? formatNominalInput(nextTarget.totalAmount)
                                        : '',
                                  });
                                } else {
                                  handleUpdateSplitItem(item.id, {
                                    periodMonths: nextPeriod,
                                  });
                                }
                              }}
                              options={Array.from({ length: 12 }, (_, mIdx) => {
                                const mCount = mIdx + 1;
                                return {
                                  value: String(mCount),
                                  label:
                                    mCount === 1
                                      ? '1 Bulan'
                                      : mCount === 3
                                      ? '3 Bulan (Triwulan)'
                                      : mCount === 6
                                      ? '6 Bulan (1 Semester)'
                                      : mCount === 12
                                      ? '12 Bulan (1 Tahun)'
                                      : `${mCount} Bulan`,
                                };
                              })}
                              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs sm:text-sm"
                            />
                          </div>

                          <div className="min-w-0">
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                              {itemIsIuran && itemMonthSummary
                                ? itemMonthSummary.shortfall > 0 &&
                                  itemMonthSummary.shortfall < itemMonthSummary.tariff &&
                                  item.periodMonths === 1
                                  ? `Kurang Bayar ${formatRupiah(itemMonthSummary.shortfall)}`
                                  : `Tarif ${itemMonthSummary.familyStatus === 'khusus' ? 'Khusus' : 'Umum'}`
                                : 'Nominal (Rp)'}
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={item.amount}
                              onChange={(e) =>
                                handleUpdateSplitItem(item.id, {
                                  amount: formatNominalInput(e.target.value),
                                })
                              }
                              placeholder={itemIsIuran ? '120.000' : '50.000'}
                              required
                              className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-mono-num"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 4. Tombol Tambah Kategori (di bawah blok kategori terakhir untuk pembayaran gabungan) */}
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={handleAddSplitCategory}
                    className="min-h-[42px] px-4 rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 hover:bg-blue-600 dark:hover:bg-blue-600 hover:border-blue-600 dark:hover:border-blue-600 hover:text-white dark:hover:text-white active:bg-blue-700 active:text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation select-none active:scale-[0.98]"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>Tambah Kategori</span>
                  </button>
                </div>

                {/* 5. Unggah Foto Bukti Pembayaran / Kwitansi */}
                <div>
                  <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    Unggah Foto Bukti Pembayaran / Kwitansi
                  </label>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto">
                      <label
                        onClick={() => triggerActionClick('camera', () => {})}
                        className={`min-h-[48px] px-3.5 sm:px-4 rounded-xl border border-dashed font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all touch-manipulation select-none active:scale-[0.98] ${
                          clickedAction === 'camera'
                            ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                            : 'bg-white dark:bg-slate-800/40 border-slate-400 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                        }`}
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>{splitDuesDraft.proofImageData ? 'Foto Ulang' : 'Ambil Foto'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(e) => void handleFileChange(e)}
                          className="hidden"
                        />
                      </label>

                      <label
                        onClick={() => triggerActionClick('gallery', () => {})}
                        className={`min-h-[48px] px-3.5 sm:px-4 rounded-xl border border-dashed font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all touch-manipulation select-none active:scale-[0.98] ${
                          clickedAction === 'gallery'
                            ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                            : 'bg-white dark:bg-slate-800/40 border-slate-400 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                        }`}
                      >
                        <ImageIcon className="w-4 h-4 shrink-0" />
                        <span>{splitDuesDraft.proofImageData ? 'Ganti Galeri' : 'Pilih Galeri'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleFileChange(e)}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {splitDuesDraft.proofImageData && (
                      <div className="flex items-center gap-3">
                        <img
                          src={splitDuesDraft.proofImageData}
                          alt="Pratinjau bukti transfer"
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                        />
                        <div className="flex flex-col items-start gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewImage(splitDuesDraft.proofImageData)}
                            className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Perbesar Foto
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSplitDuesDraft((prev) => ({ ...prev, proofImageData: '' }))
                            }
                            className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                          >
                            Hapus Foto
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2.5 sm:gap-3 shrink-0 pb-safe">
                <CancelButton
                  disabled={submitting}
                  onClick={() => {
                    setShowDuesForm(false);
                    onCloseInitialPaymentModal?.();
                  }}
                  className="min-h-[44px] px-4 rounded-xl text-sm"
                >
                  Batal
                </CancelButton>
                <button
                  type="submit"
                  disabled={submitting}
                  onClick={() => triggerActionClick('kirim', () => {})}
                  className={`min-h-[44px] px-5 sm:px-6 rounded-xl border text-sm font-semibold transition-all cursor-pointer touch-manipulation select-none enabled:active:scale-[0.98] disabled:opacity-55 ${
                    clickedAction === 'kirim' || submitting
                      ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white enabled:hover:bg-emerald-700 dark:enabled:hover:bg-emerald-700 enabled:hover:border-emerald-700 dark:enabled:hover:border-emerald-700 enabled:hover:text-white dark:enabled:hover:text-white enabled:active:bg-emerald-700 dark:enabled:active:bg-emerald-700 enabled:active:border-emerald-700 dark:enabled:active:border-emerald-700 enabled:active:text-white dark:enabled:active:text-white'
                  }`}
                >
                  {submitting ? 'Mengirim...' : 'Kirim Pembayaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin Create Income/Expense/Transfer Modal for 5 Financial Accounts */}
      {canManageKas && showAdminEntryForm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Catat Transaksi Akun Keuangan"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
        >
          <div className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden touch-auto">
            <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>

            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    adminType === 'transfer'
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                      : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {adminType === 'transfer' ? (
                    <ArrowLeftRight className="w-4 h-4" />
                  ) : (
                    renderAccountIcon(activeAccountMeta.id, 'w-4 h-4')
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                    {(() => {
                      const actionPrefix = adminEditContext
                        ? adminEditContext.mode === 'resubmit'
                          ? 'Kirim Ulang Transaksi'
                          : 'Edit Transaksi'
                        : 'Catat Transaksi';
                      if (adminType === 'transfer') {
                        return `${actionPrefix} · Pindah Buku`;
                      }
                      if (adminType === 'income' && adminSplitDraft.items.length > 1) {
                        return `${actionPrefix} · Penerimaan (${adminSplitDraft.items.length} Kategori)`;
                      }
                      if (isScopedCoordinator && assignedCoordinatorAccount) {
                        return `${actionPrefix} · ${
                          getCoordinatorActivityMeta(assignedCoordinatorAccount)?.koordLabel ||
                          activeAccountMeta.label
                        }`;
                      }
                      return `${actionPrefix} · ${activeAccountMeta.label}`;
                    })()}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                    {adminEditContext
                      ? adminEditContext.splitGroupTxs && adminEditContext.splitGroupTxs.length > 1
                        ? `Mengubah ${adminEditContext.splitGroupTxs.length} kategori dalam 1 transaksi Penerimaan Gabungan`
                        : adminType === 'transfer'
                        ? 'Mengubah detail Pindah Buku pada jendela pencatatan yang sama'
                        : adminType === 'expense'
                        ? 'Mengubah detail Pengeluaran pada jendela pencatatan yang sama'
                        : 'Mengubah detail Penerimaan pada jendela pencatatan yang sama'
                      : adminType === 'transfer'
                      ? isScopedCoordinator && assignedCoordinatorAccount
                        ? `Pemindahan saldo 1 arah dari ${getPaymentMethodLabel(assignedCoordinatorAccount)} ke Keu. RT`
                        : 'Pemindahan saldo antar akun keuangan (contoh: Keu. RT ↔ Pinjaman / Kegiatan)'
                      : isScopedCoordinator && assignedCoordinatorAccount
                      ? `Pencatatan khusus akun & kategori kegiatan ${getCoordinatorActivityMeta(assignedCoordinatorAccount)?.activityName || ''}`
                      : activeAccountMeta.description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={closeAdminEntryModal}
                aria-label="Tutup formulir transaksi"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleAdminEntrySubmit(e)}
              className="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              {/* Frozen 3-Tab Flow Toggle: Penerimaan vs Pengeluaran vs Pindah Buku */}
              {(() => {
                const isEditingTransfer = Boolean(
                  adminEditContext && getSingleTransferDetails(adminEditContext.primaryTx)
                );
                const isEditingSplitIncome = Boolean(
                  adminEditContext?.splitGroupTxs && adminEditContext.splitGroupTxs.length > 1
                );
                const lockIncomeTab = isEditingTransfer;
                const lockExpenseTab = isEditingTransfer || isEditingSplitIncome;
                const lockTransferTab = Boolean(adminEditContext) && !isEditingTransfer;
                return (
              <div className="px-4 sm:px-5 pt-3.5 pb-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Jenis Transaksi
                </label>
                <div
                  className={`grid ${
                    canRecordIncomeOrVerify ? 'grid-cols-3' : 'grid-cols-2'
                  } gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800`}
                >
                  {canRecordIncomeOrVerify && (
                    <button
                      type="button"
                      disabled={lockIncomeTab}
                      onClick={() => {
                        if (lockIncomeTab) return;
                        setFormError(null);
                        setFormSuccess(null);
                        setAdminType('income');
                      }}
                      className={`min-h-[42px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-all whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                        adminType === 'income'
                          ? 'bg-emerald-700 text-white shadow-xs cursor-pointer'
                          : 'text-slate-600 dark:text-slate-300 enabled:cursor-pointer enabled:hover:bg-emerald-700 dark:enabled:hover:bg-emerald-700 enabled:hover:text-white dark:enabled:hover:text-white enabled:active:bg-emerald-800 enabled:active:text-white'
                      }`}
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                      <span>Penerimaan</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={lockExpenseTab}
                    onClick={() => {
                      if (lockExpenseTab) return;
                      setFormError(null);
                      setFormSuccess(null);
                      setAdminType('expense');
                      setAdminResidentUid('');
                      const validExpIds = new Set(
                        getGroupOptionValues(
                          buildExpenseSourceGroups(
                            adminFormAccountSummaries,
                            adminEditContext ? expenseSourceAccount : undefined
                          )
                        )
                      );
                      const nextExpSource: TransferAccountId = validExpIds.has(expenseSourceAccount)
                        ? expenseSourceAccount
                        : 'keu_rt';
                      if (nextExpSource !== expenseSourceAccount) {
                        setExpenseSourceAccount(nextExpSource);
                      }
                      const isValidExpenseCat = effectiveAdminExpenseCategoryGroups.some((g) =>
                        g.items.some((item) => item.id === adminCategory)
                      );
                      if (isCoordinatorExpenseRestricted && !isValidExpenseCat) {
                        setAdminCategory(
                          effectiveAdminExpenseCategoryGroups[0]?.items[0]?.id ||
                            'kegiatan_biaya_pelaksanaan'
                        );
                      } else if (
                        !isCoordinatorExpenseRestricted &&
                        (!categoryManuallyEdited ||
                          !isValidExpenseCat ||
                          (nextExpSource === 'pihak_ketiga_lainnya' &&
                            adminCategory === 'bayar_hutang'))
                      ) {
                        setAdminCategory(getDefaultCategoryForAccount(nextExpSource, 'expense'));
                      }
                    }}
                    className={`min-h-[42px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-all whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                      adminType === 'expense'
                        ? 'bg-rose-600 text-white shadow-xs cursor-pointer'
                        : 'text-slate-600 dark:text-slate-300 enabled:cursor-pointer enabled:hover:bg-rose-600 dark:enabled:hover:bg-rose-600 enabled:hover:text-white dark:enabled:hover:text-white enabled:active:bg-rose-700 enabled:active:text-white'
                    }`}
                  >
                    <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span>Pengeluaran</span>
                  </button>
                  <button
                    type="button"
                    disabled={lockTransferTab}
                    onClick={() => {
                      if (lockTransferTab) return;
                      setFormError(null);
                      setFormSuccess(null);
                      if (isScopedCoordinator && assignedCoordinatorAccount) {
                        setTransferFrom(assignedCoordinatorAccount);
                        setTransferTo('keu_rt');
                        setTransferPaymentMethod('tunai');
                      } else {
                        const activeSourceAccount =
                          adminType === 'expense'
                            ? effectiveExpenseSourceAccount
                            : normalizeTransferAccount(adminMethod);
                        const preferredLiquidKeuRt: TransferEndpointId =
                          adminFormKeuRtBreakdown.transferBalance > 0 ||
                          adminFormKeuRtBreakdown.tunaiBalance <= 0
                            ? 'keu_rt_bank'
                            : 'keu_rt_tunai';
                        const activeKind =
                          adminFormAccountSummaries.allById[activeSourceAccount]?.meta.kind;
                        const activeBalance =
                          adminFormAccountSummaries.allById[activeSourceAccount]?.balance || 0;
                        const validFromIds = getGroupOptionValues(
                          buildTransferFromGroups(
                            adminFormAccountSummaries,
                            adminFormKeuRtBreakdown,
                            adminEditContext ? transferFrom : undefined
                          )
                        ) as TransferEndpointId[];
                        let preferredFrom: TransferEndpointId =
                          activeSourceAccount === 'keu_rt'
                            ? (adminType === 'expense'
                                ? expensePaymentMethod === 'transfer'
                                : adminMethod === 'transfer')
                              ? 'keu_rt_bank'
                              : 'keu_rt_tunai'
                            : activeSourceAccount;
                        let preferredTo: TransferEndpointId | undefined;
                        if (activeKind === 'liability' && activeBalance > 0) {
                          preferredFrom = preferredLiquidKeuRt;
                          preferredTo = activeSourceAccount;
                        }
                        const validFrom: TransferEndpointId = validFromIds.includes(preferredFrom)
                          ? preferredFrom
                          : validFromIds[0] || 'keu_rt_bank';
                        setTransferFrom(validFrom);
                        if (parseTransferEndpoint(validFrom).accountId !== 'keu_rt') {
                          setTransferSourceTxIds([]);
                          setShowTransferLinker(false);
                        }
                        const validToIds = getGroupOptionValues(
                          buildTransferToGroups(
                            validFrom,
                            adminFormAccountSummaries,
                            adminFormKeuRtBreakdown,
                            adminEditContext ? transferTo : undefined
                          )
                        ) as TransferEndpointId[];
                        const candidateTo = preferredTo || transferTo;
                        const nextTo: TransferEndpointId =
                          candidateTo !== validFrom && validToIds.includes(candidateTo)
                            ? candidateTo
                            : validToIds.find((id) => id !== validFrom) || 'keu_rt_tunai';
                        setTransferTo(nextTo);
                        setTransferPaymentMethod(
                          validFrom === 'keu_rt_bank' || nextTo === 'keu_rt_bank'
                            ? 'transfer'
                            : 'tunai'
                        );
                      }
                      setAdminType('transfer');
                    }}
                    className={`min-h-[42px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-sm font-semibold inline-flex items-center justify-center gap-1 sm:gap-1.5 transition-all whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                      adminType === 'transfer'
                        ? 'bg-blue-600 text-white shadow-xs cursor-pointer'
                        : 'text-slate-600 dark:text-slate-300 enabled:cursor-pointer enabled:hover:bg-blue-600 dark:enabled:hover:bg-blue-600 enabled:hover:text-white dark:enabled:hover:text-white enabled:active:bg-blue-700 enabled:active:text-white'
                    }`}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span>Pindah Buku</span>
                  </button>
                </div>

                {/* Frozen Status Pembayaran Sebelumnya & Ringkasan Total — Penerimaan (1..N Kategori) */}
                {adminType === 'income' &&
                  (() => {
                    const trackedSplitItems = selectedAdminResident
                      ? adminSplitDraft.items
                          .map((item, idx) => ({ item, idx }))
                          .filter(({ item }) => isStatusTrackedIncomeCategory(item.category))
                      : [];

                    if (!selectedAdminResident || trackedSplitItems.length === 0) {
                      if (adminSplitDraft.items.length <= 1) return null;
                      return (
                        <div className="mt-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 px-3 py-2 text-xs flex items-center justify-between gap-2 font-semibold text-slate-800 dark:text-slate-100">
                          <span>
                            {selectedAdminResident
                              ? `${selectedAdminResident.displayName} (${selectedAdminResident.houseBlock || '-'})`
                              : 'Umum / Pengurus RT'}
                          </span>
                          <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                            Total Gabungan ({adminSplitDraft.items.length}): {formatRupiah(adminSplitGrandTotal)}
                          </span>
                        </div>
                      );
                    }

                    const hasIuranItem = trackedSplitItems.some(({ item }) =>
                      isResidentDuesCategory(item.category)
                    );
                    const hasIuranConflict =
                      !adminEditContext &&
                      trackedSplitItems.some(({ item }) => {
                        if (!isResidentDuesCategory(item.category)) return false;
                        const t = calculatePeriodDuesTarget(
                          selectedAdminResident,
                          adminEditBaseTransactions,
                          item.billingMonth,
                          item.periodMonths
                        );
                        return t.hasAlreadyPaidMonths || t.hasPendingMonths;
                      });
                    const firstTrackedMonth = trackedSplitItems[0]?.item.billingMonth || currentMonth;
                    const residentEffectiveTariff = getResidentEffectiveTariffForMonth(
                      selectedAdminResident,
                      firstTrackedMonth,
                      adminEditBaseTransactions
                    );
                    const residentFamStatus = residentEffectiveTariff.familyStatus;

                    return (
                      <div
                        className={`mt-2.5 rounded-xl border p-2.5 sm:p-3 text-xs space-y-2 max-h-44 overflow-y-auto no-scrollbar ${
                          hasIuranConflict
                            ? 'bg-amber-50/85 dark:bg-amber-950/35 border-amber-300 dark:border-amber-800'
                            : hasIuranItem
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                            : 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-800 dark:text-slate-100 pb-1 border-b border-slate-200/70 dark:border-slate-700/60">
                          <span>
                            {selectedAdminResident.displayName} ({selectedAdminResident.houseBlock || '-'}) ·{' '}
                            {FAMILY_STATUS_LABELS[residentFamStatus]}
                            {residentEffectiveTariff.isCustomTariff && (
                              <span
                                title={residentEffectiveTariff.customTariff?.reason || 'Tarif Iuran Khusus (Pengecualian)'}
                                className="ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 text-[10px] font-bold"
                              >
                                Tarif Pengecualian {formatRupiah(residentEffectiveTariff.tariff)}/bln
                              </span>
                            )}
                          </span>
                          <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                            {adminSplitDraft.items.length > 1
                              ? `Total Gabungan (${adminSplitDraft.items.length}): `
                              : 'Total: '}
                            {formatRupiah(adminSplitGrandTotal)}
                          </span>
                        </div>

                        <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60 space-y-2">
                          {trackedSplitItems.map(({ item, idx }, listIdx) => {
                            const itemIsIuran = isResidentDuesCategory(item.category);
                            const parsedItemAmt = parseNominalInput(item.amount);
                            const itemLabelPrefix =
                              adminSplitDraft.items.length > 1 ? `#${idx + 1} ` : '';

                            if (itemIsIuran) {
                              const itemCurrentCoverage = getResidentPaidMonthsCoverage(
                                selectedAdminResident,
                                adminEditBaseTransactions,
                                currentMonth
                              );
                              const itemCurrentLedger = calculateResidentLedger(
                                selectedAdminResident,
                                adminEditBaseTransactions,
                                currentMonth
                              );
                              const itemCurrentTarget = calculatePeriodDuesTarget(
                                selectedAdminResident,
                                adminEditBaseTransactions,
                                currentMonth,
                                1
                              );
                              const itemTargetLedger = calculateResidentLedger(
                                selectedAdminResident,
                                adminEditBaseTransactions,
                                item.billingMonth
                              );
                              const itemSelectedCoverage = getResidentPaidMonthsCoverage(
                                selectedAdminResident,
                                adminEditBaseTransactions,
                                item.billingMonth
                              );
                              const itemTarget = calculatePeriodDuesTarget(
                                selectedAdminResident,
                                adminEditBaseTransactions,
                                item.billingMonth,
                                item.periodMonths
                              );
                              const nextActionableMonth = getNextActionableDuesMonth(
                                selectedAdminResident,
                                adminEditBaseTransactions,
                                item.billingMonth
                              );
                              const startMonthIsAlreadyPaid = itemTarget.alreadyPaidMonths.includes(
                                item.billingMonth
                              );
                              const startMonthHasPending = itemTarget.pendingMonths.includes(
                                item.billingMonth
                              );
                              const hasPeriodConflict =
                                itemTarget.hasAlreadyPaidMonths || itemTarget.hasPendingMonths;
                              const itemPreview =
                                parsedItemAmt > 0 && !itemTarget.allSelectedSettledOrPending
                                  ? previewPaymentPeriodCoverage(
                                      selectedAdminResident,
                                      adminEditBaseTransactions,
                                      item.billingMonth,
                                      parsedItemAmt
                                    )
                                  : null;

                              const periodLabelText =
                                item.periodMonths === 1
                                  ? formatMonthLabel(item.billingMonth)
                                  : `${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(itemTarget.endMonth)} (${item.periodMonths} Bulan)`;

                              return (
                                <div key={item.id} className={`${listIdx > 0 ? 'pt-2' : ''} space-y-1`}>
                                  <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-800 dark:text-slate-100">
                                    <span>{itemLabelPrefix}IURAN RT</span>
                                    <span
                                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                        itemCurrentCoverage.isReferenceMonthPaid
                                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                                          : itemCurrentLedger.status === 'kurang_bayar'
                                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                                          : itemCurrentLedger.status === 'menunggu' ||
                                            itemCurrentTarget.hasPendingMonths
                                          ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-300'
                                          : 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                                      }`}
                                    >
                                      {itemCurrentCoverage.isReferenceMonthPaid &&
                                      itemCurrentCoverage.streakEndMonth
                                        ? `Lunas s/d ${formatMonthLabel(itemCurrentCoverage.streakEndMonth)}`
                                        : itemCurrentLedger.status === 'kurang_bayar'
                                        ? `Kurang Bayar ${formatMonthLabel(currentMonth)}`
                                        : itemCurrentLedger.status === 'menunggu' ||
                                          itemCurrentTarget.hasPendingMonths
                                        ? `Menunggu Verifikasi (${formatMonthLabel(currentMonth)})`
                                        : `Belum Bayar ${formatMonthLabel(currentMonth)}`}
                                    </span>
                                  </div>

                                  <div className="text-slate-600 dark:text-slate-300 space-y-0.5">
                                    <p>
                                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                                        Status Sebelumnya:
                                      </span>{' '}
                                      {itemCurrentCoverage.totalPaidMonths > 0
                                        ? `Total ${itemCurrentCoverage.totalPaidMonths} bulan lunas tercatat`
                                        : 'Belum ada riwayat pelunasan Iuran RT sebelumnya'}
                                      {startMonthIsAlreadyPaid ? (
                                        <>
                                          {' '}·{' '}
                                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                            {formatMonthLabel(item.billingMonth)} sudah Lunas
                                          </span>
                                        </>
                                      ) : startMonthHasPending ? (
                                        <>
                                          {' '}·{' '}
                                          <span className="font-semibold text-sky-700 dark:text-sky-300">
                                            {formatMonthLabel(item.billingMonth)} sedang menunggu verifikasi (
                                            {formatRupiah(
                                              itemTargetLedger.pendingPaid > 0
                                                ? itemTargetLedger.pendingPaid
                                                : itemTarget.pendingCoveredAmount
                                            )}
                                            )
                                          </span>
                                        </>
                                      ) : itemTargetLedger.totalEffective > 0 &&
                                        itemTargetLedger.shortfall > 0 ? (
                                        <>
                                          {' '}· Sudah masuk {formatRupiah(itemTargetLedger.totalEffective)} di{' '}
                                          {formatMonthLabel(item.billingMonth)} (sisa kekurangan{' '}
                                          <span className="font-mono-num font-bold text-amber-700 dark:text-amber-400">
                                            {formatRupiah(itemTargetLedger.shortfall)}
                                          </span>
                                          )
                                        </>
                                      ) : (
                                        <> · {formatMonthLabel(item.billingMonth)} belum lunas</>
                                      )}
                                      .
                                    </p>
                                    <p>
                                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                                        Rencana Tersinkron:
                                      </span>{' '}
                                      {periodLabelText} ·{' '}
                                      {itemTarget.allSelectedSettled ? (
                                        <span className="font-bold text-amber-700 dark:text-amber-300">
                                          Sudah Lunas (Tagihan Rp 0)
                                        </span>
                                      ) : itemTarget.allSelectedSettledOrPending ? (
                                        <span className="font-bold text-sky-700 dark:text-sky-300">
                                          Menunggu Verifikasi{' '}
                                          <span className="font-mono-num">
                                            {formatRupiah(itemTarget.pendingCoveredAmount)}
                                          </span>{' '}
                                          (Tagihan Rp 0)
                                        </span>
                                      ) : hasPeriodConflict ? (
                                        <span className="font-bold text-amber-700 dark:text-amber-300">
                                          Sisa Tagihan{' '}
                                          <span className="font-mono-num">
                                            {formatRupiah(itemTarget.totalAmount)}
                                          </span>{' '}
                                          (sebagian bulan sudah terbayar/menunggu)
                                        </span>
                                      ) : (
                                        <>
                                          Target{' '}
                                          <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                                            {formatRupiah(itemTarget.totalAmount)}
                                          </span>
                                        </>
                                      )}
                                    </p>
                                  </div>

                                  {hasPeriodConflict && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-amber-800 dark:text-amber-300 font-medium">
                                      <span>
                                        {startMonthIsAlreadyPaid
                                          ? `Bulan ${formatMonthLabel(item.billingMonth)} sudah Lunas${
                                              itemSelectedCoverage.streakEndMonth
                                                ? ` (s/d ${formatMonthLabel(itemSelectedCoverage.streakEndMonth)})`
                                                : ''
                                            }.`
                                          : startMonthHasPending
                                          ? `Bulan ${formatMonthLabel(item.billingMonth)} sudah memiliki pembayaran menunggu verifikasi.`
                                          : `Periode terpilih mencakup bulan yang sudah Lunas/menunggu verifikasi (${[
                                              ...itemTarget.alreadyPaidMonths,
                                              ...itemTarget.pendingMonths,
                                            ]
                                              .map((m) => formatMonthLabel(m))
                                              .join(', ')}).`}
                                      </span>
                                      {nextActionableMonth !== item.billingMonth && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setFormError(null);
                                            const nextTarget = calculatePeriodDuesTarget(
                                              selectedAdminResident,
                                              adminEditBaseTransactions,
                                              nextActionableMonth,
                                              item.periodMonths
                                            );
                                            handleUpdateAdminSplitItem(item.id, {
                                              billingMonth: nextActionableMonth,
                                              amount:
                                                nextTarget.totalAmount > 0
                                                  ? formatNominalInput(nextTarget.totalAmount)
                                                  : '',
                                            });
                                          }}
                                          className="underline font-bold cursor-pointer hover:text-emerald-700 dark:hover:text-emerald-300"
                                        >
                                          Sinkronkan ke {formatMonthLabel(nextActionableMonth)}
                                        </button>
                                      )}
                                    </div>
                                  )}

                                  {itemTarget.allSelectedSettled ? (
                                    <p className="font-semibold text-amber-700 dark:text-amber-300">
                                      {adminEditContext
                                        ? `Bulan ${periodLabelText} pada riwayat ini sudah Lunas.`
                                        : `Tidak perlu input baru untuk ${periodLabelText} karena sudah Lunas (mencegah pembayaran ganda).`}
                                    </p>
                                  ) : itemTarget.allSelectedSettledOrPending ? (
                                    <p className="font-semibold text-sky-700 dark:text-sky-300">
                                      {adminEditContext
                                        ? `Bulan ${periodLabelText} memiliki pembayaran menunggu verifikasi.`
                                        : `Pembayaran untuk ${periodLabelText} sedang menunggu verifikasi admin (${formatRupiah(itemTarget.pendingCoveredAmount)}). Hindari input ganda.`}
                                    </p>
                                  ) : (
                                    <>
                                      {itemPreview &&
                                        itemPreview.coveredCount === 0 &&
                                        itemPreview.shortfallInStartMonth > 0 && (
                                          <p className="font-semibold text-amber-700 dark:text-amber-400">
                                            Nominal ({formatRupiah(parsedItemAmt)}) masih kurang{' '}
                                            {formatRupiah(itemPreview.shortfallInStartMonth)} dari tarif bulan{' '}
                                            {formatMonthLabel(item.billingMonth)} (tercatat Kurang Bayar).
                                          </p>
                                        )}
                                      {itemPreview && itemPreview.coveredCount >= 1 && itemPreview.endMonth && (
                                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                                          Melunasi {itemPreview.coveredCount} bulan (
                                          {itemPreview.coveredCount === 1
                                            ? formatMonthLabel(item.billingMonth)
                                            : `${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(itemPreview.endMonth)}`}
                                          )
                                          {itemPreview.remainderForNextMonth > 0
                                            ? ` + sisa saldo ${formatRupiah(itemPreview.remainderForNextMonth)} untuk bulan berikutnya`
                                            : '.'}
                                        </p>
                                      )}
                                    </>
                                  )}
                                </div>
                              );
                            }

                            const itemHistory = computeResidentCategoryHistory(
                              selectedAdminResident,
                              item.category,
                              item.billingMonth,
                              adminEditBaseTransactions
                            );

                            return (
                              <div key={item.id} className={`${listIdx > 0 ? 'pt-2' : ''} space-y-1`}>
                                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-800 dark:text-slate-100">
                                  <span>
                                    {itemLabelPrefix}
                                    {itemHistory.categoryLabel}
                                  </span>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                      itemHistory.monthApprovedTotal > 0
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                                        : itemHistory.monthPendingTotal > 0
                                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-300'
                                        : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                  >
                                    {itemHistory.monthApprovedTotal > 0
                                      ? `Sudah Bayar ${formatMonthLabel(item.billingMonth)}`
                                      : itemHistory.monthPendingTotal > 0
                                      ? `Menunggu Verifikasi ${formatMonthLabel(item.billingMonth)}`
                                      : `Belum Bayar ${formatMonthLabel(item.billingMonth)}`}
                                  </span>
                                </div>

                                <div className="text-slate-600 dark:text-slate-300 space-y-0.5">
                                  <p>
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                      Status Sebelumnya:
                                    </span>{' '}
                                    {itemHistory.totalCount > 0 ? (
                                      <>
                                        {itemHistory.totalCount} transaksi tercatat · Total disetujui{' '}
                                        <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                                          {formatRupiah(itemHistory.approvedTotal)}
                                        </span>
                                        {itemHistory.pendingTotal > 0 && (
                                          <>
                                            {' '}· Menunggu{' '}
                                            <span className="font-mono-num font-bold text-sky-700 dark:text-sky-300">
                                              {formatRupiah(itemHistory.pendingTotal)}
                                            </span>
                                          </>
                                        )}
                                        {itemHistory.latestTx && (
                                          <>
                                            {' '}· Terakhir {formatMonthLabel(itemHistory.latestTx.billingMonth)} (
                                            {formatRupiah(itemHistory.latestTx.amount)})
                                          </>
                                        )}
                                        .
                                      </>
                                    ) : (
                                      <>
                                        Belum ada riwayat pembayaran {itemHistory.categoryLabel} sebelumnya untuk warga ini.
                                      </>
                                    )}
                                  </p>

                                  {itemHistory.paidMonths.length > 0 && (
                                    <p>
                                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                                        Bulan Tercatat:
                                      </span>{' '}
                                      {itemHistory.paidMonths
                                        .slice(0, 4)
                                        .map((m) => formatMonthLabel(m))
                                        .join(', ')}
                                      {itemHistory.paidMonths.length > 4
                                        ? ` (+${itemHistory.paidMonths.length - 4} bulan lainnya)`
                                        : ''}
                                    </p>
                                  )}

                                  <p>
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                      Rencana Pembayaran:
                                    </span>{' '}
                                    {item.periodMonths > 1
                                      ? `${formatMonthLabel(item.billingMonth)} – ${formatMonthLabel(
                                          addMonthsToYearMonth(item.billingMonth, item.periodMonths - 1)
                                        )} (${item.periodMonths} Bulan)`
                                      : formatMonthLabel(item.billingMonth)}
                                    {parsedItemAmt > 0 ? (
                                      <>
                                        {' '}· Nominal{' '}
                                        <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                                          {formatRupiah(parsedItemAmt)}
                                        </span>{' '}
                                        (Akumulasi menjadi{' '}
                                        <span className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                                          {formatRupiah(itemHistory.approvedTotal + parsedItemAmt)}
                                        </span>
                                        )
                                      </>
                                    ) : (
                                      ' · Masukkan nominal untuk melihat total akumulasi.'
                                    )}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                                  {itemHistory.isSelectedMonthPaid &&
                                    itemHistory.nextSuggestedMonth !== item.billingMonth && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateAdminSplitItem(item.id, {
                                            billingMonth: itemHistory.nextSuggestedMonth,
                                          })
                                        }
                                        className="underline font-bold text-amber-800 dark:text-amber-300 cursor-pointer hover:text-sky-700 dark:hover:text-sky-300"
                                      >
                                        Bulan {formatMonthLabel(item.billingMonth)} sudah ada pembayaran — Sinkronkan ke{' '}
                                        {formatMonthLabel(itemHistory.nextSuggestedMonth)}
                                      </button>
                                    )}
                                  {itemHistory.latestTx && parsedItemAmt === 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateAdminSplitItem(item.id, {
                                          amount: formatNominalInput(itemHistory.latestTx!.amount),
                                        })
                                      }
                                      className="underline font-bold text-sky-700 dark:text-sky-300 cursor-pointer hover:text-emerald-700 dark:hover:text-emerald-300"
                                    >
                                      Gunakan nominal terakhir ({formatRupiah(itemHistory.latestTx.amount)})
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
              </div>
                );
              })()}

              <div
                ref={adminFormScrollRef}
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4"
              >
                {adminEditContext && (
                  <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 px-3.5 py-2.5 text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
                    <span className="font-bold">
                      {adminEditContext.mode === 'resubmit'
                        ? 'Mode Kirim Ulang Transaksi:'
                        : 'Mode Edit Transaksi:'}
                    </span>{' '}
                    {adminEditContext.splitGroupTxs && adminEditContext.splitGroupTxs.length > 0
                      ? `Anda dapat mengubah, menambah, atau menghapus kategori dalam transaksi Pisah ini (${adminEditContext.splitGroupTxs.length} kategori tersimpan).`
                      : 'Perubahan yang Anda simpan akan langsung memperbarui transaksi dan saldo akun terkait.'}
                  </div>
                )}

                {formError && (
                  <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3.5 text-sm text-red-700 dark:text-red-300">
                    {formError}
                  </div>
                )}

                {formSuccess && (
                  <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3.5 text-sm font-medium text-emerald-900 dark:text-emerald-200">
                    <p>{formSuccess}</p>
                  </div>
                )}

                {canSetCustomTransactionDateTime && (
                  <IndonesianDateTimePicker
                    dateText={adminTxDateText}
                    timeText={adminTxTimeText}
                    isCustom={adminTxDateTimeCustom}
                    onDateTextChange={(nextText, parsed: ParsedCalendarDate | null) => {
                      setAdminTxDateText(nextText);
                      setAdminTxDateTimeCustom(true);
                      if (parsed && (adminType === 'expense' || adminType === 'transfer')) {
                        setAdminMonth(
                          `${parsed.year}-${String(parsed.month).padStart(2, '0')}`
                        );
                      }
                    }}
                    onTimeTextChange={(nextText, _parsed: ParsedTime24h | null) => {
                      setAdminTxTimeText(nextText);
                      setAdminTxDateTimeCustom(true);
                    }}
                    onResetToNow={resetAdminTxDateTimeToNow}
                  />
                )}

                {adminType === 'transfer' ? (
                  <>
                    {isScopedCoordinator && assignedCoordinatorAccount && (
                      <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2.5 text-xs text-indigo-900 dark:text-indigo-200 leading-relaxed">
                        <strong>Pindah Buku Koordinator (1 Arah):</strong> Hanya dapat memindahkan dana dari akun{' '}
                        <strong>{getPaymentMethodLabel(assignedCoordinatorAccount)}</strong> menuju{' '}
                        <strong>Keu. RT</strong>.
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-end">
                      <div className="sm:col-span-5">
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          Dari Akun (Sumber)
                        </label>
                        {isScopedCoordinator && assignedCoordinatorAccount ? (
                          <div className="w-full min-h-[46px] px-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 text-slate-900 dark:text-slate-100 text-sm font-semibold flex items-center justify-between gap-2">
                            <span className="truncate">
                              {getPaymentMethodLabel(assignedCoordinatorAccount)}
                            </span>
                            <span className="font-mono-num text-xs text-indigo-700 dark:text-indigo-300 shrink-0">
                              {formatRupiah(
                                adminFormAccountSummaries.allById[assignedCoordinatorAccount]?.balance || 0
                              )}
                            </span>
                          </div>
                        ) : (
                          <DownwardSelect
                            value={transferFrom}
                            ariaLabel="Dari Akun"
                            onChange={(val) => {
                              const nextFrom = val as TransferEndpointId;
                              setFormError(null);
                              setTransferFrom(nextFrom);
                              const nextFromAccount = parseTransferEndpoint(nextFrom).accountId;
                              setAdminMethod(nextFromAccount);
                              if (nextFromAccount !== 'keu_rt') {
                                setTransferSourceTxIds([]);
                                setShowTransferLinker(false);
                              }
                              const validToIds = getGroupOptionValues(
                                buildTransferToGroups(
                                  nextFrom,
                                  adminFormAccountSummaries,
                                  adminFormKeuRtBreakdown,
                                  adminEditContext ? transferTo : undefined
                                )
                              ) as TransferEndpointId[];
                              if (nextFrom === transferTo || !validToIds.includes(transferTo)) {
                                const fallbackTo: TransferEndpointId =
                                  validToIds.find((id) => id !== nextFrom) || 'keu_rt_tunai';
                                setTransferTo(fallbackTo);
                                if (fallbackTo === 'keu_rt_bank') {
                                  setTransferPaymentMethod('transfer');
                                } else if (fallbackTo === 'keu_rt_tunai') {
                                  setTransferPaymentMethod('tunai');
                                }
                              }
                            }}
                            groups={buildTransferFromGroups(
                              adminFormAccountSummaries,
                              adminFormKeuRtBreakdown,
                              adminEditContext ? transferFrom : undefined
                            )}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                          />
                        )}
                      </div>

                      <div className="sm:col-span-1 flex justify-center">
                        {(() => {
                          const canSwapAdminTransfer =
                            !isScopedCoordinator &&
                            !isMultiDestinationTransfer &&
                            canSwapTransferPair(
                              transferFrom,
                              transferTo,
                              adminFormAccountSummaries,
                              adminFormKeuRtBreakdown
                            );
                          return (
                            <button
                              type="button"
                              disabled={!canSwapAdminTransfer}
                              onClick={() => {
                                if (!canSwapAdminTransfer) return;
                                const prevFrom = transferFrom;
                                const nextFrom = transferTo;
                                setFormError(null);
                                setTransferFrom(nextFrom);
                                setTransferTo(prevFrom);
                                const nextFromAccount = parseTransferEndpoint(nextFrom).accountId;
                                setAdminMethod(nextFromAccount);
                                if (nextFromAccount !== 'keu_rt') {
                                  setTransferSourceTxIds([]);
                                  setShowTransferLinker(false);
                                }
                                if (nextFrom === 'keu_rt_bank' || prevFrom === 'keu_rt_bank') {
                                  setTransferPaymentMethod('transfer');
                                } else if (
                                  nextFrom === 'keu_rt_tunai' ||
                                  prevFrom === 'keu_rt_tunai'
                                ) {
                                  setTransferPaymentMethod('tunai');
                                }
                              }}
                              title={
                                isScopedCoordinator
                                  ? 'Pindah buku koordinator hanya 1 arah ke Keu. RT'
                                  : isMultiDestinationTransfer
                                  ? 'Tukar akun tidak tersedia saat pindah buku ke beberapa akun tujuan sekaligus'
                                  : !canSwapAdminTransfer
                                  ? 'Tukar akun tidak tersedia untuk pasangan akun sumber/tujuan ini'
                                  : 'Tukar akun sumber & tujuan'
                              }
                              aria-label="Tukar akun sumber dan tujuan"
                              className="min-h-[42px] sm:min-h-[46px] px-3 sm:px-0 sm:w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-blue-600 dark:hover:bg-blue-600 hover:border-blue-600 dark:hover:border-blue-600 hover:text-white dark:hover:text-white active:bg-blue-700 active:border-blue-700 active:text-white disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white dark:disabled:hover:bg-slate-950 disabled:hover:border-slate-300 dark:disabled:hover:border-slate-700 disabled:hover:text-slate-600 dark:disabled:hover:text-slate-300 shadow-xs inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer touch-manipulation select-none active:scale-[0.98]"
                            >
                              <ArrowLeftRight className="w-4 h-4 shrink-0" />
                              <span className="sm:hidden">Tukar Akun</span>
                            </button>
                          );
                        })()}
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          {isMultiDestinationTransfer
                            ? `Ke Akun (Tujuan · ${linkedTransferAccountGroups.length} Akun Otomatis)`
                            : 'Ke Akun (Tujuan)'}
                        </label>
                        {isScopedCoordinator && assignedCoordinatorAccount ? (
                          <div className="w-full min-h-[46px] px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100 text-sm font-semibold flex items-center justify-between gap-2">
                            <span className="truncate">
                              {getPaymentMethodLabel('keu_rt')}
                            </span>
                            <span className="font-mono-num text-xs text-emerald-700 dark:text-emerald-300 shrink-0">
                              {formatRupiah(adminFormAccountSummaries.byId['keu_rt']?.balance || 0)}
                            </span>
                          </div>
                        ) : isMultiDestinationTransfer ? (
                          <div className="w-full min-h-[46px] px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/35 text-xs space-y-1">
                            {linkedTransferAccountGroups.map((g) => (
                              <div
                                key={g.accountId}
                                className="flex items-center justify-between gap-2"
                              >
                                <span className="font-semibold text-blue-900 dark:text-blue-200 truncate">
                                  {g.label}{' '}
                                  <span className="font-normal text-blue-700/80 dark:text-blue-300/80">
                                    ({g.txs.length} trx)
                                  </span>
                                </span>
                                <span className="font-mono-num font-bold text-blue-900 dark:text-blue-100 shrink-0">
                                  {formatRupiah(g.totalAmount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <DownwardSelect
                            value={transferTo}
                            ariaLabel="Ke Akun"
                            onChange={(val) => {
                              const nextTo = val as TransferEndpointId;
                              setFormError(null);
                              setTransferTo(nextTo);
                              if (nextTo === 'keu_rt_bank') {
                                setTransferPaymentMethod('transfer');
                              } else if (nextTo === 'keu_rt_tunai') {
                                setTransferPaymentMethod('tunai');
                              }
                            }}
                            groups={buildTransferToGroups(
                              effectiveTransferFromEndpoint,
                              adminFormAccountSummaries,
                              adminFormKeuRtBreakdown,
                              adminEditContext ? transferTo : undefined
                            )}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                          />
                        )}
                      </div>
                    </div>

                    {(() => {
                      const fromKind =
                        adminFormAccountSummaries.allById[effectiveTransferFromAccount]?.meta.kind;
                      const isRepaymentToFixedKeuRt =
                        fromKind === 'receivable' && transferToParsed.fixedChannel !== null;
                      const isDebtFundingToFixedKeuRt =
                        fromKind === 'liability' && transferToParsed.fixedChannel !== null;
                      return (
                        <div className="min-w-0">
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            {!isMultiDestinationTransfer && isKeuRtInternalChannelTransfer
                              ? 'Alur Pindah Buku Keu. RT'
                              : isRepaymentToFixedKeuRt
                              ? 'Metode Penerimaan Pelunasan (Sesuai Tujuan)'
                              : isDebtFundingToFixedKeuRt
                              ? 'Metode Penerimaan Dana Hutang (Sesuai Tujuan)'
                              : transferFromParsed.fixedChannel !== null
                              ? 'Metode Pembayaran (Sesuai Sumber)'
                              : 'Metode Pembayaran'}
                          </label>
                          {!isMultiDestinationTransfer && isKeuRtInternalChannelTransfer ? (
                            <div className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
                              <span>
                                {effectiveTransferFromChannel === 'transfer'
                                  ? 'Tarik Tunai · Keu. RT Bank → Keu. RT Tunai'
                                  : 'Setor Tunai · Keu. RT Tunai → Keu. RT Bank'}
                              </span>
                              <span className="font-mono-num text-xs text-blue-700 dark:text-blue-300">
                                Saldo Sumber:{' '}
                                {formatRupiah(transferBalanceCheck.availableMethodBalance)}
                              </span>
                            </div>
                          ) : isRepaymentToFixedKeuRt ? (
                            <div className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
                              <span>
                                {effectiveTransferToChannel === 'transfer'
                                  ? 'Transfer · Masuk ke Rekening Bank Keu. RT'
                                  : 'Tunai · Masuk ke Kas Tunai Keu. RT'}
                              </span>
                              <span className="font-mono-num text-xs text-emerald-700 dark:text-emerald-300">
                                Sisa Piutang:{' '}
                                {formatRupiah(
                                  adminFormAccountSummaries.allById[effectiveTransferFromAccount]?.balance ||
                                    0
                                )}
                              </span>
                            </div>
                          ) : isDebtFundingToFixedKeuRt ? (
                            <div className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
                              <span>
                                {effectiveTransferToChannel === 'transfer'
                                  ? 'Transfer · Masuk ke Rekening Bank Keu. RT'
                                  : 'Tunai · Masuk ke Kas Tunai Keu. RT'}
                              </span>
                              <span className="font-mono-num text-xs text-amber-800 dark:text-amber-300">
                                Sisa Hutang:{' '}
                                {formatRupiah(
                                  adminFormAccountSummaries.allById[effectiveTransferFromAccount]?.balance ||
                                    0
                                )}
                              </span>
                            </div>
                          ) : transferFromParsed.fixedChannel !== null ? (
                            <div className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-200 text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
                              <span>
                                {effectiveTransferFromChannel === 'transfer'
                                  ? 'Transfer (Rekening Bank Keu. RT)'
                                  : 'Tunai (Kas Tunai Keu. RT)'}
                              </span>
                              <span className="font-mono-num text-xs text-slate-600 dark:text-slate-300">
                                Saldo:{' '}
                                {formatRupiah(transferBalanceCheck.availableMethodBalance)}
                              </span>
                            </div>
                          ) : (
                            <DownwardSelect
                              value={transferPaymentMethod}
                              ariaLabel="Metode Pembayaran"
                              onChange={(val) => {
                                setFormError(null);
                                setTransferPaymentMethod(val as 'transfer' | 'tunai');
                              }}
                              options={[
                                {
                                  value: 'transfer',
                                  label: transferBalanceCheck.perMethodEnforced
                                    ? `Transfer (Saldo: ${formatRupiah(transferSourceBreakdown.transferBalance)})`
                                    : 'Transfer',
                                },
                                {
                                  value: 'tunai',
                                  label: transferBalanceCheck.perMethodEnforced
                                    ? `Tunai (Saldo: ${formatRupiah(transferSourceBreakdown.tunaiBalance)})`
                                    : 'Tunai',
                                },
                              ]}
                              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                            />
                          )}
                        </div>
                      );
                    })()}

                    {/* Tautkan ke Transaksi Kegiatan (Opsional) — 1 atau beberapa transaksi */}
                    {canRecordIncomeOrVerify &&
                      (() => {
                        const toKind = adminFormAccountSummaries.allById[effectiveTransferToAccount]?.meta.kind;
                        const isActivityFriendlyTransfer =
                          effectiveTransferFromAccount === 'keu_rt' &&
                          effectiveTransferToAccount !== 'keu_rt' &&
                          toKind !== 'receivable' &&
                          toKind !== 'liability';
                        const showLinkerForSource = adminEditContext
                          ? isActivityFriendlyTransfer
                          : effectiveTransferFromAccount === 'keu_rt';
                        if (
                          transferSourceTxIds.length === 0 &&
                          (!showLinkerForSource || linkableActivityTransactions.length === 0)
                        ) {
                          return null;
                        }

                        const selectedSet = new Set(transferSourceTxIds);
                        const selectedTxs = linkableActivityTransactions.filter((t) =>
                          selectedSet.has(t.id)
                        );
                        const selectedTotal = selectedTxs.reduce((sum, t) => sum + t.amount, 0);
                        const matchingTargetTxs = linkableActivityTransactions.filter(
                          (t) => findActivityForTransaction(t)?.accountId === effectiveTransferToAccount
                        );
                        const searchLower = transferLinkerSearch.trim().toLowerCase();
                        const filteredCandidates = searchLower
                          ? linkableActivityTransactions.filter((t) => {
                              const haystack = [
                                t.residentName,
                                t.houseBlock,
                                getCategoryLabel(t.category),
                                formatMonthLabel(t.billingMonth),
                                getTransactionDisplayTitle(t),
                              ]
                                .join(' ')
                                .toLowerCase();
                              return haystack.includes(searchLower);
                            })
                          : linkableActivityTransactions;

                        return (
                          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 overflow-hidden">
                            <button
                              type="button"
                              onClick={() => setShowTransferLinker((prev) => !prev)}
                              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/80 dark:hover:bg-slate-900/70 transition-colors cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Link2
                                  className={`w-4 h-4 shrink-0 ${
                                    selectedTxs.length > 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                />
                                <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
                                  Tautkan ke Transaksi Kegiatan (Opsional)
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {selectedTxs.length > 0 ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold font-mono-num">
                                    {selectedTxs.length} dipilih · {formatRupiah(selectedTotal)}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[11px] font-semibold">
                                    {linkableActivityTransactions.length} belum pindah buku
                                  </span>
                                )}
                                <ChevronDown
                                  className={`w-4 h-4 text-slate-500 transition-transform ${
                                    showTransferLinker ? 'rotate-180' : ''
                                  }`}
                                />
                              </div>
                            </button>

                            {!showTransferLinker && selectedTxs.length > 0 && (
                              <div className="px-3.5 pb-2.5 pt-0.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-200/70 dark:border-slate-800/70">
                                <span className="truncate">
                                  Tertaut:{' '}
                                  <strong className="text-slate-800 dark:text-slate-100">
                                    {selectedTxs
                                      .slice(0, 2)
                                      .map(
                                        (t) =>
                                          `${t.residentName || getCategoryLabel(t.category)} (${formatRupiah(
                                            t.amount
                                          )})`
                                      )
                                      .join(', ')}
                                    {selectedTxs.length > 2
                                      ? ` +${selectedTxs.length - 2} lainnya`
                                      : ''}
                                  </strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => applyLinkedTransferSelection([])}
                                  className="text-red-600 dark:text-red-400 font-semibold hover:underline cursor-pointer shrink-0"
                                >
                                  Lepas Tautan
                                </button>
                              </div>
                            )}

                            {showTransferLinker && (
                              <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-900/50">
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                  Pilih satu atau beberapa penerimaan kegiatan —{' '}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    Akun Tujuan
                                  </strong>{' '}
                                  otomatis mengikuti kegiatan yang dipilih dan tombol{' '}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    PINDAH BUKU?
                                  </strong>{' '}
                                  di Daftar Transaksi berubah menjadi hijau{' '}
                                  <strong className="text-emerald-700 dark:text-emerald-400">
                                    Pindah Buku
                                  </strong>
                                  .
                                </p>

                                {linkableActivityTransactions.length > 4 && (
                                  <div className="relative">
                                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                    <input
                                      type="text"
                                      value={transferLinkerSearch}
                                      onChange={(e) => setTransferLinkerSearch(e.target.value)}
                                      placeholder="Cari nama warga, kategori kegiatan, atau bulan..."
                                      className="w-full min-h-[36px] pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                                    />
                                  </div>
                                )}

                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <div className="flex flex-wrap items-center gap-2">
                                    {matchingTargetTxs.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          applyLinkedTransferSelection(
                                            matchingTargetTxs.map((t) => t.id)
                                          )
                                        }
                                        className="px-2 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                                      >
                                        Pilih Semua {getPaymentMethodLabel(effectiveTransferToAccount)} (
                                        {matchingTargetTxs.length})
                                      </button>
                                    )}
                                    {selectedTxs.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => applyLinkedTransferSelection([])}
                                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                      >
                                        Bersihkan ({selectedTxs.length})
                                      </button>
                                    )}
                                  </div>
                                  {selectedTxs.length > 0 && selectedTotal !== parsedAdminAmount && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAdminAmount(formatNominalInput(selectedTotal))
                                      }
                                      className="text-emerald-700 dark:text-emerald-400 font-bold underline cursor-pointer"
                                    >
                                      Samakan Nominal ({formatRupiah(selectedTotal)})
                                    </button>
                                  )}
                                </div>

                                {isMultiDestinationTransfer && (
                                  <div className="rounded-lg bg-blue-50 dark:bg-blue-950/45 border border-blue-200 dark:border-blue-800 px-2.5 py-2 text-[11px] text-blue-800 dark:text-blue-200 leading-snug">
                                    <strong>Multi-Akun Otomatis:</strong> Transaksi yang dipilih berasal dari{' '}
                                    <strong>{linkedTransferAccountGroups.length} akun kegiatan berbeda</strong>. Saat
                                    disimpan, aplikasi otomatis memecahnya menjadi{' '}
                                    <strong>{linkedTransferAccountGroups.length} transaksi Pindah Buku</strong> sesuai
                                    akun tujuan masing-masing (
                                    {linkedTransferAccountGroups
                                      .map((g) => `${g.label}: ${formatRupiah(g.totalAmount)}`)
                                      .join(' · ')}
                                    ).
                                  </div>
                                )}

                                {linkedTransferMismatchedGroups.length > 0 && (
                                  <div className="rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 px-2.5 py-2 text-[11px] text-amber-800 dark:text-amber-200 leading-snug">
                                    <strong>Akun Tujuan Tidak Sesuai:</strong> Terdapat tautan milik{' '}
                                    <strong>
                                      {linkedTransferMismatchedGroups.map((g) => g.label).join(', ')}
                                    </strong>
                                    , padahal Akun Tujuan saat ini adalah{' '}
                                    <strong>{getPaymentMethodLabel(effectiveTransferToAccount)}</strong>. Lepas
                                    centang transaksi tersebut agar dana tidak masuk ke akun yang salah.
                                  </div>
                                )}

                                {filteredCandidates.length === 0 ? (
                                  <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-3">
                                    Tidak ada transaksi kegiatan yang cocok.
                                  </p>
                                ) : (
                                  <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                                    {filteredCandidates.map((cand) => {
                                      const checked = selectedSet.has(cand.id);
                                      const candActivity = findActivityForTransaction(cand);
                                      const candAccountId = candActivity?.accountId || null;
                                      const matchesTarget =
                                        Boolean(candAccountId) &&
                                        candAccountId === effectiveTransferToAccount;
                                      const disabledInEditMode =
                                        Boolean(adminEditContext) &&
                                        Boolean(candAccountId) &&
                                        candAccountId !== effectiveTransferToAccount &&
                                        !checked;
                                      const candChannel = getTransactionPaymentChannel(cand);
                                      return (
                                        <label
                                          key={cand.id}
                                          className={`flex items-center justify-between gap-2.5 px-3 py-2 transition-colors ${
                                            disabledInEditMode
                                              ? 'opacity-50 cursor-not-allowed bg-slate-50/70 dark:bg-slate-900/40'
                                              : checked
                                              ? 'bg-emerald-50/80 dark:bg-emerald-950/35 cursor-pointer'
                                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer'
                                          }`}
                                        >
                                          <div className="flex items-start gap-2.5 min-w-0">
                                            <input
                                              type="checkbox"
                                              checked={checked}
                                              disabled={disabledInEditMode}
                                              onChange={() => {
                                                if (disabledInEditMode) return;
                                                const nextIds = checked
                                                  ? transferSourceTxIds.filter(
                                                      (id) => id !== cand.id
                                                    )
                                                  : [...transferSourceTxIds, cand.id];
                                                applyLinkedTransferSelection(nextIds);
                                              }}
                                              className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 accent-emerald-600 cursor-pointer disabled:cursor-not-allowed shrink-0"
                                            />
                                            <div className="min-w-0">
                                              <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                                  {cand.residentName || 'Umum'}
                                                  {cand.houseBlock ? ` (${cand.houseBlock})` : ''}
                                                </span>
                                                {candAccountId && (
                                                  <span
                                                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold leading-none ${
                                                      matchesTarget
                                                        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
                                                        : 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                                                    }`}
                                                  >
                                                    → {getPaymentMethodLabel(candAccountId)}
                                                  </span>
                                                )}
                                              </div>
                                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                                {getCategoryLabel(cand.category)} ·{' '}
                                                {formatMonthLabel(cand.billingMonth)} ·{' '}
                                                {candChannel === 'transfer' ? 'Transfer' : 'Tunai'}
                                              </p>
                                            </div>
                                          </div>
                                          <span className="text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                                            {formatRupiah(cand.amount)}
                                          </span>
                                        </label>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          {isMultiDestinationTransfer ? 'Total Nominal Gabungan (Rp)' : 'Nominal (Rp)'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          readOnly={isMultiDestinationTransfer}
                          placeholder="0"
                          value={
                            isMultiDestinationTransfer
                              ? formatNominalInput(
                                  linkedTransferAccountGroups.reduce((s, g) => s + g.totalAmount, 0)
                                )
                              : adminAmount
                          }
                          onChange={(e) => {
                            if (isMultiDestinationTransfer) return;
                            setAdminAmount(formatNominalInput(e.target.value));
                          }}
                          className={`w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-sm font-mono-num ${
                            isMultiDestinationTransfer
                              ? 'bg-slate-100 dark:bg-slate-900/70 cursor-not-allowed'
                              : 'bg-white dark:bg-slate-950'
                          }`}
                        />
                        {isMultiDestinationTransfer && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                            Nominal mengikuti total rincian tiap akun tujuan yang ditautkan.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          Bulan Buku
                        </label>
                        <input
                          type="month"
                          value={adminMonth}
                          onChange={(e) => setAdminMonth(e.target.value)}
                          required
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                        />
                      </div>
                    </div>

                    {/* Live Impact Preview */}
                    {(() => {
                      const fromSummary = adminFormAccountSummaries.allById[effectiveTransferFromAccount];
                      const toSummary = adminFormAccountSummaries.allById[effectiveTransferToAccount];
                      const fromBalance = fromSummary?.balance || 0;
                      const fromBalanceLabel = fromSummary?.meta.balanceLabel || 'Saldo';
                      const fromAccountTitle =
                        effectiveTransferFromEndpoint === 'keu_rt_bank'
                          ? 'Keu. RT · Bank'
                          : effectiveTransferFromEndpoint === 'keu_rt_tunai'
                          ? 'Keu. RT · Tunai'
                          : getPaymentMethodLabel(effectiveTransferFromAccount);
                      const toBalance = toSummary?.balance || 0;
                      const toBalanceLabel = toSummary?.meta.balanceLabel || 'Saldo';
                      const toAccountTitle =
                        effectiveTransferToEndpoint === 'keu_rt_bank'
                          ? 'Keu. RT · Bank'
                          : effectiveTransferToEndpoint === 'keu_rt_tunai'
                          ? 'Keu. RT · Tunai'
                          : getPaymentMethodLabel(effectiveTransferToAccount);

                      const fromMethodBalance = transferBalanceCheck.availableMethodBalance;
                      const fromMethodLabel =
                        effectiveTransferFromEndpoint === 'keu_rt_bank'
                          ? 'Bank'
                          : effectiveTransferFromEndpoint === 'keu_rt_tunai'
                          ? 'Tunai'
                          : transferBalanceCheck.channelLabel;
                      const toMethodBalance =
                        effectiveTransferToChannel === 'transfer'
                          ? transferDestBreakdown.transferBalance
                          : transferDestBreakdown.tunaiBalance;
                      const toMethodLabel =
                        effectiveTransferToEndpoint === 'keu_rt_bank'
                          ? 'Bank'
                          : effectiveTransferToEndpoint === 'keu_rt_tunai'
                          ? 'Tunai'
                          : effectiveTransferToChannel === 'transfer'
                          ? 'Transfer'
                          : 'Tunai';
                      const effectiveTransferTotal = isMultiDestinationTransfer
                        ? linkedTransferAccountGroups.reduce((s, g) => s + g.totalAmount, 0)
                        : parsedAdminAmount;
                      const effectiveFromDelta = isMultiDestinationTransfer
                        ? -effectiveTransferTotal
                        : transferPreviewSpecs.fromDelta;
                      const previewIsInternalChannel =
                        !isMultiDestinationTransfer && isKeuRtInternalChannelTransfer;
                      const showTransferDeltaPreview = !submitting && effectiveTransferTotal > 0;
                      const transferNotEnough =
                        showTransferDeltaPreview &&
                        (!transferBalanceCheck.sufficient ||
                          (isMultiDestinationTransfer &&
                            transferBalanceCheck.perMethodEnforced &&
                            effectiveTransferTotal > fromMethodBalance));
                      const transferDestInvalid =
                        showTransferDeltaPreview && !isMultiDestinationTransfer && !transferDestDebtCheck.valid;
                      const transferHasBlockingError = transferNotEnough || transferDestInvalid;

                      return (
                        <div
                          className={`rounded-xl border p-3.5 space-y-2 text-xs ${
                            transferHasBlockingError
                              ? 'bg-red-50/80 dark:bg-red-950/30 border-red-300 dark:border-red-800'
                              : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <p className="font-bold text-slate-800 dark:text-slate-200">
                            Pratinjau Dampak Saldo Akun
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div
                              className={`rounded-lg bg-white dark:bg-slate-900 border p-2.5 ${
                                transferNotEnough
                                  ? 'border-red-300 dark:border-red-800'
                                  : 'border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                {fromAccountTitle} ·{' '}
                                {previewIsInternalChannel
                                  ? `Saldo ${fromMethodLabel}`
                                  : fromBalanceLabel}
                              </p>
                              {previewIsInternalChannel ? (
                                <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                  {formatRupiah(fromMethodBalance)}
                                  {showTransferDeltaPreview && (
                                    <span
                                      className={
                                        transferNotEnough
                                          ? ' text-red-600 dark:text-red-400'
                                          : ' text-rose-600 dark:text-rose-400'
                                      }
                                    >
                                      {' '}→ {formatRupiah(fromMethodBalance - effectiveTransferTotal)}
                                    </span>
                                  )}
                                </p>
                              ) : (
                                <>
                                  <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                    {formatRupiah(fromBalance)}
                                    {showTransferDeltaPreview && (
                                      <span
                                        className={
                                          transferNotEnough
                                            ? ' text-red-600 dark:text-red-400'
                                            : effectiveFromDelta >= 0
                                            ? ' text-emerald-700 dark:text-emerald-400'
                                            : ' text-rose-600 dark:text-rose-400'
                                        }
                                      >
                                        {' '}→{' '}
                                        {formatRupiah(fromBalance + effectiveFromDelta)}
                                      </span>
                                    )}
                                  </p>
                                  {transferBalanceCheck.perMethodEnforced && (
                                    <p className="mt-1 text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                                      Saldo {fromMethodLabel}:{' '}
                                      <span className="font-bold">
                                        {formatRupiah(fromMethodBalance)}
                                      </span>
                                      {showTransferDeltaPreview && (
                                        <span
                                          className={
                                            transferNotEnough
                                              ? ' font-bold text-red-600 dark:text-red-400'
                                              : ' font-bold text-rose-600 dark:text-rose-400'
                                          }
                                        >
                                          {' '}→ {formatRupiah(fromMethodBalance - effectiveTransferTotal)}
                                        </span>
                                      )}
                                    </p>
                                  )}
                                </>
                              )}
                            </div>
                            {isMultiDestinationTransfer ? (
                              <div className="space-y-2">
                                {linkedTransferAccountGroups.map((group) => {
                                  const gSummary = adminFormAccountSummaries.allById[group.accountId];
                                  const gBalance = gSummary?.balance || 0;
                                  const gBalanceLabel = gSummary?.meta.balanceLabel || 'Saldo';
                                  return (
                                    <div
                                      key={group.accountId}
                                      className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5"
                                    >
                                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                        {group.label} · {gBalanceLabel}{' '}
                                        <span className="font-normal">({group.txs.length} trx)</span>
                                      </p>
                                      <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                        {formatRupiah(gBalance)}
                                        {!submitting && group.totalAmount > 0 && (
                                          <span className="text-emerald-700 dark:text-emerald-400">
                                            {' '}→ {formatRupiah(gBalance + group.totalAmount)}
                                          </span>
                                        )}
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div
                                className={`rounded-lg bg-white dark:bg-slate-900 border p-2.5 ${
                                  transferDestInvalid
                                    ? 'border-red-300 dark:border-red-800'
                                    : 'border-slate-200 dark:border-slate-800'
                                }`}
                              >
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {toAccountTitle} ·{' '}
                                  {isKeuRtInternalChannelTransfer
                                    ? `Saldo ${toMethodLabel}`
                                    : toBalanceLabel}
                                </p>
                                {isKeuRtInternalChannelTransfer ? (
                                  <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                    {formatRupiah(toMethodBalance)}
                                    {showTransferDeltaPreview && (
                                      <span className=" text-emerald-700 dark:text-emerald-400">
                                        {' '}→ {formatRupiah(toMethodBalance + parsedAdminAmount)}
                                      </span>
                                    )}
                                  </p>
                                ) : (
                                  <>
                                    <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                      {formatRupiah(toBalance)}
                                      {showTransferDeltaPreview && (
                                        <span
                                          className={
                                            transferDestInvalid
                                              ? ' text-red-600 dark:text-red-400'
                                              : transferPreviewSpecs.toDelta >= 0
                                              ? ' text-emerald-700 dark:text-emerald-400'
                                              : ' text-rose-600 dark:text-rose-400'
                                          }
                                        >
                                          {' '}→{' '}
                                          {formatRupiah(toBalance + transferPreviewSpecs.toDelta)}
                                        </span>
                                      )}
                                    </p>
                                    {(effectiveTransferToEndpoint === 'keu_rt_bank' ||
                                      effectiveTransferToEndpoint === 'keu_rt_tunai') && (
                                      <p className="mt-1 text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                                        Saldo {toMethodLabel}:{' '}
                                        <span className="font-bold">
                                          {formatRupiah(toMethodBalance)}
                                        </span>
                                        {showTransferDeltaPreview && (
                                          <span className=" font-bold text-emerald-700 dark:text-emerald-400">
                                            {' '}→ {formatRupiah(toMethodBalance + parsedAdminAmount)}
                                          </span>
                                        )}
                                      </p>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                          {transferNotEnough && transferBalanceCheck.errorMessage && (
                            <div className="rounded-lg bg-red-100/80 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-red-700 dark:text-red-300 font-semibold flex items-start gap-2 leading-snug">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>
                                {transferBalanceCheck.errorMessage} Transaksi pindah buku tidak
                                dapat dilakukan.
                              </span>
                            </div>
                          )}
                          {transferDestInvalid && transferDestDebtCheck.errorMessage && (
                            <div className="rounded-lg bg-red-100/80 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-red-700 dark:text-red-300 font-semibold flex items-start gap-2 leading-snug">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>
                                {transferDestDebtCheck.errorMessage} Pelunasan tidak boleh melebihi
                                sisa kewajiban.
                              </span>
                            </div>
                          )}
                          {!transferHasBlockingError && isMultiDestinationTransfer && (
                            <p className="text-[11px] font-medium text-blue-700 dark:text-blue-300 leading-snug">
                              Tercatat otomatis sebagai{' '}
                              <strong>
                                {linkedTransferAccountGroups.length} transaksi Pindah Buku terpisah
                              </strong>{' '}
                              dari <strong>{fromAccountTitle}</strong> ke{' '}
                              <strong>
                                {linkedTransferAccountGroups.map((g) => g.label).join(' & ')}
                              </strong>{' '}
                              sesuai rincian kegiatan masing-masing pada Riwayat Transaksi.
                            </p>
                          )}
                          {!transferHasBlockingError && !isMultiDestinationTransfer && isKeuRtInternalChannelTransfer && (
                            <p className="text-[11px] font-medium text-blue-700 dark:text-blue-300 leading-snug">
                              Total saldo <strong>Keu. RT</strong> tetap{' '}
                              <strong className="font-mono-num">
                                {formatRupiah(adminFormKeuRtBreakdown.totalBalance)}
                              </strong>{' '}
                              (perpindahan internal antara <strong>{fromAccountTitle}</strong> dan{' '}
                              <strong>{toAccountTitle}</strong>).
                            </p>
                          )}
                          {!transferHasBlockingError && !isMultiDestinationTransfer && !isKeuRtInternalChannelTransfer && (
                            <>
                              {toSummary?.meta.kind === 'receivable' ? (
                                <p className="text-[11px] font-medium text-sky-800 dark:text-sky-300 leading-snug">
                                  <strong>Pemberian Pinjaman ke Pihak ke-3 (Aset RT):</strong> Kas{' '}
                                  <strong>{fromAccountTitle}</strong> berpindah menjadi piutang di
                                  akun <strong>{toAccountTitle}</strong>, sehingga{' '}
                                  <strong>
                                    Total Aset RT tetap {formatRupiah(adminFormAccountSummaries.totalAssets)}
                                  </strong>{' '}
                                  (tidak mengurangi aset sebagai biaya pengeluaran).
                                </p>
                              ) : fromSummary?.meta.kind === 'receivable' ? (
                                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 leading-snug">
                                  <strong>Pengembalian / Pelunasan Pinjaman:</strong> Sisa piutang{' '}
                                  <strong>{fromAccountTitle}</strong> berkurang dan dana kembali
                                  masuk ke <strong>{toAccountTitle}</strong>. Total Aset RT tetap{' '}
                                  <strong className="font-mono-num">
                                    {formatRupiah(adminFormAccountSummaries.totalAssets)}
                                  </strong>
                                  .
                                </p>
                              ) : fromSummary?.meta.kind === 'liability' ? (
                                <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300 leading-snug">
                                  <strong>Hutang / Talangan dari {fromAccountTitle}:</strong> Saldo{' '}
                                  <strong>{toAccountTitle}</strong> bertambah agar mencukupi
                                  kebutuhan pengeluaran, sekaligus tercatat sebagai{' '}
                                  <strong>Sisa Hutang (Kewajiban RT)</strong> di akun{' '}
                                  <strong>{fromAccountTitle}</strong>.
                                </p>
                              ) : toSummary?.meta.kind === 'liability' ? (
                                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 leading-snug">
                                  <strong>Pelunasan Hutang ke {toAccountTitle}:</strong> Saldo{' '}
                                  <strong>{fromAccountTitle}</strong> berkurang dan{' '}
                                  <strong>Sisa Hutang (Kewajiban RT)</strong> di akun{' '}
                                  <strong>{toAccountTitle}</strong> berkurang sesuai nominal yang
                                  dibayarkan.
                                </p>
                              ) : (
                                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 leading-snug">
                                  Tercatat sebagai <strong>1 transaksi Pindah Buku</strong> dari{' '}
                                  <strong>{fromAccountTitle}</strong> ke{' '}
                                  <strong>{toAccountTitle}</strong> pada Riwayat Transaksi.
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      );
                    })()}

                    <div>
                      <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        {accountSummaries.allById[effectiveTransferToAccount]?.meta.kind ===
                        'receivable'
                          ? 'Keterangan Pinjaman / Nama Pihak ke-3 (Opsional)'
                          : accountSummaries.allById[effectiveTransferFromAccount]?.meta.kind ===
                            'receivable'
                          ? 'Keterangan Pengembalian Pinjaman (Opsional)'
                          : accountSummaries.allById[effectiveTransferFromAccount]?.meta.kind ===
                            'liability'
                          ? 'Keterangan Hutang / Nama Pemberi Talangan (Opsional)'
                          : accountSummaries.allById[effectiveTransferToAccount]?.meta.kind ===
                            'liability'
                          ? 'Keterangan Pelunasan Hutang (Opsional)'
                          : 'Keterangan Pindah Buku (Opsional)'}
                      </label>
                      <input
                        type="text"
                        maxLength={110}
                        placeholder={
                          accountSummaries.allById[effectiveTransferToAccount]?.meta.kind ===
                          'receivable'
                            ? 'Contoh: Pinjaman ke RW 20 / Nama Pihak ke-3'
                            : accountSummaries.allById[effectiveTransferFromAccount]?.meta.kind ===
                              'receivable'
                            ? 'Contoh: Pelunasan / cicilan ke-1 dari Pihak ke-3'
                            : accountSummaries.allById[effectiveTransferFromAccount]?.meta.kind ===
                              'liability'
                            ? 'Contoh: Talangan Bendahara / Hutang ke Pihak ke-3'
                            : accountSummaries.allById[effectiveTransferToAccount]?.meta.kind ===
                              'liability'
                            ? 'Contoh: Pelunasan hutang talangan ke Pihak ke-3'
                            : transferPreviewSpecs.defaultTitle
                        }
                        value={adminTitle}
                        onChange={(e) => setAdminTitle(e.target.value)}
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        Catatan (Opsional)
                      </label>
                      <input
                        type="text"
                        maxLength={250}
                        value={adminNotes}
                        onChange={(e) => setAdminNotes(e.target.value)}
                        placeholder={
                          accountSummaries.allById[effectiveTransferToAccount]?.meta.kind ===
                          'receivable'
                            ? 'Keperluan pinjaman, tenggat pengembalian, atau no. referensi transfer'
                            : accountSummaries.allById[effectiveTransferFromAccount]?.meta.kind ===
                              'liability'
                            ? 'Nama pihak pemberi talangan/hutang, keperluan, atau rencana pengembalian'
                            : 'Nomor referensi transfer / keterangan pindah buku'
                        }
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                    </div>
                  </>
                ) : adminType === 'income' ? (
                  <>
                    {/* 1. Nama Warga & Metode Pembayaran */}
                    {(() => {
                      const isLegacyIncomeAccount =
                        Boolean(adminEditContext) &&
                        normalizeTransferAccount(adminMethod) !== 'keu_rt';
                      const incomeMethodValue = isLegacyIncomeAccount
                        ? adminMethod
                        : adminMethod === 'transfer' || adminMethod === 'bank'
                        ? 'transfer'
                        : 'tunai';
                      const residentEmptyLabel = adminIncomeHasIuranRt
                        ? 'Ketik atau pilih nama warga...'
                        : '— Umum / Pengurus RT —';
                      const residentOptions = [
                        ...(adminIncomeHasIuranRt
                          ? []
                          : [{ value: '', label: '— Umum / Pengurus RT —' }]),
                        ...(includeNonParticipantResidents
                          ? []
                          : duesParticipantResidentList.map((r) => ({
                              value: r.uid,
                              label: `${r.displayName} (${r.houseBlock || '-'})`,
                            }))),
                      ];
                      return (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                          <div className="min-w-0">
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                              Nama Warga
                            </label>
                            <DownwardSelect
                              value={adminResidentUid}
                              ariaLabel="Nama Warga"
                              searchable
                              searchPlaceholder="Ketik nama warga atau blok..."
                              menuHeader={adminResidentDropdownHeader}
                              placeholder={residentEmptyLabel}
                              onChange={(val) => {
                                setFormError(null);
                                setAdminResidentUid(val);
                                const nextRes =
                                  allAdminResidentList.find((r) => r.uid === val) || null;
                                setAdminSplitDraft((prev) => ({
                                  ...prev,
                                  items: prev.items.map((it) =>
                                    getSyncedSplitItemForResident(it, nextRes, currentMonth)
                                  ),
                                }));
                              }}
                              options={residentOptions}
                              groups={adminResidentSelectGroups}
                              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                            />
                          </div>

                          <div className="min-w-0">
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                              Metode Pembayaran
                            </label>
                            <DownwardSelect
                              value={incomeMethodValue}
                              ariaLabel="Metode Pembayaran"
                              onChange={(val) => {
                                const nextMethod = val as PaymentMethod;
                                setAdminMethod(nextMethod);
                                setAccountManuallyEdited(true);
                              }}
                              options={[
                                { value: 'tunai', label: 'Tunai' },
                                { value: 'transfer', label: 'Transfer' },
                                ...(isLegacyIncomeAccount
                                  ? [
                                      {
                                        value: adminMethod,
                                        label: getPaymentMethodLabel(adminMethod),
                                      },
                                    ]
                                  : []),
                              ]}
                              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                            />
                          </div>
                        </div>
                      );
                    })()}

                    {/* 2. Rekening RT + Salin Rekening (hanya muncul saat Transfer) */}
                    {(adminMethod === 'transfer' || adminMethod === 'bank') &&
                      rtSettings.bankAccountNumber && (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-snug">
                            Rekening RT: {rtSettings.bankName || 'Bank'}{' '}
                            <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                              {rtSettings.bankAccountNumber}
                            </span>{' '}
                            an. {rtSettings.bankAccountHolder || 'Kas RT'}
                          </p>
                          <button
                            type="button"
                            onClick={() => triggerActionClick('copy', () => void handleCopyAccount())}
                            className={`w-full sm:w-auto min-h-[40px] sm:min-h-[42px] px-3.5 rounded-xl border font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap shrink-0 cursor-pointer touch-manipulation select-none active:scale-[0.98] ${
                              copiedBank || clickedAction === 'copy'
                                ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                                : 'bg-white dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                            }`}
                          >
                            {copiedBank ? (
                              <>
                                <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white shrink-0" />
                                <span>Disalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                                <span>Salin Rekening</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}

                    {/* 3. Blok-Blok Pembayaran Kategori (1..N) */}
                    <div className="space-y-3">
                      {adminSplitDraft.items.map((item, idx) => {
                        const itemIsIuran = isResidentDuesCategory(item.category);
                        const itemMonthSummary =
                          itemIsIuran && selectedAdminResident
                            ? getResidentMonthDuesSummary(
                                selectedAdminResident,
                                adminEditBaseTransactions,
                                item.billingMonth
                              )
                            : null;
                        const showCustomTitleField =
                          adminSplitDraft.items.length === 1 &&
                          (!itemIsIuran || Boolean(adminEditContext));

                        return (
                          <div
                            key={item.id}
                            className="rounded-2xl border border-slate-300/90 dark:border-slate-700 bg-white dark:bg-slate-900/50 p-3.5 sm:p-4 space-y-3"
                          >
                            {adminSplitDraft.items.length > 1 && (
                              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                                  Kategori #{idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAdminSplitItem(item.id)}
                                  aria-label={`Hapus kategori #${idx + 1}`}
                                  className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:border-red-200 dark:hover:border-red-800 hover:text-red-600 dark:hover:text-red-400 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                              <div className="min-w-0">
                                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                                  Kategori
                                </label>
                                <DownwardSelect
                                  value={item.category}
                                  ariaLabel={`Kategori Pembayaran ${idx + 1}`}
                                  onChange={(val) => {
                                    const nextCat = val as TransactionCategory;
                                    const wasIuran = isResidentDuesCategory(item.category);
                                    const baseUpdatedItem: SplitDuesItem = {
                                      ...item,
                                      category: nextCat,
                                      amount: wasIuran ? '' : item.amount,
                                    };
                                    const syncedItem = getSyncedSplitItemForResident(
                                      baseUpdatedItem,
                                      selectedAdminResident,
                                      currentMonth
                                    );
                                    handleUpdateAdminSplitItem(item.id, {
                                      category: syncedItem.category,
                                      billingMonth: syncedItem.billingMonth,
                                      amount: syncedItem.amount,
                                    });
                                  }}
                                  groups={adminIncomeSelectGroups}
                                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                                />
                                {getCategoryDescription(item.category) && (
                                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                    {getCategoryDescription(item.category)}
                                  </p>
                                )}
                              </div>

                              <div className="min-w-0">
                                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                                  Catatan Tambahan (Opsional)
                                </label>
                                <input
                                  type="text"
                                  maxLength={250}
                                  placeholder="Nomor kwitansi, nama pihak terkait, atau catatan"
                                  value={item.notes}
                                  onChange={(e) =>
                                    handleUpdateAdminSplitItem(item.id, { notes: e.target.value })
                                  }
                                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                                />
                              </div>
                            </div>

                            {showCustomTitleField && (
                              <div className="min-w-0">
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                  Keterangan Transaksi (Opsional)
                                </label>
                                <input
                                  type="text"
                                  maxLength={110}
                                  placeholder="Kosongkan untuk keterangan otomatis"
                                  value={adminTitle}
                                  onChange={(e) => {
                                    setAdminTitle(e.target.value);
                                    setTitleManuallyEdited(Boolean(e.target.value.trim()));
                                  }}
                                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs sm:text-sm"
                                />
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                              <div className="min-w-0">
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                  {itemIsIuran ? 'Mulai Bulan Tagihan' : 'Mulai Bulan Pembayaran'}
                                </label>
                                <input
                                  type="month"
                                  value={item.billingMonth}
                                  onChange={(e) => {
                                    const nextMonth = e.target.value;
                                    setFormError(null);
                                    if (itemIsIuran && selectedAdminResident) {
                                      const nextTarget = calculatePeriodDuesTarget(
                                        selectedAdminResident,
                                        adminEditBaseTransactions,
                                        nextMonth,
                                        item.periodMonths
                                      );
                                      handleUpdateAdminSplitItem(item.id, {
                                        billingMonth: nextMonth,
                                        amount:
                                          nextTarget.totalAmount > 0
                                            ? formatNominalInput(nextTarget.totalAmount)
                                            : '',
                                      });
                                    } else {
                                      handleUpdateAdminSplitItem(item.id, {
                                        billingMonth: nextMonth,
                                      });
                                    }
                                  }}
                                  required
                                  className="w-full max-w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs sm:text-sm"
                                />
                              </div>

                              <div className="min-w-0">
                                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                  Periode Pembayaran
                                </label>
                                <DownwardSelect
                                  value={String(item.periodMonths)}
                                  ariaLabel={`Periode Pembayaran ${idx + 1}`}
                                  onChange={(val) => {
                                    const nextPeriod = Number(val) || 1;
                                    setFormError(null);
                                    if (itemIsIuran && selectedAdminResident) {
                                      const nextTarget = calculatePeriodDuesTarget(
                                        selectedAdminResident,
                                        adminEditBaseTransactions,
                                        item.billingMonth,
                                        nextPeriod
                                      );
                                      handleUpdateAdminSplitItem(item.id, {
                                        periodMonths: nextPeriod,
                                        amount:
                                          nextTarget.totalAmount > 0
                                            ? formatNominalInput(nextTarget.totalAmount)
                                            : '',
                                      });
                                    } else {
                                      handleUpdateAdminSplitItem(item.id, {
                                        periodMonths: nextPeriod,
                                      });
                                    }
                                  }}
                                  options={Array.from({ length: 12 }, (_, mIdx) => {
                                    const mCount = mIdx + 1;
                                    return {
                                      value: String(mCount),
                                      label:
                                        mCount === 1
                                          ? '1 Bulan'
                                          : mCount === 3
                                          ? '3 Bulan (Triwulan)'
                                          : mCount === 6
                                          ? '6 Bulan (1 Semester)'
                                          : mCount === 12
                                          ? '12 Bulan (1 Tahun)'
                                          : `${mCount} Bulan`,
                                    };
                                  })}
                                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs sm:text-sm"
                                />
                              </div>

                              <div className="min-w-0">
                                {(() => {
                                  const itemPeriodStatus =
                                    itemIsIuran && selectedAdminResident
                                      ? calculatePeriodDuesTarget(
                                          selectedAdminResident,
                                          adminEditBaseTransactions,
                                          item.billingMonth,
                                          item.periodMonths
                                        )
                                      : null;
                                  const nominalLabelText = itemIsIuran
                                    ? itemPeriodStatus?.allSelectedSettled
                                      ? 'Sudah Lunas (Rp 0)'
                                      : itemPeriodStatus?.allSelectedSettledOrPending
                                      ? 'Menunggu Verifikasi (Rp 0)'
                                      : itemMonthSummary
                                      ? itemMonthSummary.shortfall > 0 &&
                                        itemMonthSummary.shortfall < itemMonthSummary.tariff &&
                                        item.periodMonths === 1
                                        ? `Kurang Bayar ${formatRupiah(itemMonthSummary.shortfall)}`
                                        : `Tarif ${
                                            itemMonthSummary.familyStatus === 'khusus'
                                              ? 'Khusus'
                                              : itemMonthSummary.familyStatus === 'non_partisipan'
                                              ? 'Non-Partisipan'
                                              : 'Umum'
                                          }`
                                      : 'Tarif'
                                    : 'Nominal (Rp)';
                                  return (
                                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                                      {nominalLabelText}
                                    </label>
                                  );
                                })()}
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={item.amount}
                                  onChange={(e) =>
                                    handleUpdateAdminSplitItem(item.id, {
                                      amount: formatNominalInput(e.target.value),
                                    })
                                  }
                                  placeholder={itemIsIuran ? '120.000' : '50.000'}
                                  required
                                  className="w-full min-w-0 min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-mono-num"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* 4. Tombol Tambah Kategori (di bawah blok kategori terakhir) */}
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={handleAddAdminSplitCategory}
                        className="min-h-[42px] px-4 rounded-xl border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200 hover:bg-blue-600 dark:hover:bg-blue-600 hover:border-blue-600 dark:hover:border-blue-600 hover:text-white dark:hover:text-white active:bg-blue-700 active:text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-manipulation select-none active:scale-[0.98]"
                      >
                        <Plus className="w-4 h-4 shrink-0" />
                        <span>Tambah Kategori</span>
                      </button>
                    </div>

                    {/* 5. Unggah Foto Bukti Pembayaran / Kwitansi */}
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        Foto Bukti Pembayaran / Kwitansi (Opsional)
                      </label>
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto">
                          <label
                            onClick={() => triggerActionClick('camera', () => {})}
                            className={`min-h-[48px] px-3.5 sm:px-4 rounded-xl border border-dashed font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all touch-manipulation select-none active:scale-[0.98] ${
                              clickedAction === 'camera'
                                ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                                : 'bg-white dark:bg-slate-800/40 border-slate-400 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                            }`}
                          >
                            <Camera className="w-4 h-4 shrink-0" />
                            <span>{adminSplitDraft.proofImageData ? 'Foto Ulang' : 'Ambil Foto'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => void handleAdminSplitFileChange(e)}
                              className="hidden"
                            />
                          </label>

                          <label
                            onClick={() => triggerActionClick('gallery', () => {})}
                            className={`min-h-[48px] px-3.5 sm:px-4 rounded-xl border border-dashed font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all touch-manipulation select-none active:scale-[0.98] ${
                              clickedAction === 'gallery'
                                ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                                : 'bg-white dark:bg-slate-800/40 border-slate-400 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                            }`}
                          >
                            <ImageIcon className="w-4 h-4 shrink-0" />
                            <span>{adminSplitDraft.proofImageData ? 'Ganti Galeri' : 'Pilih Galeri'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleAdminSplitFileChange(e)}
                              className="hidden"
                            />
                          </label>
                        </div>

                        {adminSplitDraft.proofImageData && (
                          <div className="flex items-center gap-3">
                            <img
                              src={adminSplitDraft.proofImageData}
                              alt="Pratinjau bukti pembayaran"
                              className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                            />
                            <div className="flex flex-col items-start gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewImage(adminSplitDraft.proofImageData)}
                                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                Perbesar Foto
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setAdminSplitDraft((prev) => ({ ...prev, proofImageData: '' }))
                                }
                                className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                              >
                                Hapus Foto
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Kategori Pengeluaran */}
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        Kategori
                      </label>
                      <DownwardSelect
                        value={adminCategory}
                        ariaLabel="Kategori Transaksi"
                        onChange={(val) => {
                          setAdminCategory(val as TransactionCategory);
                          setCategoryManuallyEdited(true);
                        }}
                        groups={effectiveAdminExpenseCategoryGroups.map((group) => ({
                          label: group.groupLabel,
                          options: group.items.map((item) => ({
                            value: item.id,
                            label: item.label,
                            description: item.description,
                          })),
                        }))}
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                      {getCategoryDescription(adminCategory) && (
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                          {getCategoryDescription(adminCategory)}
                        </p>
                      )}
                    </div>

                    {/* Akun Keuangan Sumber */}
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        Akun Keuangan Sumber
                      </label>
                      {isScopedCoordinator && assignedCoordinatorAccount ? (
                        <div className="w-full min-h-[46px] px-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 text-slate-900 dark:text-slate-100 text-sm font-semibold flex items-center justify-between gap-2">
                          <span className="truncate">
                            {getPaymentMethodLabel(assignedCoordinatorAccount)}
                          </span>
                          <span className="font-mono-num text-xs text-indigo-700 dark:text-indigo-300 shrink-0">
                            {formatRupiah(expenseSourceBreakdown.totalBalance)}
                          </span>
                        </div>
                      ) : (
                        <DownwardSelect
                          value={expenseSourceAccount}
                          ariaLabel="Akun Keuangan Sumber"
                          onChange={(val) => {
                            setFormError(null);
                            const nextSource = val as TransferAccountId;
                            setExpenseSourceAccount(nextSource);
                            setAccountManuallyEdited(true);
                            if (
                              !categoryManuallyEdited ||
                              (nextSource === 'pihak_ketiga_lainnya' &&
                                adminCategory === 'bayar_hutang')
                            ) {
                              setAdminCategory(getDefaultCategoryForAccount(nextSource, 'expense'));
                            }
                          }}
                          groups={buildExpenseSourceGroups(
                            adminFormAccountSummaries,
                            adminEditContext ? expenseSourceAccount : undefined
                          )}
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                        />
                      )}
                      {!adminEditContext &&
                        !isScopedCoordinator &&
                        (adminCategory === 'pengeluaran_hutang' ||
                          adminCategory === 'pemberian_pinjaman') && (
                          <div className="mt-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 px-3 py-2 text-xs text-sky-900 dark:text-sky-200 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              Ingin meminjamkan dana RT ke pihak ke-3 agar tetap tercatat sebagai{' '}
                              <strong>Aset Piutang RT</strong> di akun <strong>Pinjaman</strong>?
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                openTransferModal(
                                  adminFormKeuRtBreakdown.transferBalance > 0 ||
                                    adminFormKeuRtBreakdown.tunaiBalance <= 0
                                    ? 'keu_rt_bank'
                                    : 'keu_rt_tunai',
                                  'pinjaman'
                                )
                              }
                              className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold text-[11px] cursor-pointer whitespace-nowrap"
                            >
                              Gunakan Pindah Buku → Pinjaman
                            </button>
                          </div>
                        )}
                      {!adminEditContext &&
                        !isScopedCoordinator &&
                        adminCategory === 'bayar_hutang' &&
                        activeAccountMeta.kind !== 'liability' && (
                          <div className="mt-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
                            <span>
                              {(adminFormAccountSummaries.byId['pihak_ketiga_lainnya']?.balance || 0) >
                              0
                                ? 'Untuk melunasi Hutang / Talangan agar Sisa Hutang RT berkurang (tanpa tercatat ganda sebagai biaya pengeluaran), gunakan fitur Pindah Buku → Bayar Hutang.'
                                : 'Saat ini tidak ada Sisa Hutang RT di akun Hutang / Talangan. Pengeluaran dengan kategori ini tetap memotong kas seperti biaya biasa.'}
                            </span>
                            {(adminFormAccountSummaries.byId['pihak_ketiga_lainnya']?.balance || 0) >
                              0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  openTransferModal(
                                    adminFormKeuRtBreakdown.transferBalance > 0 ||
                                      adminFormKeuRtBreakdown.tunaiBalance <= 0
                                      ? 'keu_rt_bank'
                                      : 'keu_rt_tunai',
                                    'pihak_ketiga_lainnya'
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px] cursor-pointer whitespace-nowrap"
                              >
                                Gunakan Pindah Buku → Bayar Hutang
                              </button>
                            )}
                          </div>
                        )}
                    </div>

                    {/* Account Hint & Live Source Balance Check */}
                    {(() => {
                      const showExpenseDeltaPreview = !submitting && parsedAdminAmount > 0;
                      const expenseNotEnough =
                        showExpenseDeltaPreview && !expenseBalanceCheck.sufficient;
                      const isDebtExpenseSource = activeAccountMeta.kind === 'liability';
                      return (
                        <div
                          className={`rounded-xl border px-3.5 py-3 text-xs leading-relaxed space-y-2 ${
                            expenseNotEnough
                              ? 'bg-red-50/80 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
                              : isDebtExpenseSource
                              ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                              : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <div>
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {activeAccountMeta.label} · {activeAccountMeta.expenseLabel}:
                            </span>{' '}
                            {activeAccountMeta.expenseHint}
                          </div>
                          {isDebtExpenseSource ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div className="rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 p-2.5">
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {activeAccountMeta.label} · {activeAccountMeta.balanceLabel}
                                </p>
                                <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                  {formatRupiah(expenseSourceBreakdown.totalBalance)}
                                  {showExpenseDeltaPreview && (
                                    <span className="text-amber-700 dark:text-amber-400">
                                      {' '}→{' '}
                                      {formatRupiah(
                                        expenseSourceBreakdown.totalBalance + parsedAdminAmount
                                      )}
                                    </span>
                                  )}
                                </p>
                              </div>
                              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  Kas Keu. RT (Tunai & Bank)
                                </p>
                                <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                  {formatRupiah(adminFormKeuRtBreakdown.totalBalance)}{' '}
                                  <span className="font-sans text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                    (Tetap · Ditalangi pihak ke-3)
                                  </span>
                                </p>
                              </div>
                            </div>
                          ) : expenseBalanceCheck.perMethodEnforced ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div
                                className={`rounded-lg bg-white dark:bg-slate-900 border p-2.5 ${
                                  expenseNotEnough
                                    ? 'border-red-300 dark:border-red-800'
                                    : 'border-slate-200 dark:border-slate-800'
                                }`}
                              >
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  Saldo {expenseBalanceCheck.channelLabel} ({activeAccountMeta.label})
                                </p>
                                <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                  {formatRupiah(expenseBalanceCheck.availableMethodBalance)}
                                  {showExpenseDeltaPreview && (
                                    <span
                                      className={
                                        expenseNotEnough
                                          ? ' text-red-600 dark:text-red-400'
                                          : ' text-rose-600 dark:text-rose-400'
                                      }
                                    >
                                      {' '}→{' '}
                                      {formatRupiah(
                                        expenseBalanceCheck.availableMethodBalance - parsedAdminAmount
                                      )}
                                    </span>
                                  )}
                                </p>
                              </div>
                              <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  Total {activeAccountMeta.balanceLabel}
                                </p>
                                <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                  {formatRupiah(expenseSourceBreakdown.totalBalance)}
                                  {showExpenseDeltaPreview && (
                                    <span
                                      className={
                                        expenseNotEnough
                                          ? ' text-red-600 dark:text-red-400'
                                          : ' text-rose-600 dark:text-rose-400'
                                      }
                                    >
                                      {' '}→{' '}
                                      {formatRupiah(
                                        expenseSourceBreakdown.totalBalance - parsedAdminAmount
                                      )}
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>
                          ) : null}
                          {expenseNotEnough && expenseBalanceCheck.errorMessage && (
                            <div className="rounded-lg bg-red-100/80 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2.5 text-red-700 dark:text-red-300 font-semibold space-y-2 leading-snug">
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>
                                  {expenseBalanceCheck.errorMessage} Transaksi pengeluaran tidak
                                  dapat dilakukan.
                                </span>
                              </div>
                              {!adminEditContext &&
                                canRecordIncomeOrVerify &&
                                accountSummaries.byId['pihak_ketiga_lainnya'] && (
                                  <div className="pt-1.5 border-t border-red-200/80 dark:border-red-800/80 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-medium text-amber-900 dark:text-amber-200">
                                      Atau catat pengeluaran ini langsung ditalangi pihak ke-3:
                                    </span>
                                    <button
                                      type="button"
                                      onClick={openDebtShortcutFromExpense}
                                      className="min-h-[32px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                                    >
                                      <CreditCard className="w-3.5 h-3.5 shrink-0" />
                                      <span>Pakai Hutang / Talangan</span>
                                    </button>
                                  </div>
                                )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Bulan Buku, Metode Pembayaran & Nominal */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                      <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          Bulan Buku
                        </label>
                        <input
                          type="month"
                          value={adminMonth}
                          onChange={(e) => setAdminMonth(e.target.value)}
                          required
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          {activeAccountMeta.kind === 'liability'
                            ? 'Metode Bayar Talangan (Info)'
                            : 'Metode Pembayaran'}
                        </label>
                        <DownwardSelect
                          value={expensePaymentMethod}
                          ariaLabel="Metode Pembayaran"
                          onChange={(val) => {
                            setFormError(null);
                            setExpensePaymentMethod(val as 'transfer' | 'tunai');
                          }}
                          options={[
                            {
                              value: 'tunai',
                              label: expenseBalanceCheck.perMethodEnforced
                                ? `Tunai (Saldo: ${formatRupiah(expenseSourceBreakdown.tunaiBalance)})`
                                : 'Tunai',
                            },
                            {
                              value: 'transfer',
                              label: expenseBalanceCheck.perMethodEnforced
                                ? `Transfer (Saldo: ${formatRupiah(expenseSourceBreakdown.transferBalance)})`
                                : 'Transfer',
                            },
                          ]}
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          Nominal (Rp)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          placeholder="100.000"
                          value={adminAmount}
                          onChange={(e) => setAdminAmount(formatNominalInput(e.target.value))}
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono-num"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        Keterangan Transaksi
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={110}
                        placeholder={activeAccountMeta.titlePlaceholderExpense}
                        value={adminTitle}
                        onChange={(e) => {
                          setAdminTitle(e.target.value);
                          setTitleManuallyEdited(Boolean(e.target.value.trim()));
                        }}
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        Catatan (Opsional)
                      </label>
                      <input
                        type="text"
                        maxLength={250}
                        value={adminNotes}
                        onChange={(e) => setAdminNotes(e.target.value)}
                        placeholder={
                          activeAccountMeta.kind === 'liability'
                            ? 'Nama pihak ke-3 pemberi talangan, nomor kwitansi, atau jatuh tempo'
                            : 'Nomor kwitansi, nama pihak terkait, atau jatuh tempo'
                        }
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                      />
                    </div>

                    {/* Unggah / Pratinjau Foto Bukti Pembayaran / Kwitansi */}
                    <div>
                      <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                        Foto Bukti Pembayaran / Kwitansi (Opsional)
                      </label>
                      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 w-full sm:w-auto">
                          <label
                            onClick={() => triggerActionClick('camera', () => {})}
                            className={`min-h-[46px] px-3.5 sm:px-4 rounded-xl border border-dashed font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all touch-manipulation select-none active:scale-[0.98] ${
                              clickedAction === 'camera'
                                ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                                : 'bg-white dark:bg-slate-800/40 border-slate-400 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                            }`}
                          >
                            <Camera className="w-4 h-4 shrink-0" />
                            <span>{adminProofImageData ? 'Foto Ulang' : 'Ambil Foto'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => void handleAdminSingleProofChange(e)}
                              className="hidden"
                            />
                          </label>

                          <label
                            onClick={() => triggerActionClick('gallery', () => {})}
                            className={`min-h-[46px] px-3.5 sm:px-4 rounded-xl border border-dashed font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-all touch-manipulation select-none active:scale-[0.98] ${
                              clickedAction === 'gallery'
                                ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                                : 'bg-white dark:bg-slate-800/40 border-slate-400 dark:border-slate-600 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
                            }`}
                          >
                            <ImageIcon className="w-4 h-4 shrink-0" />
                            <span>{adminProofImageData ? 'Ganti Galeri' : 'Pilih Galeri'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleAdminSingleProofChange(e)}
                              className="hidden"
                            />
                          </label>
                        </div>

                        {adminProofImageData && (
                          <div className="flex items-center gap-3">
                            <img
                              src={adminProofImageData}
                              alt="Pratinjau bukti transaksi"
                              className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                            />
                            <div className="flex flex-col items-start gap-1">
                              <button
                                type="button"
                                onClick={() => setPreviewImage(adminProofImageData)}
                                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                Perbesar Foto
                              </button>
                              <button
                                type="button"
                                onClick={() => setAdminProofImageData('')}
                                className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                              >
                                Hapus Foto
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {(() => {
                const adminIncomeDuplicateWarning =
                  !adminEditContext && adminType === 'income' && selectedAdminResident
                    ? (() => {
                        for (const it of adminSplitDraft.items) {
                          if (!isResidentDuesCategory(it.category)) continue;
                          const t = calculatePeriodDuesTarget(
                            selectedAdminResident,
                            adminEditBaseTransactions,
                            it.billingMonth,
                            it.periodMonths
                          );
                          const startPaid = t.alreadyPaidMonths.includes(it.billingMonth);
                          const startPending = t.pendingMonths.includes(it.billingMonth);
                          if (
                            t.allSelectedSettled ||
                            t.allSelectedSettledOrPending ||
                            startPaid ||
                            startPending
                          ) {
                            return t.allSelectedSettled || startPaid
                              ? `${formatMonthLabel(it.billingMonth)} sudah Lunas — sinkronkan bulan tagihan`
                              : `${formatMonthLabel(it.billingMonth)} menunggu verifikasi — hindari input ganda`;
                          }
                        }
                        return null;
                      })()
                    : null;
                return (
                  <div className="px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0 pb-safe">
                    {isInsufficientSourceBalance ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>Saldo sumber tidak mencukupi</span>
                        </p>
                        {!adminEditContext &&
                          adminType === 'expense' &&
                          canRecordIncomeOrVerify &&
                          accountSummaries.byId['pihak_ketiga_lainnya'] && (
                            <button
                              type="button"
                              onClick={openDebtShortcutFromExpense}
                              className="min-h-[32px] px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <CreditCard className="w-3 h-3 shrink-0" />
                              <span>Pakai Hutang / Talangan</span>
                            </button>
                          )}
                      </div>
                    ) : isTransferDestOverpaid ? (
                      <p className="text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Nominal melebihi sisa hutang</span>
                      </p>
                    ) : adminIncomeDuplicateWarning ? (
                      <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{adminIncomeDuplicateWarning}</span>
                      </p>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-2 ml-auto">
                      {adminEditContext && (
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={closeAdminEntryModal}
                          className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/40 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Batal
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={
                          submitting ||
                          (adminType === 'income' &&
                            adminIncomeHasIuranRt &&
                            !selectedAdminResident &&
                            !adminEditContext) ||
                          Boolean(adminIncomeDuplicateWarning) ||
                          isInsufficientSourceBalance ||
                          isTransferDestOverpaid ||
                          (adminType === 'transfer' && linkedTransferMismatchedGroups.length > 0)
                        }
                    onClick={() => triggerActionClick('simpan', () => {})}
                    className={`min-h-[44px] px-5 sm:px-6 rounded-xl border text-sm font-semibold transition-all cursor-pointer touch-manipulation select-none enabled:active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed ${
                      clickedAction === 'simpan' || submitting
                        ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white enabled:hover:bg-emerald-700 dark:enabled:hover:bg-emerald-700 enabled:hover:border-emerald-700 dark:enabled:hover:border-emerald-700 enabled:hover:text-white dark:enabled:hover:text-white enabled:active:bg-emerald-700 dark:enabled:active:bg-emerald-700 enabled:active:border-emerald-700 dark:enabled:active:border-emerald-700 enabled:active:text-white dark:enabled:active:text-white'
                    }`}
                  >
                    {adminEditContext
                      ? submitting
                        ? 'Menyimpan...'
                        : adminEditContext.mode === 'resubmit'
                        ? 'Kirim Ulang Transaksi'
                        : 'Simpan Perubahan'
                      : adminType === 'transfer'
                      ? submitting
                        ? 'Memproses...'
                        : isMultiDestinationTransfer
                        ? `Pindah Buku (${linkedTransferAccountGroups.length} Akun)`
                        : 'Pindah Buku'
                      : submitting
                      ? 'Menyimpan...'
                      : 'Simpan Transaksi'}
                  </button>
                    </div>
                  </div>
                  );
              })()}
            </form>
          </div>
        </div>
      )}

      {/* Admin Real-Time Verification Queue */}
      {canRecordIncomeOrVerify && pendingList.length > 0 && (
        <section className="rounded-2xl sm:rounded-3xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 p-3.5 sm:p-6 space-y-2.5 sm:space-y-4">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <Clock className="w-4 h-4 sm:w-5 sm:h-5 text-amber-700 dark:text-amber-400 shrink-0" />
              <h2 className="text-[13px] sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Antrean Verifikasi Admin ({pendingList.length})
              </h2>
            </div>
            <span className="text-[10.5px] sm:text-xs font-medium text-amber-800 dark:text-amber-300 shrink-0">
              Pembaruan Real-Time
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-4">
            {pendingList.map((tx) => {
              const effectiveResident: ResidentPublic = residentMap.get(tx.residentUid) || {
                uid: tx.residentUid,
                displayName: tx.residentName,
                houseBlock: tx.houseBlock,
                residentStatus: 'tetap',
                familyStatus: tx.familyStatus || 'umum',
                elderlyMode: false,
                communityId: 'warga_rt',
              };
              const simulatedTxs = transactions.map((t) =>
                t.id === tx.id ? { ...t, status: 'approved' as const } : t
              );
              const ledgerAfter = calculateResidentLedger(
                effectiveResident,
                simulatedTxs,
                tx.billingMonth
              );
              const otherTxs = transactions.filter((t) => t.id !== tx.id);
              const txPreview =
                isResidentDuesCategory(tx.category)
                  ? previewPaymentPeriodCoverage(
                      effectiveResident,
                      otherTxs,
                      tx.billingMonth,
                      tx.amount,
                      { statusTransactions: transactions }
                    )
                  : null;
              const txFamily =
                isResidentDuesCategory(tx.category)
                  ? ledgerAfter.familyStatus
                  : tx.familyStatus || effectiveResident.familyStatus || 'umum';
              const txTariff =
                isResidentDuesCategory(tx.category)
                  ? ledgerAfter.requiredTariff
                  : getRequiredTariff(txFamily);
              const willBeUnderpaid =
                isResidentDuesCategory(tx.category) && ledgerAfter.status === 'kurang_bayar';
              const isSettlementTopUp =
                isResidentDuesCategory(tx.category) &&
                !willBeUnderpaid &&
                (ledgerAfter.paidThisMonth > tx.amount || ledgerAfter.carryOverFromPrev > 0);
              return (
                <div
                  key={tx.id}
                  className="rounded-xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-4"
                >
                  <div className="flex items-start justify-between gap-2.5 sm:gap-3">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                        {tx.residentName} · {tx.houseBlock}
                      </p>
                      <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                        {tx.title} · {isResidentDuesCategory(tx.category) ? FAMILY_STATUS_LABELS[txFamily] : getCategoryLabel(tx.category)} · {getTransactionPaymentMethodLabel(tx)}
                      </p>
                      <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 inline-flex items-center gap-1 leading-snug">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>Waktu transaksi: {formatTimestamp(tx.createdAt)}</span>
                      </p>
                      <p className="font-mono-num text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 sm:mt-1.5 tabular-nums leading-tight">
                        {formatRupiah(tx.amount)}
                      </p>
                      {willBeUnderpaid ? (
                        <p className="text-[11px] sm:text-xs font-bold text-amber-700 dark:text-amber-400 mt-0.5 sm:mt-1 leading-snug">
                          Kurang Bayar (masih kurang {formatRupiah(ledgerAfter.shortfall)} dari tarif {formatRupiah(txTariff)})
                        </p>
                      ) : txPreview && txPreview.coveredCount > 1 && txPreview.endMonth ? (
                        <p className="text-[11px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 sm:mt-1 leading-snug">
                          Lunas {txPreview.coveredCount} Bulan ({formatMonthLabel(tx.billingMonth)} – {formatMonthLabel(txPreview.endMonth)})
                          {txPreview.remainderForNextMonth > 0
                            ? ` · Sisa ${formatRupiah(txPreview.remainderForNextMonth)} ke bulan berikutnya`
                            : ''}
                        </p>
                      ) : isResidentDuesCategory(tx.category) && ledgerAfter.surplus > 0 ? (
                        <p className="text-[11px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 sm:mt-1 leading-snug">
                          Lunas · Lebih {formatRupiah(ledgerAfter.surplus)} menjadi saldo bulan berikutnya
                        </p>
                      ) : isSettlementTopUp ? (
                        <p className="text-[11px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 sm:mt-1 leading-snug">
                          Pelunasan bulan {formatMonthLabel(tx.billingMonth)} (status menjadi Lunas)
                        </p>
                      ) : null}
                      {tx.notes && (
                        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1 leading-snug">
                          Catatan: {tx.notes}
                        </p>
                      )}
                    </div>

                    {tx.proofImageData && (
                      <button
                        type="button"
                        onClick={() => setPreviewImage(tx.proofImageData || null)}
                        className="shrink-0 group relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        <img
                          src={tx.proofImageData}
                          alt={`Bukti ${tx.residentName}`}
                          className="w-14 h-14 sm:w-16 sm:h-16 object-cover group-hover:scale-105 transition-transform"
                        />
                        <span className="sr-only">Perbesar bukti</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={Boolean(verifyingTxId)}
                      onClick={() => void handleVerifyTransaction(tx, 'approved')}
                      className="flex-1 min-h-[38px] sm:min-h-[44px] px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      {verifyingTxId === tx.id ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />
                          <span>Memproses...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                          <span>
                            {!isResidentDuesCategory(tx.category)
                              ? 'Setujui'
                              : willBeUnderpaid
                              ? 'Verifikasi (Kurang Bayar)'
                              : txPreview && txPreview.coveredCount > 1
                              ? `Setujui (${txPreview.coveredCount} Bln Lunas)`
                              : 'Setujui (Lunas)'}
                          </span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(verifyingTxId)}
                      onClick={() => {
                        setRejectingTx(tx);
                        setRejectReason('');
                      }}
                      className="flex-1 min-h-[38px] sm:min-h-[44px] px-3 rounded-xl border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-60 disabled:cursor-not-allowed font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      <span>Tolak</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Search + Segmented Filter Bar */}
      <div
        ref={transactionsSectionRef}
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 sm:gap-3 scroll-mt-36 sm:scroll-mt-40"
      >
        <div className="flex items-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full lg:w-fit overflow-x-auto no-scrollbar">
          {(isPengurus
            ? ([
                { id: 'all', label: 'Semua Transaksi' },
                { id: 'income', label: 'Penerimaan Kas' },
                { id: 'expense', label: 'Pengeluaran Kas' },
                { id: 'pending', label: `Menunggu (${visiblePendingList.length})` },
                { id: 'kurang_bayar', label: `Kurang Bayar (${underpaidList.length})` },
                ...(!isDuesExemptSelf ? [{ id: 'mine' as const, label: 'Iuran Saya' }] : []),
              ] as const)
            : ([
                { id: 'all', label: 'Transaksi Saya' },
                { id: 'pending', label: `Menunggu (${visiblePendingList.length})` },
                { id: 'kurang_bayar', label: `Kurang Bayar (${underpaidList.length})` },
              ] as const)
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`min-h-[32px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded-lg text-[11px] sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isPengurus ? 'Cari warga, blok, transaksi...' : 'Cari transaksi iuran saya...'}
            aria-label="Cari transaksi kas"
            className="w-full min-h-[38px] sm:min-h-[44px] pl-9 sm:pl-10 pr-3 sm:pr-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Transaction Ledger List */}
      {(() => {
        const deletableFilteredTransactions = filteredTransactions.filter((tx) =>
          canDeleteTransaction(tx)
        );
        const selectedIdSet = new Set(selectedBulkDeleteIds);
        const existingDeletableSelectedTxs = transactions.filter(
          (tx) => selectedIdSet.has(tx.id) && canDeleteTransaction(tx)
        );
        const allFilteredDeletableSelected =
          deletableFilteredTransactions.length > 0 &&
          deletableFilteredTransactions.every((tx) => selectedIdSet.has(tx.id));

        const handleToggleSelectAllFiltered = () => {
          if (allFilteredDeletableSelected) {
            const filteredIdSet = new Set(deletableFilteredTransactions.map((tx) => tx.id));
            setSelectedBulkDeleteIds((prev) => prev.filter((id) => !filteredIdSet.has(id)));
          } else {
            setSelectedBulkDeleteIds((prev) => {
              const merged = new Set(prev);
              for (const tx of deletableFilteredTransactions) {
                merged.add(tx.id);
              }
              return Array.from(merged);
            });
          }
        };

        const activeListAccountId: TransferAccountId | null =
          filterAccount !== 'all'
            ? filterAccount
            : isScopedCoordinator && assignedCoordinatorAccount
            ? assignedCoordinatorAccount
            : null;
        const activeListAccountSummary = activeListAccountId
          ? accountSummaries.allById[activeListAccountId]
          : null;
        const activeListAccountLabel = activeListAccountId
          ? activeListAccountSummary?.meta.label || getPaymentMethodLabel(activeListAccountId)
          : null;
        const activeListAccountKind = activeListAccountSummary?.meta.kind;
        const showTransactionListHeader =
          Boolean(activeListAccountId) ||
          (Boolean(onDeleteTransactionsBulk) && deletableFilteredTransactions.length > 0);
        const highlightRingClass = highlightTxList
          ? activeListAccountKind === 'coordinator'
            ? 'border-indigo-500 dark:border-indigo-400 ring-2 ring-indigo-500/35 dark:ring-indigo-400/35 shadow-md'
            : activeListAccountKind === 'receivable'
            ? 'border-sky-500 dark:border-sky-400 ring-2 ring-sky-500/35 dark:ring-sky-400/35 shadow-md'
            : activeListAccountKind === 'liability' || activeListAccountKind === 'credit'
            ? 'border-amber-500 dark:border-amber-400 ring-2 ring-amber-500/35 dark:ring-amber-400/35 shadow-md'
            : 'border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-500/35 dark:ring-emerald-400/35 shadow-md'
          : 'border-slate-200 dark:border-slate-800';

        return (
          <section
            ref={transactionListSectionRef}
            tabIndex={-1}
            className={`rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border overflow-hidden outline-none transition-all duration-300 ${highlightRingClass}`}
          >
            {showTransactionListHeader && (
              <div
                className={`px-3 py-2 sm:px-6 sm:py-3 border-b flex flex-wrap items-center justify-between gap-2 transition-colors ${
                  bulkSelectMode
                    ? 'bg-red-50/75 dark:bg-red-950/30 border-red-200 dark:border-red-900/70'
                    : activeListAccountId
                    ? activeListAccountKind === 'coordinator'
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/80 dark:border-indigo-900/70'
                      : activeListAccountKind === 'receivable'
                      ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200/80 dark:border-sky-900/70'
                      : activeListAccountKind === 'liability' || activeListAccountKind === 'credit'
                      ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-900/70'
                      : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-900/70'
                    : 'bg-slate-50/70 dark:bg-slate-900/60 border-slate-100 dark:border-slate-800'
                }`}
              >
                {!bulkSelectMode ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      {activeListAccountId && activeListAccountLabel && (
                        <div className="inline-flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                              activeListAccountKind === 'coordinator'
                                ? 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300'
                                : activeListAccountKind === 'receivable'
                                ? 'bg-sky-100 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300'
                                : activeListAccountKind === 'liability' ||
                                  activeListAccountKind === 'credit'
                                ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300'
                                : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {renderAccountIcon(activeListAccountId, 'w-3.5 h-3.5')}
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            Daftar Transaksi · {activeListAccountLabel}
                          </span>
                        </div>
                      )}
                      <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                        {activeListAccountId
                          ? `(${filteredTransactions.length} transaksi)`
                          : `Menampilkan ${filteredTransactions.length} transaksi`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      {filterAccount !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setFilterAccount('all')}
                          className="min-h-[32px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-lg sm:rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 shrink-0" />
                          <span>Semua Akun</span>
                        </button>
                      )}
                      {onDeleteTransactionsBulk && deletableFilteredTransactions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setBulkSelectMode(true);
                            setSelectedBulkDeleteIds([]);
                            setBulkDeleteError(null);
                          }}
                          className="min-h-[32px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-lg sm:rounded-xl border border-red-200 dark:border-red-900/70 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                          <span>Hapus Massal</span>
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      {activeListAccountLabel && (
                        <span className="text-[11px] sm:text-xs font-bold text-slate-800 dark:text-slate-100">
                          {activeListAccountLabel} ·
                        </span>
                      )}
                      <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={allFilteredDeletableSelected}
                          onChange={handleToggleSelectAllFiltered}
                          className="h-4 w-4 rounded border-red-300 text-red-600 accent-red-600 cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {allFilteredDeletableSelected
                            ? 'Batal Pilih Semua'
                            : `Pilih Semua (${deletableFilteredTransactions.length})`}
                        </span>
                      </label>
                      <span className="text-[11px] sm:text-xs font-bold text-red-700 dark:text-red-300">
                        {existingDeletableSelectedTxs.length} dipilih
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={exitBulkSelectMode}
                        className="min-h-[32px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-lg sm:rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={existingDeletableSelectedTxs.length === 0}
                        onClick={() => {
                          setBulkDeleteError(null);
                          setBulkDeleteModalOpen(true);
                        }}
                        className="min-h-[32px] sm:min-h-[36px] px-2.5 sm:px-3.5 rounded-lg sm:rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Hapus Permanen ({existingDeletableSelectedTxs.length})</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredTransactions.length === 0 ? (
                <div className="p-6 sm:p-10 text-center space-y-2.5 sm:space-y-3">
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {searchQuery
                      ? `Tidak ada transaksi yang cocok dengan "${searchQuery}".`
                      : filterAccount !== 'all'
                      ? `Belum ada transaksi pada akun ${getPaymentMethodLabel(filterAccount)}.`
                      : 'Tidak ada transaksi pada kategori ini.'}
                  </p>
                  {(searchQuery || filterAccount !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setFilterAccount('all');
                      }}
                      className="min-h-[36px] sm:min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Reset Filter
                    </button>
                  )}
                </div>
              ) : (
                (() => {
                  const calendarMonthCounts = new Map<string, number>();
                  for (const item of filteredTransactions) {
                    const key = getTransactionCalendarMonthKey(item);
                    calendarMonthCounts.set(key, (calendarMonthCounts.get(key) || 0) + 1);
                  }
                  return filteredTransactions.map((tx, txIndex) => {
                  const txCalendarMonthKey = getTransactionCalendarMonthKey(tx);
                  const prevCalendarMonthKey =
                    txIndex > 0 ? getTransactionCalendarMonthKey(filteredTransactions[txIndex - 1]) : null;
                  const showMonthDivider = txCalendarMonthKey !== prevCalendarMonthKey;
                  const txCalendarMonthLabel =
                    txCalendarMonthKey !== 'unknown'
                      ? formatMonthLabel(txCalendarMonthKey)
                      : 'Tanggal Lainnya';
                  const txCalendarMonthCount = calendarMonthCounts.get(txCalendarMonthKey) || 0;
                  const isIncome = tx.type === 'income';
                  const isCancelled = tx.status === 'cancelled';
                  const isCancelledOrRejected = isTransactionCancelledOrRejected(tx);
                  const hasPembaruan = isTransactionResubmitted(tx);
                  const isOwnedByCurrentUser = canModifyTransaction(tx);
                  const isDeletableByCurrentUser = canDeleteTransaction(tx);
                  const isSelectedForBulkDelete = bulkSelectMode && selectedIdSet.has(tx.id);
                  const isMonthlyDues = isIncome && isResidentDuesCategory(tx.category);
                  const effectiveResident: ResidentPublic = residentMap.get(tx.residentUid) || {
                    uid: tx.residentUid,
                    displayName: tx.residentName,
                    houseBlock: tx.houseBlock,
                    residentStatus: 'tetap',
                    familyStatus: tx.familyStatus || 'umum',
                    elderlyMode: false,
                    communityId: 'warga_rt',
                  };
                  const txLedger = isMonthlyDues
                    ? calculateResidentLedger(effectiveResident, transactions, tx.billingMonth)
                    : null;
                  const txPreview =
                    isMonthlyDues && !isCancelledOrRejected
                      ? previewPaymentPeriodCoverage(
                          effectiveResident,
                          transactions.filter((t) => t.id !== tx.id),
                          tx.billingMonth,
                          tx.amount,
                          { statusTransactions: transactions }
                        )
                      : null;
                  const txFamily = txLedger?.familyStatus || tx.familyStatus || effectiveResident.familyStatus || 'umum';
                  const txTariff = txLedger ? txLedger.requiredTariff : getRequiredTariff(txFamily);
                  const isSettledMonth = Boolean(txLedger && txLedger.status === 'lunas');
                  const txUnderpaid =
                    isMonthlyDues &&
                    !isCancelledOrRejected &&
                    !isSettledMonth &&
                    (txLedger?.status === 'kurang_bayar' || tx.status === 'kurang_bayar');

                  const canUsePindahBukuShortcut = isBendahara || isFullAdmin;
                  const matchedActivity = canUsePindahBukuShortcut
                    ? findActivityForTransaction(tx)
                    : null;
                  const showPindahBukuBtn =
                    !isCancelledOrRejected &&
                    canUsePindahBukuShortcut &&
                    isActivityCategoryTransaction(tx);
                  const keuRtAfter = keuRtRunningBalanceMap.get(tx.id);
                  const hasRowActions = Boolean(
                    showPindahBukuBtn ||
                      tx.proofImageData ||
                      (isOwnedByCurrentUser &&
                        (onUpdateTransaction || onCancelTransaction || onResubmitTransaction)) ||
                      (isDeletableByCurrentUser && onDeleteTransaction)
                  );

                  return (
                    <React.Fragment key={tx.id}>
                      {showMonthDivider && (
                        <div className="px-3 py-1.5 sm:px-6 sm:py-2 bg-slate-100/80 dark:bg-slate-800/75 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold tracking-wide text-slate-700 dark:text-slate-200">
                            <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                            <span>{txCalendarMonthLabel}</span>
                          </div>
                          {txCalendarMonthCount > 0 && (
                            <span className="text-[10.5px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                              {txCalendarMonthCount} transaksi
                            </span>
                          )}
                        </div>
                      )}
                      <div
                        className={`px-3 py-2.5 sm:px-6 sm:py-4 flex items-start sm:items-center justify-between gap-2 sm:gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors ${
                        isSelectedForBulkDelete
                          ? 'bg-red-50/60 dark:bg-red-950/25'
                          : isCancelled
                          ? 'bg-slate-50/50 dark:bg-slate-900/60 opacity-80'
                          : ''
                      }`}
                    >
                      <div className="flex items-start gap-2 sm:gap-3.5 min-w-0 flex-1">
                        {bulkSelectMode && (
                          <label className="pt-1 sm:pt-2 pr-0.5 flex items-center justify-center shrink-0 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={!isDeletableByCurrentUser}
                              checked={isSelectedForBulkDelete}
                              onChange={() => toggleBulkSelectTx(tx.id)}
                              aria-label={`Pilih transaksi ${getTransactionDisplayTitle(tx)} untuk dihapus permanen`}
                              className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-red-600 accent-red-600 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            />
                          </label>
                        )}
                    <div
                      className={`w-7 h-7 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${
                        isCancelled
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          : tx.category === 'pindah_buku'
                          ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                          : isIncome
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                          : 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400'
                      }`}
                    >
                      {isCancelled ? (
                        <Ban className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                      ) : tx.category === 'pindah_buku' ? (
                        <ArrowLeftRight className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                      ) : isIncome ? (
                        <ArrowDownLeft className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p
                          className={`text-xs sm:text-sm font-bold leading-snug ${
                            isCancelled
                              ? 'line-through text-slate-500 dark:text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {getTransactionDisplayTitle(tx)}
                        </p>
                        {hasPembaruan && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 text-[10px] font-bold leading-none shrink-0">
                            Pembaruan
                          </span>
                        )}
                        {!isInternalTransferCategory(tx.category) &&
                          tx.category !== 'saldo_awal' &&
                          tx.type === 'expense' &&
                          getTransferAccountMeta(normalizeTransferAccount(tx.paymentMethod)).kind ===
                            'liability' && (
                            <span
                              title="Dikeluarkan langsung oleh pihak ke-3 (menambah Sisa Hutang RT tanpa mengurangi kas Keu. RT)"
                              className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-bold leading-none shrink-0"
                            >
                              Ditalangi Pihak ke-3
                            </span>
                          )}
                        {isCancelled && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 text-[10px] font-bold leading-none shrink-0">
                            Batal
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {isInternalTransferCategory(tx.category)
                          ? `${getCategoryLabel(tx.category)} · ${getTransactionMethodDisplayLabel(
                              tx
                            )} · Dicatat oleh ${tx.residentName} · ${formatTimestamp(
                              tx.updatedAt || tx.createdAt
                            )}`
                          : `${tx.residentName} · ${tx.houseBlock} · ${getCategoryLabel(
                              tx.category
                            )} · ${getTransactionPaymentMethodLabel(tx)} · ${formatTimestamp(
                              tx.updatedAt || tx.createdAt
                            )}`}
                      </p>
                      {txUnderpaid && txLedger && txLedger.shortfall > 0 && (
                        <p className="text-[10.5px] sm:text-xs font-semibold text-amber-700 dark:text-amber-400 mt-0.5 leading-snug">
                          {txLedger.isCustomTariff
                            ? 'Tarif Pengecualian'
                            : `Tarif ${FAMILY_STATUS_LABELS[txFamily]}`}
                          : {formatRupiah(txTariff)} (Kurang Bayar {formatRupiah(txLedger.shortfall)})
                        </p>
                      )}
                      {!isCancelledOrRejected && isSettledMonth && txPreview && txPreview.coveredCount > 1 && txPreview.endMonth ? (
                        <p className="text-[10.5px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 leading-snug">
                          Melunasi {txPreview.coveredCount} bulan ({formatMonthLabel(tx.billingMonth)} – {formatMonthLabel(txPreview.endMonth)})
                          {txPreview.remainderForNextMonth > 0
                            ? ` · sisa ${formatRupiah(txPreview.remainderForNextMonth)} ke bulan berikutnya`
                            : ''}
                        </p>
                      ) : !isCancelledOrRejected && isSettledMonth && txLedger && txLedger.surplus > 0 ? (
                        <p className="text-[10.5px] sm:text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 leading-snug">
                          Saldo lebih {formatRupiah(txLedger.surplus)} masuk ke bulan berikutnya
                        </p>
                      ) : null}
                      {tx.notes && (
                        <p className="text-[10.5px] sm:text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                          {tx.notes}
                        </p>
                      )}
                      {tx.status === 'rejected' && tx.rejectionReason && (
                        <p className="text-[10.5px] sm:text-xs text-red-600 dark:text-red-400 mt-0.5 font-medium leading-snug">
                          Alasan ditolak: {tx.rejectionReason}
                        </p>
                      )}
                      {isCancelled && tx.rejectionReason && (
                        <p className="text-[10.5px] sm:text-xs text-red-600 dark:text-red-400 mt-0.5 font-medium leading-snug">
                          Alasan dibatalkan: {tx.rejectionReason}
                        </p>
                      )}
                      {tx.isOfflinePending && (
                        <p className="text-[10.5px] sm:text-xs text-amber-700 dark:text-amber-400 mt-0.5 font-semibold leading-snug">
                          Menunggu koneksi internet untuk sinkronisasi
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[auto_auto] items-end sm:items-center justify-items-end gap-x-3 gap-y-1 shrink-0 ml-auto text-right">
                    {hasRowActions && (
                      <div className="order-3 sm:order-1 flex flex-wrap items-center justify-end gap-1.5">
                        {showPindahBukuBtn && (() => {
                          const linkedTransferTx = transferredSourceTxMap.get(tx.id) || null;
                          if (linkedTransferTx) {
                            const canInspectLinkedTransfer =
                              canModifyTransaction(linkedTransferTx) && Boolean(onUpdateTransaction);
                            return (
                              <button
                                type="button"
                                disabled={!canInspectLinkedTransfer}
                                onClick={() => {
                                  if (canInspectLinkedTransfer) {
                                    openEditTransactionModal(linkedTransferTx, 'edit');
                                  }
                                }}
                                title={
                                  canInspectLinkedTransfer
                                    ? 'Pindah buku sudah tercatat — klik untuk melihat atau mengedit transaksi pindah buku'
                                    : 'Pindah buku sudah tercatat'
                                }
                                className="min-h-[30px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-lg sm:rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-[10.5px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-300 enabled:hover:bg-emerald-600 enabled:hover:border-emerald-600 enabled:hover:text-white dark:enabled:hover:bg-emerald-600 dark:enabled:hover:border-emerald-600 dark:enabled:hover:text-white inline-flex items-center gap-1 sm:gap-1.5 transition-colors enabled:cursor-pointer disabled:cursor-default whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                                <span>Pindah Buku</span>
                              </button>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => openTransferModalFromTransaction(tx, matchedActivity)}
                              title="Lakukan pindah buku untuk transaksi kegiatan ini"
                              className="min-h-[30px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-lg sm:rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-[10.5px] sm:text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-600 hover:border-amber-600 hover:text-white dark:hover:bg-amber-600 dark:hover:border-amber-600 dark:hover:text-white inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <ArrowLeftRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                              <span>PINDAH BUKU?</span>
                            </button>
                          );
                        })()}
                        {tx.proofImageData && (
                          <button
                            type="button"
                            onClick={() => setPreviewImage(tx.proofImageData || null)}
                            className="min-h-[30px] sm:min-h-[36px] px-2 sm:px-3 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 text-[10.5px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>Lihat Bukti</span>
                          </button>
                        )}
                        {isOwnedByCurrentUser && !isCancelledOrRejected && onUpdateTransaction && (
                          <button
                            type="button"
                            onClick={() => openEditTransactionModal(tx, 'edit')}
                            aria-label={`Edit transaksi ${getTransactionDisplayTitle(tx)}`}
                            title="Edit transaksi"
                            className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 dark:hover:bg-emerald-950/40 dark:hover:border-emerald-800 dark:hover:text-emerald-400 inline-flex items-center justify-center transition-colors cursor-pointer active:scale-[0.96] shrink-0"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isOwnedByCurrentUser && !isCancelledOrRejected && onCancelTransaction && (
                          <button
                            type="button"
                            onClick={() => openCancelTransactionModal(tx)}
                            aria-label={`Batalkan transaksi ${getTransactionDisplayTitle(tx)}`}
                            title="Batalkan transaksi"
                            className="min-h-[30px] sm:min-h-[36px] px-2 sm:px-2.5 rounded-lg sm:rounded-xl border border-amber-300/90 dark:border-amber-800 bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[10.5px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer active:scale-[0.96] shrink-0 whitespace-nowrap"
                          >
                            <Ban className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>Batalkan</span>
                          </button>
                        )}
                        {isOwnedByCurrentUser && isCancelledOrRejected && onResubmitTransaction && (
                          <button
                            type="button"
                            onClick={() => openEditTransactionModal(tx, 'resubmit')}
                            aria-label={`Kirim ulang transaksi ${getTransactionDisplayTitle(tx)}`}
                            title="Kirim ulang transaksi"
                            className="min-h-[30px] sm:min-h-[36px] px-2.5 sm:px-3 rounded-lg sm:rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-600 hover:border-sky-600 hover:text-white dark:hover:bg-sky-600 dark:hover:border-sky-600 dark:hover:text-white text-[10.5px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer active:scale-[0.96] shrink-0 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>Kirim Ulang</span>
                          </button>
                        )}
                        {isDeletableByCurrentUser && onDeleteTransaction && (
                          <button
                            type="button"
                            onClick={() => openDeleteTransactionModal(tx)}
                            aria-label={`Hapus permanen transaksi ${getTransactionDisplayTitle(tx)}`}
                            title="Hapus permanen (sementara untuk pengembangan)"
                            className="h-8 w-8 sm:h-9 sm:w-9 rounded-lg sm:rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-red-50 hover:border-red-300 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:border-red-800 dark:hover:text-red-400 inline-flex items-center justify-center transition-colors cursor-pointer active:scale-[0.96] shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    <div className={`order-1 sm:order-2 w-full sm:w-auto flex flex-col items-end text-right ${!hasRowActions ? 'sm:col-span-2' : ''}`}>
                      <p
                        className={`w-full text-right whitespace-nowrap font-mono-num text-xs sm:text-base font-bold tabular-nums leading-tight ${
                          isCancelled
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : tx.category === 'pindah_buku'
                            ? 'text-blue-700 dark:text-blue-400'
                            : isIncome
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {tx.category === 'pindah_buku' ? '' : isIncome ? '+' : '-'}
                        {formatRupiah(tx.amount)}
                      </p>
                      <p
                        className={`w-full text-right text-[10.5px] sm:text-xs font-semibold mt-0.5 leading-tight ${
                          isCancelled || tx.status === 'rejected'
                            ? 'text-red-600 dark:text-red-400'
                            : tx.status === 'pending'
                            ? 'text-amber-700 dark:text-amber-400'
                            : tx.category === 'pindah_buku'
                            ? 'text-blue-700 dark:text-blue-400'
                            : isSettledMonth || tx.status === 'approved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {isCancelled
                          ? 'Batal'
                          : tx.status === 'rejected'
                          ? 'Ditolak'
                          : tx.status === 'pending'
                          ? txUnderpaid
                            ? 'Kurang Bayar · Menunggu'
                            : 'Menunggu Verifikasi'
                          : tx.category === 'pindah_buku'
                          ? 'Pindah Buku'
                          : tx.category === 'pindah_buku_masuk'
                          ? 'Penerimaan'
                          : tx.category === 'pindah_buku_keluar'
                          ? 'Pindah Buku Keluar'
                          : isMonthlyDues
                          ? isSettledMonth
                            ? txPreview && txPreview.coveredCount > 1
                              ? `Lunas (${txPreview.coveredCount} Bln)`
                              : 'Lunas'
                            : 'Kurang Bayar'
                          : 'Disetujui'}
                      </p>
                    </div>
                    {keuRtAfter && (
                      <p
                        title={`Total Saldo Keu. RT setelah transaksi: ${formatSaldoRupiah(keuRtAfter.totalAfter)}`}
                        className="order-2 sm:order-3 sm:col-span-2 text-[10px] sm:text-[11px] leading-tight text-right text-slate-500 dark:text-slate-400"
                      >
                        <span>Saldo, </span>
                        <span className="whitespace-nowrap">
                          Tunai{' '}
                          <span
                            className={`font-mono-num tabular-nums ${
                              keuRtAfter.tunaiDelta > 0
                                ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                : keuRtAfter.tunaiDelta < 0
                                ? 'font-bold text-rose-700 dark:text-rose-400'
                                : 'font-semibold text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {formatSaldoRupiah(keuRtAfter.tunaiAfter)}
                          </span>
                        </span>
                        <span>, </span>
                        <span className="whitespace-nowrap">
                          Bank{' '}
                          <span
                            className={`font-mono-num tabular-nums ${
                              keuRtAfter.transferDelta > 0
                                ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                : keuRtAfter.transferDelta < 0
                                ? 'font-bold text-rose-700 dark:text-rose-400'
                                : 'font-semibold text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {formatSaldoRupiah(keuRtAfter.transferAfter)}
                          </span>
                        </span>
                      </p>
                    )}
                  </div>
                </div>
                    </React.Fragment>
                  );
                });
                })()
              )}
            </div>
          </section>
        );
      })()}

      {/* Photo Proof Lightbox Modal */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau foto bukti pembayaran"
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 overscroll-contain touch-none"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl bg-white dark:bg-slate-900 p-4 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden touch-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3 px-1">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Foto Bukti Pembayaran
              </p>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={previewImage}
              alt="Bukti transfer warga"
              className="w-full max-h-[70vh] object-contain rounded-2xl bg-slate-100 dark:bg-slate-950"
            />
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectingTx && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
        >
          <div className="max-w-md w-full rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-safe space-y-4 shadow-2xl overflow-hidden touch-auto">
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              Tolak Bukti Pembayaran
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Berikan alasan singkat untuk {rejectingTx.residentName} agar warga dapat mengunggah ulang bukti yang benar.
            </p>
            <input
              type="text"
              maxLength={180}
              placeholder="Foto buram / nominal tidak sesuai mutasi rekening"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
            />
            <div className="flex justify-end gap-3">
              <CancelButton
                onClick={() => setRejectingTx(null)}
                className="min-h-[44px] px-4 rounded-xl text-sm"
              >
                Batal
              </CancelButton>
              <button
                type="button"
                disabled={Boolean(verifyingTxId)}
                onClick={() => {
                  const target = rejectingTx;
                  const reason = rejectReason.trim() || 'Bukti pembayaran perlu diperbaiki.';
                  setRejectingTx(null);
                  void handleVerifyTransaction(target, 'rejected', reason);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold cursor-pointer"
              >
                Konfirmasi Tolak
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Edit Opening Balance (Saldo Awal) Modal — Khusus Admin & Bendahara */}
      {canEditOpeningBalance && editingOpeningAccount && (() => {
        const targetSummary = accountSummaries.allById[editingOpeningAccount];
        if (!targetSummary) return null;
        const targetDisplayLabel = targetSummary.meta.label;
        const isKeuRtSplit = editingOpeningAccount === 'keu_rt';
        const keuRtOpeningPrev = isKeuRtSplit ? getKeuRtOpeningBreakdown() : null;
        const existingOpeningTx = isKeuRtSplit
          ? keuRtOpeningPrev?.tunaiTx || keuRtOpeningPrev?.bankTx || keuRtOpeningPrev?.legacyTx
          : transactions.find((t) => t.id === getOpeningBalanceRecordId(editingOpeningAccount));

        const parsedNextTunai =
          openingTunaiAmount.trim() === '' ? 0 : parseNominalInput(openingTunaiAmount);
        const parsedNextTransfer =
          openingTransferAmount.trim() === '' ? 0 : parseNominalInput(openingTransferAmount);
        const parsedNextOpening = isKeuRtSplit
          ? parsedNextTunai + parsedNextTransfer
          : openingAmount.trim() === ''
          ? 0
          : parseNominalInput(openingAmount);

        const projectedBalance =
          targetSummary.balance - targetSummary.openingBalance + parsedNextOpening;
        const projectedKeuRtTunai = isKeuRtSplit
          ? keuRtBreakdown.tunaiBalance - (keuRtOpeningPrev?.tunai || 0) + parsedNextTunai
          : 0;
        const projectedKeuRtBank = isKeuRtSplit
          ? keuRtBreakdown.transferBalance - (keuRtOpeningPrev?.bank || 0) + parsedNextTransfer
          : 0;

        const resetOpeningDateTime = () => {
          const base = resolveTransactionDate(existingOpeningTx?.createdAt) ?? new Date();
          setOpeningDateText(formatDateDdMmmYy(base));
          setOpeningTimeText(formatTime24h(base));
          setOpeningDateTimeCustom(false);
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Edit Saldo Awal ${targetDisplayLabel}`}
            onClick={() => !savingOpening && setEditingOpeningAccount(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-lg w-full max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden touch-auto"
            >
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    {renderAccountIcon(editingOpeningAccount, 'w-4 h-4')}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      Edit Saldo Awal · {targetDisplayLabel}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {targetSummary.meta.balanceLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingOpening}
                  onClick={() => setEditingOpeningAccount(null)}
                  aria-label="Tutup edit saldo awal"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleOpeningBalanceSubmit(e)}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar overscroll-contain touch-pan-y p-5 space-y-4">
                  {openingError && (
                    <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs sm:text-sm text-red-700 dark:text-red-300">
                      {openingError}
                    </div>
                  )}

                  <IndonesianDateTimePicker
                    dateText={openingDateText}
                    timeText={openingTimeText}
                    isCustom={openingDateTimeCustom}
                    onDateTextChange={(nextText) => {
                      setOpeningDateText(nextText);
                      setOpeningDateTimeCustom(true);
                    }}
                    onTimeTextChange={(nextText) => {
                      setOpeningTimeText(nextText);
                      setOpeningDateTimeCustom(true);
                    }}
                    onResetToNow={resetOpeningDateTime}
                  />

                  {isKeuRtSplit ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Saldo Awal Tunai (Rp)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="0"
                            value={openingTunaiAmount}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '');
                              setOpeningTunaiAmount(digits ? formatNominalInput(digits) : '');
                            }}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono-num"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Saldo Awal Bank / Transfer (Rp)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="0"
                            value={openingTransferAmount}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '');
                              setOpeningTransferAmount(digits ? formatNominalInput(digits) : '');
                            }}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono-num"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pisahkan nominal saldo awal Tunai dan Bank/Transfer. Isi 0 atau kosongkan keduanya untuk menghapus saldo awal akun ini.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Metode Pembayaran
                          </label>
                          <DownwardSelect
                            value={openingPaymentMethod}
                            ariaLabel="Metode Pembayaran Saldo Awal"
                            onChange={(val) =>
                              setOpeningPaymentMethod(val === 'transfer' ? 'transfer' : 'tunai')
                            }
                            options={[
                              { value: 'tunai', label: 'Tunai' },
                              { value: 'transfer', label: 'Transfer' },
                            ]}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Nominal Saldo Awal (Rp)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="0"
                            value={openingAmount}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '');
                              setOpeningAmount(digits ? formatNominalInput(digits) : '');
                            }}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono-num"
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Isi 0 atau kosongkan untuk menghapus saldo awal akun ini.
                      </p>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      Catatan (Opsional)
                    </label>
                    <input
                      type="text"
                      maxLength={250}
                      value={openingNotes}
                      onChange={(e) => setOpeningNotes(e.target.value)}
                      placeholder={`Contoh: Saldo awal ${targetDisplayLabel} hasil serah terima kas`}
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs">
                    {isKeuRtSplit ? (
                      <>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span>Saldo Awal Sebelumnya</span>
                          <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatRupiah(targetSummary.openingBalance)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                          <span>↳ Tunai / Bank Sebelumnya</span>
                          <span className="font-mono-num tabular-nums">
                            {formatRupiah(keuRtOpeningPrev?.tunai || 0)} /{' '}
                            {formatRupiah(keuRtOpeningPrev?.bank || 0)}
                          </span>
                        </div>
                        <div className="pt-1 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span>Proyeksi {targetDisplayLabel} (Tunai)</span>
                          <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatRupiah(projectedKeuRtTunai)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span>Proyeksi {targetDisplayLabel} (Bank)</span>
                          <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatRupiah(projectedKeuRtBank)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-700 dark:text-slate-300 font-semibold">
                          <span>Proyeksi Total {targetSummary.meta.balanceLabel}</span>
                          <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatRupiah(projectedBalance)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span>Saldo Awal Sebelumnya</span>
                          <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                            {formatRupiah(targetSummary.openingBalance)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                          <span>Proyeksi {targetSummary.meta.balanceLabel}</span>
                          <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatRupiah(projectedBalance)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3.5 pb-safe border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2.5 shrink-0">
                  <CancelButton
                    disabled={savingOpening}
                    onClick={() => setEditingOpeningAccount(null)}
                    className="min-h-[44px] px-4 rounded-xl text-sm"
                  >
                    Batal
                  </CancelButton>
                  <button
                    type="submit"
                    disabled={savingOpening}
                    className="min-h-[44px] px-5 rounded-xl border border-emerald-700 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-55 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {savingOpening ? 'Menyimpan...' : 'Simpan Saldo Awal'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Edit / Resubmit Transaction Modal — Aligned with Catat Transaksi */}
      {editingTx && (() => {
        const isSingleTransferEdit =
          editingTx.category === 'pindah_buku' && Boolean(getSingleTransferDetails(editingTx));
        const isSpecialTransferOrOpening =
          isInternalTransferCategory(editingTx.category) || editingTx.category === 'saldo_awal';
        const canSwitchFlowType = canRecordIncomeOrVerify && !isSpecialTransferOrOpening;
        const editExcludeIds = editTxMode === 'edit' ? [editingTx.id] : undefined;
        const parsedEditAmount = parseNominalInput(editTxAmount);

        const editCategoryGroupsRaw =
          editTxType === 'income'
            ? adminIncomeCategoryGroups
            : isExpenseTransferOnlyKas
            ? effectiveAdminExpenseCategoryGroups
            : adminExpenseCategoryGroups;
        const editCategoryGroups = editCategoryGroupsRaw.map((group) => ({
          label: group.groupLabel,
          options: group.items.map((item) => ({
            value: item.id,
            label: item.label,
            description: item.description,
          })),
        }));
        const allEditCategoryIds = editCategoryGroups.flatMap((g) =>
          g.options.map((o) => o.value)
        );
        const editCategoryGroupsWithCurrent =
          !isSpecialTransferOrOpening &&
          editTxCategory &&
          !allEditCategoryIds.includes(editTxCategory)
            ? [
                {
                  label: 'KATEGORI SAAT INI',
                  options: [
                    {
                      value: editTxCategory,
                      label: getCategoryLabel(editTxCategory),
                    },
                  ],
                },
                ...editCategoryGroups,
              ]
            : editCategoryGroups;

        const effectiveEditExpenseSourceAccount: TransferAccountId =
          isScopedCoordinator && assignedCoordinatorAccount
            ? assignedCoordinatorAccount
            : editExpenseSourceAccount;
        const editActiveAccountMeta = getTransferAccountMeta(
          editTxType === 'expense' && !isSpecialTransferOrOpening
            ? effectiveEditExpenseSourceAccount
            : editTxPaymentMethod
        );

        const editKeuRtBreakdown = getAccountMethodBalanceBreakdown(transactions, 'keu_rt', {
          excludeTxIds: editExcludeIds,
          accountsOverride: financialAccounts,
          activitiesOverride: activities,
        });

        const editExpenseSourceBreakdown = getAccountMethodBalanceBreakdown(
          transactions,
          effectiveEditExpenseSourceAccount,
          {
            excludeTxIds: editExcludeIds,
            accountsOverride: financialAccounts,
            activitiesOverride: activities,
          }
        );
        const editEffectiveStatus = canRecordIncomeOrVerify ? editTxStatus : editingTx.status;
        const editExpenseBalanceCheck = validateSourceAccountBalance({
          transactions,
          sourceAccountId: effectiveEditExpenseSourceAccount,
          channel: editExpensePaymentMethod,
          amount:
            editEffectiveStatus === 'approved' || editEffectiveStatus === 'kurang_bayar'
              ? parsedEditAmount
              : 0,
          excludeTxIds: editExcludeIds,
          accountsOverride: financialAccounts,
          activitiesOverride: activities,
        });

        const effectiveEditTransferFromEndpoint: TransferEndpointId =
          isScopedCoordinator && assignedCoordinatorAccount
            ? assignedCoordinatorAccount
            : editTransferFrom;
        const effectiveEditTransferToEndpoint: TransferEndpointId =
          isScopedCoordinator && assignedCoordinatorAccount ? 'keu_rt' : editTransferTo;
        const editTransferFromParsed = parseTransferEndpoint(effectiveEditTransferFromEndpoint);
        const editTransferToParsed = parseTransferEndpoint(effectiveEditTransferToEndpoint);
        const effectiveEditTransferFromAccount: TransferAccountId =
          editTransferFromParsed.accountId;
        const effectiveEditTransferToAccount: TransferAccountId = editTransferToParsed.accountId;
        const editTransferFromKind =
          accountSummaries.allById[effectiveEditTransferFromAccount]?.meta.kind;
        const effectiveEditTransferFromChannel: 'tunai' | 'transfer' =
          editTransferFromParsed.fixedChannel ??
          (editTransferFromKind === 'receivable' || editTransferFromKind === 'liability'
            ? editTransferToParsed.fixedChannel
            : null) ??
          editTransferPaymentMethod;
        const effectiveEditTransferToChannel: 'tunai' | 'transfer' =
          editTransferToParsed.fixedChannel ?? effectiveEditTransferFromChannel;
        const isEditKeuRtInternalTransfer =
          effectiveEditTransferFromAccount === 'keu_rt' &&
          effectiveEditTransferToAccount === 'keu_rt' &&
          effectiveEditTransferFromChannel !== effectiveEditTransferToChannel;

        const editTransferSpecs = getTransferLegSpecs(
          effectiveEditTransferFromAccount,
          effectiveEditTransferToAccount,
          parsedEditAmount,
          {
            fromChannel:
              effectiveEditTransferFromAccount === 'keu_rt'
                ? effectiveEditTransferFromChannel
                : undefined,
            toChannel:
              effectiveEditTransferToAccount === 'keu_rt'
                ? effectiveEditTransferToChannel
                : undefined,
          }
        );
        const editTransferSourceBreakdown = getAccountMethodBalanceBreakdown(
          transactions,
          effectiveEditTransferFromAccount,
          {
            excludeTxIds: editExcludeIds,
            accountsOverride: financialAccounts,
            activitiesOverride: activities,
          }
        );
        const editTransferDestBreakdown = getAccountMethodBalanceBreakdown(
          transactions,
          effectiveEditTransferToAccount,
          {
            excludeTxIds: editExcludeIds,
            accountsOverride: financialAccounts,
            activitiesOverride: activities,
          }
        );
        const editTransferBalanceCheck = validateSourceAccountBalance({
          transactions,
          sourceAccountId: effectiveEditTransferFromAccount,
          channel: effectiveEditTransferFromChannel,
          amount: parsedEditAmount,
          excludeTxIds: editExcludeIds,
          enforceForDelta: editTransferSpecs.fromDelta < 0 ? 'negative' : 'none',
          accountsOverride: financialAccounts,
          activitiesOverride: activities,
        });

        const editTransferDestDebtCheck = validateTransferDestinationBalance({
          transactions,
          destinationAccountId: effectiveEditTransferToAccount,
          amount: parsedEditAmount,
          excludeTxIds: editExcludeIds,
          accountsOverride: financialAccounts,
          activitiesOverride: activities,
        });

        const isEditInsufficientSourceBalance =
          !savingEditTx &&
          parsedEditAmount > 0 &&
          ((isSingleTransferEdit && !editTransferBalanceCheck.sufficient) ||
            (!isSingleTransferEdit &&
              !isSpecialTransferOrOpening &&
              editTxType === 'expense' &&
              !editExpenseBalanceCheck.sufficient));
        const isEditTransferDestOverpaid =
          !savingEditTx &&
          parsedEditAmount > 0 &&
          isSingleTransferEdit &&
          !editTransferDestDebtCheck.valid;

        const editIncomeMethodIsKeuRt =
          normalizeTransferAccount(editTxPaymentMethod) === 'keu_rt';

        const editAccountGroups = (() => {
          if (isScopedCoordinator && assignedCoordinatorAccount) {
            return [
              {
                label: 'AKUN KEGIATAN KOORDINATOR',
                options: [
                  {
                    value: assignedCoordinatorAccount,
                    label: getPaymentMethodLabel(assignedCoordinatorAccount),
                  },
                ],
              },
            ];
          }
          const currentAccount = normalizeTransferAccount(editTxPaymentMethod);
          const filteredCore = accountSummaries.accounts
            .filter(
              (acc) =>
                acc.meta.kind === 'asset' ||
                (isSpecialTransferOrOpening && acc.meta.id === currentAccount) ||
                acc.meta.id === currentAccount
            )
            .map((acc) => ({
              value: acc.meta.id,
              label: acc.meta.label,
            }));
          return [
            {
              label: 'AKUN KEUANGAN',
              options: filteredCore,
            },
            ...(accountSummaries.coordinatorAccounts.length > 0
              ? [
                  {
                    label: 'AKUN KEGIATAN',
                    options: accountSummaries.coordinatorAccounts.map((coord) => ({
                      value: coord.meta.id,
                      label: coord.meta.label,
                    })),
                  },
                ]
              : []),
          ];
        })();

        const editExpenseSourceGroups =
          isScopedCoordinator && assignedCoordinatorAccount
            ? [
                {
                  label: 'AKUN KEGIATAN KOORDINATOR',
                  options: [
                    {
                      value: assignedCoordinatorAccount,
                      label: `${getPaymentMethodLabel(assignedCoordinatorAccount)} (${formatRupiah(
                        accountSummaries.allById[assignedCoordinatorAccount]?.balance || 0
                      )})`,
                    },
                  ],
                },
              ]
            : buildExpenseSourceGroups(accountSummaries, editExpenseSourceAccount);

        const resetEditTxDateTimeToOriginalOrNow = () => {
          const base =
            (editTxMode === 'edit' ? resolveTransactionDate(editingTx.createdAt) : null) ??
            new Date();
          setEditTxDateText(formatDateDdMmmYy(base));
          setEditTxTimeText(formatTime24h(base));
          setEditTxDateTimeCustom(false);
        };

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editTxMode === 'resubmit' ? 'Kirim Ulang Transaksi' : 'Edit Transaksi'}
            onClick={() => !savingEditTx && setEditingTx(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-xl w-full max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden touch-auto"
            >
              <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
                <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>

              {/* Header — Mirrors Catat Transaksi */}
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isSingleTransferEdit
                        ? 'bg-blue-100 dark:bg-blue-950/80 text-blue-700 dark:text-blue-400'
                        : editTxType === 'income'
                        ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400'
                        : 'bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {isSingleTransferEdit ? (
                      <ArrowLeftRight className="w-4 h-4" />
                    ) : (
                      renderAccountIcon(editActiveAccountMeta.id, 'w-4 h-4')
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                        {editTxMode === 'resubmit' ? 'Kirim Ulang' : 'Edit Transaksi'} ·{' '}
                        {isSingleTransferEdit ? 'Pindah Buku' : editActiveAccountMeta.label}
                      </h3>
                      {editTxMode === 'resubmit' && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 text-[10px] font-bold leading-none shrink-0">
                          Pembaruan
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                      {editingTx.residentName} · {editingTx.houseBlock} ·{' '}
                      {formatTimestamp(editingTx.createdAt)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={savingEditTx}
                  onClick={() => setEditingTx(null)}
                  aria-label="Tutup form transaksi"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleEditTransactionSubmit(e)}
                className="flex-1 min-h-0 flex flex-col overflow-hidden"
              >
                {/* Frozen Flow Toggle Header (when applicable) */}
                {canSwitchFlowType && (
                  <div className="px-4 sm:px-5 pt-3.5 pb-3 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
                    <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      Jenis Transaksi
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setEditTxError(null);
                          setEditTxType('income');
                          const isValidIncomeCat = adminIncomeCategoryGroups.some((g) =>
                            g.items.some((item) => item.id === editTxCategory)
                          );
                          if (!isValidIncomeCat) {
                            const firstCat = adminIncomeCategoryGroups[0]?.items[0]?.id;
                            if (firstCat) setEditTxCategory(firstCat);
                          }
                        }}
                        className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                          editTxType === 'income'
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-emerald-700 hover:text-white'
                        }`}
                      >
                        <ArrowDownLeft className="w-4 h-4 shrink-0" />
                        <span>Penerimaan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditTxError(null);
                          setEditTxType('expense');
                          const isValidExpenseCat = adminExpenseCategoryGroups.some((g) =>
                            g.items.some((item) => item.id === editTxCategory)
                          );
                          if (!isValidExpenseCat) {
                            const firstCat = adminExpenseCategoryGroups[0]?.items[0]?.id;
                            if (firstCat) setEditTxCategory(firstCat);
                          }
                        }}
                        className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                          editTxType === 'expense'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-rose-600 hover:text-white'
                        }`}
                      >
                        <ArrowUpRight className="w-4 h-4 shrink-0" />
                        <span>Pengeluaran</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Scrollable Body */}
                <div
                  ref={editFormScrollRef}
                  className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden no-scrollbar overscroll-contain touch-pan-y p-4 sm:p-5 space-y-4"
                >
                  <div className="rounded-xl bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/80 px-3.5 py-2.5 text-xs text-sky-800 dark:text-sky-200 leading-relaxed">
                    {editTxMode === 'resubmit'
                      ? 'Transaksi sebelumnya tetap tercatat di riwayat. Transaksi kirim ulang ini akan ditambahkan dengan label Pembaruan di Kas & Iuran, Beranda, dan Laporan.'
                      : 'Perubahan transaksi ini akan langsung diperbarui di Kas & Iuran, Beranda, dan Laporan.'}
                  </div>

                  {editTxError && (
                    <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3.5 text-sm text-red-700 dark:text-red-300">
                      {editTxError}
                    </div>
                  )}

                  {canSetCustomTransactionDateTime && (
                    <IndonesianDateTimePicker
                      dateText={editTxDateText}
                      timeText={editTxTimeText}
                      isCustom={editTxDateTimeCustom}
                      onDateTextChange={(nextText, parsed: ParsedCalendarDate | null) => {
                        setEditTxDateText(nextText);
                        setEditTxDateTimeCustom(true);
                        if (parsed && (isSingleTransferEdit || editTxType === 'expense')) {
                          setEditTxBillingMonth(
                            `${parsed.year}-${String(parsed.month).padStart(2, '0')}`
                          );
                        }
                      }}
                      onTimeTextChange={(nextText, _parsed: ParsedTime24h | null) => {
                        setEditTxTimeText(nextText);
                        setEditTxDateTimeCustom(true);
                      }}
                      onResetToNow={resetEditTxDateTimeToOriginalOrNow}
                    />
                  )}

                  {isSingleTransferEdit ? (
                    <>
                      {/* Pindah Buku Edit Layout — Identical to Catat Transaksi */}
                      <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-end">
                        <div className="sm:col-span-5">
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Dari Akun (Sumber)
                          </label>
                          {isScopedCoordinator && assignedCoordinatorAccount ? (
                            <div className="w-full min-h-[46px] px-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 text-slate-900 dark:text-slate-100 text-sm font-semibold flex items-center justify-between gap-2">
                              <span className="truncate">
                                {getPaymentMethodLabel(assignedCoordinatorAccount)}
                              </span>
                              <span className="font-mono-num text-xs text-indigo-700 dark:text-indigo-300 shrink-0">
                                {formatRupiah(editTransferSourceBreakdown.totalBalance)}
                              </span>
                            </div>
                          ) : (
                            <DownwardSelect
                              value={editTransferFrom}
                              ariaLabel="Dari Akun"
                              onChange={(val) => {
                                const nextFrom = val as TransferEndpointId;
                                setEditTxError(null);
                                setEditTransferFrom(nextFrom);
                                if (nextFrom === 'keu_rt_bank') {
                                  setEditTransferPaymentMethod('transfer');
                                } else if (nextFrom === 'keu_rt_tunai') {
                                  setEditTransferPaymentMethod('tunai');
                                }
                                const validToIds = getGroupOptionValues(
                                  buildTransferToGroups(
                                    nextFrom,
                                    accountSummaries,
                                    editKeuRtBreakdown,
                                    editTransferTo
                                  )
                                ) as TransferEndpointId[];
                                if (
                                  nextFrom === editTransferTo ||
                                  !validToIds.includes(editTransferTo)
                                ) {
                                  const fallbackTo: TransferEndpointId =
                                    validToIds.find((id) => id !== nextFrom) || 'keu_rt_tunai';
                                  setEditTransferTo(fallbackTo);
                                  if (fallbackTo === 'keu_rt_bank') {
                                    setEditTransferPaymentMethod('transfer');
                                  } else if (fallbackTo === 'keu_rt_tunai') {
                                    setEditTransferPaymentMethod('tunai');
                                  }
                                }
                              }}
                              groups={buildTransferFromGroups(
                                accountSummaries,
                                editKeuRtBreakdown,
                                editTransferFrom
                              )}
                              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                            />
                          )}
                        </div>

                        <div className="sm:col-span-1 flex justify-center">
                          {isScopedCoordinator && assignedCoordinatorAccount ? (
                            <div
                              aria-hidden="true"
                              title="Transfer 1 arah ke Keu. RT"
                              className="h-10 w-10 sm:h-[46px] sm:w-[46px] rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0"
                            >
                              <ArrowUpRight className="w-4 h-4" />
                            </div>
                          ) : (() => {
                            const canSwapEditTransfer = canSwapTransferPair(
                              editTransferFrom,
                              editTransferTo,
                              accountSummaries,
                              editKeuRtBreakdown
                            );
                            return (
                              <button
                                type="button"
                                disabled={!canSwapEditTransfer}
                                onClick={() => {
                                  if (!canSwapEditTransfer) return;
                                  const prevFrom = editTransferFrom;
                                  const prevTo = editTransferTo;
                                  setEditTxError(null);
                                  setEditTransferFrom(prevTo);
                                  setEditTransferTo(prevFrom);
                                  if (prevTo === 'keu_rt_bank' || prevFrom === 'keu_rt_bank') {
                                    setEditTransferPaymentMethod('transfer');
                                  } else if (
                                    prevTo === 'keu_rt_tunai' ||
                                    prevFrom === 'keu_rt_tunai'
                                  ) {
                                    setEditTransferPaymentMethod('tunai');
                                  }
                                }}
                                title={
                                  canSwapEditTransfer
                                    ? 'Tukar akun asal & tujuan'
                                    : 'Tukar akun tidak tersedia untuk pasangan akun sumber/tujuan ini'
                                }
                                aria-label="Tukar akun asal dan tujuan"
                                className="h-10 w-10 sm:h-[46px] sm:w-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-blue-600 hover:border-blue-600 hover:text-white text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-slate-50 dark:disabled:hover:bg-slate-800/60 disabled:hover:border-slate-300 dark:disabled:hover:border-slate-700 disabled:hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                              >
                                <ArrowLeftRight className="w-4 h-4" />
                              </button>
                            );
                          })()}
                        </div>

                        <div className="sm:col-span-5">
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Ke Akun (Tujuan)
                          </label>
                          {isScopedCoordinator && assignedCoordinatorAccount ? (
                            <div className="w-full min-h-[46px] px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100 text-sm font-semibold flex items-center justify-between gap-2">
                              <span className="truncate">Keu. RT</span>
                              <span className="font-mono-num text-xs text-emerald-700 dark:text-emerald-300 shrink-0">
                                {formatRupiah(editKeuRtBreakdown.totalBalance)}
                              </span>
                            </div>
                          ) : (
                            <DownwardSelect
                              value={editTransferTo}
                              ariaLabel="Ke Akun"
                              onChange={(val) => {
                                const nextTo = val as TransferEndpointId;
                                setEditTxError(null);
                                setEditTransferTo(nextTo);
                                if (nextTo === 'keu_rt_bank') {
                                  setEditTransferPaymentMethod('transfer');
                                } else if (nextTo === 'keu_rt_tunai') {
                                  setEditTransferPaymentMethod('tunai');
                                }
                              }}
                              groups={buildTransferToGroups(
                                effectiveEditTransferFromEndpoint,
                                accountSummaries,
                                editKeuRtBreakdown,
                                editTransferTo
                              )}
                              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                            />
                          )}
                        </div>
                      </div>

                      {/* Metode Pembayaran Pindah Buku */}
                      {(() => {
                        const isRepaymentToFixedKeuRt =
                          editTransferFromKind === 'receivable' &&
                          editTransferToParsed.fixedChannel !== null;
                        const isDebtFundingToFixedKeuRt =
                          editTransferFromKind === 'liability' &&
                          editTransferToParsed.fixedChannel !== null;
                        return (
                          <div className="min-w-0">
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                              {isEditKeuRtInternalTransfer
                                ? 'Alur Pindah Buku Keu. RT'
                                : isRepaymentToFixedKeuRt
                                ? 'Metode Penerimaan Pelunasan (Sesuai Tujuan)'
                                : isDebtFundingToFixedKeuRt
                                ? 'Metode Penerimaan Dana Hutang (Sesuai Tujuan)'
                                : editTransferFromParsed.fixedChannel !== null
                                ? 'Metode Pembayaran (Sesuai Sumber)'
                                : 'Metode Pembayaran'}
                            </label>
                            {isEditKeuRtInternalTransfer ? (
                              <div className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
                                <span>
                                  {effectiveEditTransferFromChannel === 'transfer'
                                    ? 'Tarik Tunai · Keu. RT Bank → Keu. RT Tunai'
                                    : 'Setor Tunai · Keu. RT Tunai → Keu. RT Bank'}
                                </span>
                                <span className="font-mono-num text-xs text-blue-700 dark:text-blue-300">
                                  Saldo Sumber:{' '}
                                  {formatRupiah(editTransferBalanceCheck.availableMethodBalance)}
                                </span>
                              </div>
                            ) : isRepaymentToFixedKeuRt ? (
                              <div className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
                                <span>
                                  {effectiveEditTransferToChannel === 'transfer'
                                    ? 'Transfer · Masuk ke Rekening Bank Keu. RT'
                                    : 'Tunai · Masuk ke Kas Tunai Keu. RT'}
                                </span>
                                <span className="font-mono-num text-xs text-emerald-700 dark:text-emerald-300">
                                  Sisa Piutang:{' '}
                                  {formatRupiah(editTransferSourceBreakdown.totalBalance)}
                                </span>
                              </div>
                            ) : isDebtFundingToFixedKeuRt ? (
                              <div className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
                                <span>
                                  {effectiveEditTransferToChannel === 'transfer'
                                    ? 'Transfer · Masuk ke Rekening Bank Keu. RT'
                                    : 'Tunai · Masuk ke Kas Tunai Keu. RT'}
                                </span>
                                <span className="font-mono-num text-xs text-amber-800 dark:text-amber-300">
                                  Sisa Hutang:{' '}
                                  {formatRupiah(editTransferSourceBreakdown.totalBalance)}
                                </span>
                              </div>
                            ) : editTransferFromParsed.fixedChannel !== null ? (
                              <div className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-slate-800 dark:text-slate-200 text-sm font-semibold flex flex-wrap items-center justify-between gap-2">
                                <span>
                                  {effectiveEditTransferFromChannel === 'transfer'
                                    ? 'Transfer (Rekening Bank Keu. RT)'
                                    : 'Tunai (Kas Tunai Keu. RT)'}
                                </span>
                                <span className="font-mono-num text-xs text-slate-600 dark:text-slate-300">
                                  Saldo:{' '}
                                  {formatRupiah(editTransferBalanceCheck.availableMethodBalance)}
                                </span>
                              </div>
                            ) : (
                              <DownwardSelect
                                value={editTransferPaymentMethod}
                                ariaLabel="Metode Pembayaran"
                                onChange={(val) => {
                                  setEditTxError(null);
                                  setEditTransferPaymentMethod(val as 'transfer' | 'tunai');
                                }}
                                options={[
                                  {
                                    value: 'transfer',
                                    label: editTransferBalanceCheck.perMethodEnforced
                                      ? `Transfer (Saldo: ${formatRupiah(
                                          editTransferSourceBreakdown.transferBalance
                                        )})`
                                      : 'Transfer',
                                  },
                                  {
                                    value: 'tunai',
                                    label: editTransferBalanceCheck.perMethodEnforced
                                      ? `Tunai (Saldo: ${formatRupiah(
                                          editTransferSourceBreakdown.tunaiBalance
                                        )})`
                                      : 'Tunai',
                                  },
                                ]}
                                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            )}
                          </div>
                        );
                      })()}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                        <div>
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Nominal (Rp)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            placeholder="0"
                            value={editTxAmount}
                            onChange={(e) => setEditTxAmount(formatNominalInput(e.target.value))}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Bulan Buku
                          </label>
                          <input
                            type="month"
                            required
                            value={editTxBillingMonth}
                            onChange={(e) => setEditTxBillingMonth(e.target.value)}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                          />
                        </div>
                      </div>

                      {/* Live Transfer Impact Preview */}
                      {(() => {
                        const fromSummary =
                          accountSummaries.allById[effectiveEditTransferFromAccount];
                        const toSummary =
                          accountSummaries.allById[effectiveEditTransferToAccount];
                        const fromAccountTitle =
                          effectiveEditTransferFromEndpoint === 'keu_rt_bank'
                            ? 'Keu. RT · Bank'
                            : effectiveEditTransferFromEndpoint === 'keu_rt_tunai'
                            ? 'Keu. RT · Tunai'
                            : getPaymentMethodLabel(effectiveEditTransferFromAccount);
                        const toAccountTitle =
                          effectiveEditTransferToEndpoint === 'keu_rt_bank'
                            ? 'Keu. RT · Bank'
                            : effectiveEditTransferToEndpoint === 'keu_rt_tunai'
                            ? 'Keu. RT · Tunai'
                            : getPaymentMethodLabel(effectiveEditTransferToAccount);
                        const fromMethodBalance =
                          editTransferBalanceCheck.availableMethodBalance;
                        const fromMethodLabel =
                          effectiveEditTransferFromEndpoint === 'keu_rt_bank'
                            ? 'Bank'
                            : effectiveEditTransferFromEndpoint === 'keu_rt_tunai'
                            ? 'Tunai'
                            : editTransferBalanceCheck.channelLabel;
                        const toMethodBalance =
                          effectiveEditTransferToChannel === 'transfer'
                            ? editTransferDestBreakdown.transferBalance
                            : editTransferDestBreakdown.tunaiBalance;
                        const toMethodLabel =
                          effectiveEditTransferToEndpoint === 'keu_rt_bank'
                            ? 'Bank'
                            : effectiveEditTransferToEndpoint === 'keu_rt_tunai'
                            ? 'Tunai'
                            : effectiveEditTransferToChannel === 'transfer'
                            ? 'Transfer'
                            : 'Tunai';
                        const showDelta = !savingEditTx && parsedEditAmount > 0;
                        const notEnough = showDelta && !editTransferBalanceCheck.sufficient;
                        const destInvalid = showDelta && !editTransferDestDebtCheck.valid;
                        const hasBlockingError = notEnough || destInvalid;

                        return (
                          <div
                            className={`rounded-xl border p-3.5 space-y-2 text-xs ${
                              hasBlockingError
                                ? 'bg-red-50/80 dark:bg-red-950/30 border-red-300 dark:border-red-800'
                                : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <p className="font-bold text-slate-800 dark:text-slate-200">
                              Pratinjau Dampak Saldo Akun
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div
                                className={`rounded-lg bg-white dark:bg-slate-900 border p-2.5 ${
                                  notEnough
                                    ? 'border-red-300 dark:border-red-800'
                                    : 'border-slate-200 dark:border-slate-800'
                                }`}
                              >
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {fromAccountTitle} ·{' '}
                                  {isEditKeuRtInternalTransfer
                                    ? `Saldo ${fromMethodLabel}`
                                    : fromSummary?.meta.balanceLabel || 'Saldo'}
                                </p>
                                {isEditKeuRtInternalTransfer ? (
                                  <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                    {formatRupiah(fromMethodBalance)}
                                    {showDelta && (
                                      <span
                                        className={
                                          notEnough
                                            ? ' text-red-600 dark:text-red-400'
                                            : ' text-rose-600 dark:text-rose-400'
                                        }
                                      >
                                        {' '}→ {formatRupiah(fromMethodBalance - parsedEditAmount)}
                                      </span>
                                    )}
                                  </p>
                                ) : (
                                  <>
                                    <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                      {formatRupiah(editTransferSourceBreakdown.totalBalance)}
                                      {showDelta && (
                                        <span
                                          className={
                                            notEnough
                                              ? ' text-red-600 dark:text-red-400'
                                              : editTransferSpecs.fromDelta >= 0
                                              ? ' text-emerald-700 dark:text-emerald-400'
                                              : ' text-rose-600 dark:text-rose-400'
                                          }
                                        >
                                          {' '}→{' '}
                                          {formatRupiah(
                                            editTransferSourceBreakdown.totalBalance +
                                              editTransferSpecs.fromDelta
                                          )}
                                        </span>
                                      )}
                                    </p>
                                    {editTransferBalanceCheck.perMethodEnforced && (
                                      <p className="mt-1 text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                                        Saldo {fromMethodLabel}:{' '}
                                        <span className="font-bold">
                                          {formatRupiah(fromMethodBalance)}
                                        </span>
                                        {showDelta && (
                                          <span
                                            className={
                                              notEnough
                                                ? ' font-bold text-red-600 dark:text-red-400'
                                                : ' font-bold text-rose-600 dark:text-rose-400'
                                            }
                                          >
                                            {' '}→ {formatRupiah(fromMethodBalance - parsedEditAmount)}
                                          </span>
                                        )}
                                      </p>
                                    )}
                                  </>
                                )}
                              </div>
                              <div
                                className={`rounded-lg bg-white dark:bg-slate-900 border p-2.5 ${
                                  destInvalid
                                    ? 'border-red-300 dark:border-red-800'
                                    : 'border-slate-200 dark:border-slate-800'
                                }`}
                              >
                                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                  {toAccountTitle} ·{' '}
                                  {isEditKeuRtInternalTransfer
                                    ? `Saldo ${toMethodLabel}`
                                    : toSummary?.meta.balanceLabel || 'Saldo'}
                                </p>
                                {isEditKeuRtInternalTransfer ? (
                                  <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                    {formatRupiah(toMethodBalance)}
                                    {showDelta && (
                                      <span className=" text-emerald-700 dark:text-emerald-400">
                                        {' '}→ {formatRupiah(toMethodBalance + parsedEditAmount)}
                                      </span>
                                    )}
                                  </p>
                                ) : (
                                  <>
                                    <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                      {formatRupiah(editTransferDestBreakdown.totalBalance)}
                                      {showDelta && (
                                        <span
                                          className={
                                            destInvalid
                                              ? ' text-red-600 dark:text-red-400'
                                              : editTransferSpecs.toDelta >= 0
                                              ? ' text-emerald-700 dark:text-emerald-400'
                                              : ' text-rose-600 dark:text-rose-400'
                                          }
                                        >
                                          {' '}→{' '}
                                          {formatRupiah(
                                            editTransferDestBreakdown.totalBalance +
                                              editTransferSpecs.toDelta
                                          )}
                                        </span>
                                      )}
                                    </p>
                                    {(effectiveEditTransferToEndpoint === 'keu_rt_bank' ||
                                      effectiveEditTransferToEndpoint === 'keu_rt_tunai') && (
                                      <p className="mt-1 text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                                        Saldo {toMethodLabel}:{' '}
                                        <span className="font-bold">
                                          {formatRupiah(toMethodBalance)}
                                        </span>
                                        {showDelta && (
                                          <span className=" font-bold text-emerald-700 dark:text-emerald-400">
                                            {' '}→ {formatRupiah(toMethodBalance + parsedEditAmount)}
                                          </span>
                                        )}
                                      </p>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                            {notEnough && editTransferBalanceCheck.errorMessage && (
                              <div className="rounded-lg bg-red-100/80 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-red-700 dark:text-red-300 font-semibold flex items-start gap-2 leading-snug">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>
                                  {editTransferBalanceCheck.errorMessage} Perubahan pindah buku
                                  tidak dapat disimpan.
                                </span>
                              </div>
                            )}
                            {destInvalid && editTransferDestDebtCheck.errorMessage && (
                              <div className="rounded-lg bg-red-100/80 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-red-700 dark:text-red-300 font-semibold flex items-start gap-2 leading-snug">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>
                                  {editTransferDestDebtCheck.errorMessage} Pelunasan tidak boleh
                                  melebihi sisa kewajiban.
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          Keterangan Pindah Buku
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={editTxTitle}
                          onChange={(e) => setEditTxTitle(e.target.value)}
                          placeholder={editTransferSpecs.defaultTitle}
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          Catatan (Opsional)
                        </label>
                        <input
                          type="text"
                          maxLength={250}
                          value={editTxNotes}
                          onChange={(e) => setEditTxNotes(e.target.value)}
                          placeholder="Nomor referensi transfer / keterangan pindah buku"
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Standard Penerimaan / Pengeluaran Edit Layout — Aligned with Catat Transaksi */}
                      {editTxType === 'expense' && !isSpecialTransferOrOpening ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                          <div className="min-w-0">
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                              Akun Sumber Dana
                            </label>
                            {isScopedCoordinator && assignedCoordinatorAccount ? (
                              <div className="w-full min-h-[46px] px-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/40 text-slate-900 dark:text-slate-100 text-sm font-semibold flex items-center justify-between gap-2">
                                <span className="truncate">
                                  {getPaymentMethodLabel(assignedCoordinatorAccount)}
                                </span>
                                <span className="font-mono-num text-xs text-indigo-700 dark:text-indigo-300 shrink-0">
                                  {formatRupiah(editExpenseSourceBreakdown.totalBalance)}
                                </span>
                              </div>
                            ) : (
                              <DownwardSelect
                                value={editExpenseSourceAccount}
                                ariaLabel="Akun Sumber Dana"
                                onChange={(val) => {
                                  setEditTxError(null);
                                  setEditExpenseSourceAccount(val as TransferAccountId);
                                }}
                                groups={editExpenseSourceGroups}
                                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            )}
                          </div>

                          <div className="min-w-0">
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                              {editActiveAccountMeta.kind === 'liability'
                                ? 'Metode Bayar Talangan (Info)'
                                : 'Metode Pembayaran'}
                            </label>
                            <DownwardSelect
                              value={editExpensePaymentMethod}
                              ariaLabel="Metode Pembayaran"
                              onChange={(val) => {
                                setEditTxError(null);
                                setEditExpensePaymentMethod(val as 'transfer' | 'tunai');
                              }}
                              options={[
                                {
                                  value: 'transfer',
                                  label: editExpenseBalanceCheck.perMethodEnforced
                                    ? `Transfer (Saldo: ${formatRupiah(
                                        editExpenseSourceBreakdown.transferBalance
                                      )})`
                                    : 'Transfer',
                                },
                                {
                                  value: 'tunai',
                                  label: editExpenseBalanceCheck.perMethodEnforced
                                    ? `Tunai (Saldo: ${formatRupiah(
                                        editExpenseSourceBreakdown.tunaiBalance
                                      )})`
                                    : 'Tunai',
                                },
                              ]}
                              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                          <div className="min-w-0">
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                              {editIncomeMethodIsKeuRt && !isSpecialTransferOrOpening
                                ? 'Metode Pembayaran'
                                : 'Akun / Metode Pembayaran'}
                            </label>
                            {editIncomeMethodIsKeuRt && !isSpecialTransferOrOpening ? (
                              <DownwardSelect
                                value={editTxPaymentMethod === 'transfer' ? 'transfer' : 'tunai'}
                                ariaLabel="Metode Pembayaran"
                                onChange={(val) => setEditTxPaymentMethod(val as PaymentMethod)}
                                options={[
                                  { value: 'transfer', label: 'Transfer' },
                                  { value: 'tunai', label: 'Tunai' },
                                ]}
                                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            ) : (
                              <DownwardSelect
                                value={editTxPaymentMethod}
                                onChange={(val) => setEditTxPaymentMethod(val as PaymentMethod)}
                                ariaLabel="Akun atau Metode Pembayaran"
                                groups={editAccountGroups}
                                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            )}
                          </div>

                          {canRecordIncomeOrVerify &&
                            editTxType === 'income' &&
                            !isSpecialTransferOrOpening && (
                              <div className="min-w-0">
                                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                                  Nama Warga
                                </label>
                                <DownwardSelect
                                  value={editTxResidentUid}
                                  ariaLabel="Nama Warga"
                                  searchable
                                  placeholder="Ketik atau pilih nama warga..."
                                  searchPlaceholder="Ketik nama warga atau blok..."
                                  menuHeader={adminResidentDropdownHeader}
                                  onChange={(val) => setEditTxResidentUid(val)}
                                  options={[
                                    ...(!editTxResidentUid && editingTx.residentName
                                      ? [
                                          {
                                            value: '',
                                            label: `${editingTx.residentName}${
                                              editingTx.houseBlock
                                                ? ` (${editingTx.houseBlock})`
                                                : ''
                                            }`,
                                          },
                                        ]
                                      : []),
                                    ...(includeNonParticipantResidents
                                      ? []
                                      : duesParticipantResidentList.map((r) => ({
                                          value: r.uid,
                                          label: `${r.displayName} (${r.houseBlock || '-'})`,
                                        }))),
                                  ]}
                                  groups={adminResidentSelectGroups}
                                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                                />
                              </div>
                            )}
                        </div>
                      )}

                      {/* Kategori & Periode Bulan */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                        {!isSpecialTransferOrOpening && (
                          <div className="min-w-0">
                            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                              Kategori Transaksi
                            </label>
                            <DownwardSelect
                              value={editTxCategory}
                              onChange={(val) => setEditTxCategory(val as TransactionCategory)}
                              ariaLabel="Kategori Transaksi"
                              groups={editCategoryGroupsWithCurrent}
                              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                            />
                            {getCategoryDescription(editTxCategory) && (
                              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                {getCategoryDescription(editTxCategory)}
                              </p>
                            )}
                          </div>
                        )}

                        <div className={!isSpecialTransferOrOpening ? 'min-w-0' : 'sm:col-span-2'}>
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Periode Bulan
                          </label>
                          <input
                            type="month"
                            required
                            value={editTxBillingMonth}
                            onChange={(e) => setEditTxBillingMonth(e.target.value)}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                          />
                        </div>
                      </div>

                      {/* Nominal & Status Transaksi */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                        <div
                          className={
                            canRecordIncomeOrVerify &&
                            !isSpecialTransferOrOpening &&
                            editTxMode === 'edit'
                              ? 'min-w-0'
                              : 'sm:col-span-2'
                          }
                        >
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Nominal (Rp)
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={editTxAmount}
                            onChange={(e) => setEditTxAmount(formatNominalInput(e.target.value))}
                            className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono-num"
                          />
                        </div>

                        {canRecordIncomeOrVerify &&
                          !isSpecialTransferOrOpening &&
                          editTxMode === 'edit' && (
                            <div className="min-w-0">
                              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                                Status Transaksi
                              </label>
                              <DownwardSelect
                                value={editTxStatus}
                                onChange={(val) => setEditTxStatus(val as TransactionStatus)}
                                ariaLabel="Status Transaksi"
                                options={[
                                  { value: 'approved', label: 'Disetujui / Lunas' },
                                  { value: 'pending', label: 'Menunggu Verifikasi' },
                                  { value: 'kurang_bayar', label: 'Kurang Bayar' },
                                ]}
                                className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            </div>
                          )}
                      </div>

                      {/* Live Account Hint & Source Balance Preview (for Pengeluaran) */}
                      {editTxType === 'expense' && !isSpecialTransferOrOpening ? (() => {
                        const showDelta = !savingEditTx && parsedEditAmount > 0;
                        const notEnough = showDelta && !editExpenseBalanceCheck.sufficient;
                        const isDebtExpenseSource = editActiveAccountMeta.kind === 'liability';
                        return (
                          <div
                            className={`rounded-xl border px-3.5 py-3 text-xs leading-relaxed space-y-2 ${
                              notEnough
                                ? 'bg-red-50/80 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
                                : isDebtExpenseSource
                                ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-100'
                                : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <div>
                              <span className="font-bold text-slate-900 dark:text-slate-100">
                                {editActiveAccountMeta.label} · {editActiveAccountMeta.expenseLabel}:
                              </span>{' '}
                              {editActiveAccountMeta.expenseHint}
                            </div>
                            {isDebtExpenseSource ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div className="rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 p-2.5">
                                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    {editActiveAccountMeta.label} ·{' '}
                                    {editActiveAccountMeta.balanceLabel}
                                  </p>
                                  <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                    {formatRupiah(editExpenseSourceBreakdown.totalBalance)}
                                    {showDelta && (
                                      <span className="text-amber-700 dark:text-amber-400">
                                        {' '}→{' '}
                                        {formatRupiah(
                                          editExpenseSourceBreakdown.totalBalance + parsedEditAmount
                                        )}
                                      </span>
                                    )}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
                                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    Kas Keu. RT (Tunai & Bank)
                                  </p>
                                  <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                    {formatRupiah(editKeuRtBreakdown.totalBalance)}{' '}
                                    <span className="font-sans text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                      (Tetap · Ditalangi pihak ke-3)
                                    </span>
                                  </p>
                                </div>
                              </div>
                            ) : editExpenseBalanceCheck.perMethodEnforced ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div
                                  className={`rounded-lg bg-white dark:bg-slate-900 border p-2.5 ${
                                    notEnough
                                      ? 'border-red-300 dark:border-red-800'
                                      : 'border-slate-200 dark:border-slate-800'
                                  }`}
                                >
                                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    Saldo {editExpenseBalanceCheck.channelLabel} (
                                    {editActiveAccountMeta.label})
                                  </p>
                                  <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                    {formatRupiah(editExpenseBalanceCheck.availableMethodBalance)}
                                    {showDelta && (
                                      <span
                                        className={
                                          notEnough
                                            ? ' text-red-600 dark:text-red-400'
                                            : ' text-rose-600 dark:text-rose-400'
                                        }
                                      >
                                        {' '}→{' '}
                                        {formatRupiah(
                                          editExpenseBalanceCheck.availableMethodBalance -
                                            parsedEditAmount
                                        )}
                                      </span>
                                    )}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5">
                                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    Total {editActiveAccountMeta.balanceLabel}
                                  </p>
                                  <p className="font-mono-num font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                                    {formatRupiah(editExpenseSourceBreakdown.totalBalance)}
                                    {showDelta && (
                                      <span
                                        className={
                                          notEnough
                                            ? ' text-red-600 dark:text-red-400'
                                            : ' text-rose-600 dark:text-rose-400'
                                        }
                                      >
                                        {' '}→{' '}
                                        {formatRupiah(
                                          editExpenseSourceBreakdown.totalBalance - parsedEditAmount
                                        )}
                                      </span>
                                    )}
                                  </p>
                                </div>
                              </div>
                            ) : null}
                            {notEnough && editExpenseBalanceCheck.errorMessage && (
                              <div className="rounded-lg bg-red-100/80 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3 py-2 text-red-700 dark:text-red-300 font-semibold flex items-start gap-2 leading-snug">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>
                                  {editExpenseBalanceCheck.errorMessage} Perubahan pengeluaran tidak
                                  dapat disimpan.
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })() : (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {editActiveAccountMeta.label} ·{' '}
                            {editTxType === 'income'
                              ? editActiveAccountMeta.incomeLabel
                              : editActiveAccountMeta.expenseLabel}
                            :
                          </span>{' '}
                          {editTxType === 'income'
                            ? editActiveAccountMeta.incomeHint
                            : editActiveAccountMeta.expenseHint}
                        </div>
                      )}

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          Keterangan Transaksi
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={editTxTitle}
                          onChange={(e) => setEditTxTitle(e.target.value)}
                          placeholder={
                            editTxType === 'income'
                              ? editActiveAccountMeta.titlePlaceholderIncome
                              : editActiveAccountMeta.titlePlaceholderExpense
                          }
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                        />
                      </div>

                      {!isSpecialTransferOrOpening && (
                        <div>
                          <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                            Bukti Pembayaran (Opsional)
                          </label>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer">
                              <ImageIcon className="w-3.5 h-3.5" />
                              <span>
                                {editTxProofImageData ? 'Ganti Foto Bukti' : 'Unggah Foto Bukti'}
                              </span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => void handleEditTxProofChange(e)}
                                className="sr-only"
                              />
                            </label>
                            {editTxProofImageData && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPreviewImage(editTxProofImageData)}
                                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Pratinjau</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditTxProofImageData('')}
                                  className="min-h-[40px] px-2.5 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                                >
                                  Hapus Foto
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                          Catatan (Opsional)
                        </label>
                        <input
                          type="text"
                          maxLength={250}
                          value={editTxNotes}
                          onChange={(e) => setEditTxNotes(e.target.value)}
                          placeholder={
                            editTxType === 'expense' && editActiveAccountMeta.kind === 'liability'
                              ? 'Nama pihak ke-3 pemberi talangan, nomor kwitansi, atau jatuh tempo'
                              : 'Nomor kwitansi, nama pihak terkait, atau jatuh tempo'
                          }
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm"
                        />
                      </div>
                    </>
                  )}
                </div>

                {/* Frozen Sticky Footer — Mirrors Catat Transaksi */}
                <div className="px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0 pb-safe">
                  {isEditInsufficientSourceBalance ? (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Saldo sumber tidak mencukupi</span>
                    </p>
                  ) : isEditTransferDestOverpaid ? (
                    <p className="text-xs font-semibold text-red-600 dark:text-red-400 inline-flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Nominal melebihi sisa hutang</span>
                    </p>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2.5 ml-auto">
                    <CancelButton
                      disabled={savingEditTx}
                      onClick={() => setEditingTx(null)}
                      className="min-h-[44px] px-4 rounded-xl text-sm"
                    >
                      Batal
                    </CancelButton>
                    <button
                      type="submit"
                      disabled={
                        savingEditTx ||
                        isEditInsufficientSourceBalance ||
                        isEditTransferDestOverpaid
                      }
                      className="min-h-[44px] px-5 sm:px-6 rounded-xl border border-emerald-700 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-55 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      {savingEditTx
                        ? 'Menyimpan...'
                        : editTxMode === 'resubmit'
                        ? 'Kirim Ulang Transaksi'
                        : 'Simpan Perubahan'}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Cancel Transaction Confirmation Modal (History preserved, allows Resubmit) */}
      {cancellingTx && (() => {
        const pairedTransfer = findPairedTransferTx(cancellingTx);
        const canAlsoCancelPaired = Boolean(pairedTransfer && canModifyTransaction(pairedTransfer));
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Batalkan Transaksi"
            onClick={() => !cancellingTxBusy && setCancellingTx(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-md w-full rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-safe space-y-4 shadow-2xl overflow-hidden touch-auto"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Ban className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                    Batalkan Transaksi?
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    Transaksi tidak dihapus dan tetap ditampilkan di riwayat dengan label{' '}
                    <strong>Batal</strong>. Anda dapat mengirim ulang transaksi ini setelah
                    dibatalkan.
                  </p>
                </div>
              </div>

              {cancelTxError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
                  {cancelTxError}
                </div>
              )}

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {getTransactionDisplayTitle(cancellingTx)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {cancellingTx.residentName} · {cancellingTx.houseBlock} ·{' '}
                  {getPaymentMethodLabel(cancellingTx.paymentMethod)}
                </p>
                <p className="text-sm font-mono-num font-bold text-slate-900 dark:text-slate-100 pt-0.5">
                  {cancellingTx.type === 'income' ? '+' : '-'}
                  {formatRupiah(cancellingTx.amount)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Alasan Pembatalan (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={cancelTxReason}
                  onChange={(e) => setCancelTxReason(e.target.value)}
                  placeholder="Contoh: Salah nominal / akan dikirim ulang"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              {canAlsoCancelPaired && pairedTransfer && (
                <label className="flex items-start gap-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cancelPairedTransfer}
                    onChange={(e) => setCancelPairedTransfer(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-amber-400 text-emerald-700 accent-emerald-700 shrink-0"
                  />
                  <span className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    Batalkan juga pasangan pindah buku terkait:{' '}
                    <strong>{getTransactionDisplayTitle(pairedTransfer)}</strong> (Akun{' '}
                    {getPaymentMethodLabel(pairedTransfer.paymentMethod)}) agar saldo tetap seimbang.
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2.5 pt-1">
                <CancelButton
                  disabled={cancellingTxBusy}
                  onClick={() => setCancellingTx(null)}
                  className="min-h-[44px] px-4 rounded-xl text-sm"
                >
                  Tutup
                </CancelButton>
                <button
                  type="button"
                  disabled={cancellingTxBusy}
                  onClick={() => void handleConfirmCancelTransaction()}
                  className="min-h-[44px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-55 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {cancellingTxBusy ? 'Membatalkan...' : 'Batalkan Transaksi'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Temporary Development Permanent Delete Confirmation Modal */}
      {deletingTx && (() => {
        const pairedTransfer = findPairedTransferTx(deletingTx, true);
        const canAlsoDeletePaired = Boolean(pairedTransfer && canDeleteTransaction(pairedTransfer));
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Hapus Permanen Transaksi"
            onClick={() => !deletingTxBusy && setDeletingTx(null)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-md w-full rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 pb-safe space-y-4 shadow-2xl overflow-hidden touch-auto"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                    Hapus Permanen Transaksi?
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    Opsi ini aktif sementara untuk kepentingan pengembangan. Transaksi akan dihapus
                    permanen dari riwayat dan Google Spreadsheet serta tidak dapat dikembalikan.
                  </p>
                </div>
              </div>

              {deleteTxError && (
                <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300">
                  {deleteTxError}
                </div>
              )}

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  {getTransactionDisplayTitle(deletingTx)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {deletingTx.residentName} · {deletingTx.houseBlock} ·{' '}
                  {getPaymentMethodLabel(deletingTx.paymentMethod)}
                </p>
                <p className="text-sm font-mono-num font-bold text-slate-900 dark:text-slate-100 pt-0.5">
                  {deletingTx.type === 'income' ? '+' : '-'}
                  {formatRupiah(deletingTx.amount)}
                </p>
              </div>

              {canAlsoDeletePaired && pairedTransfer && (
                <label className="flex items-start gap-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deletePairedTransfer}
                    onChange={(e) => setDeletePairedTransfer(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-amber-400 text-emerald-700 accent-emerald-700 shrink-0"
                  />
                  <span className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                    Hapus permanen juga pasangan pindah buku terkait:{' '}
                    <strong>{getTransactionDisplayTitle(pairedTransfer)}</strong> (Akun{' '}
                    {getPaymentMethodLabel(pairedTransfer.paymentMethod)}) agar saldo tetap seimbang.
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2.5 pt-1">
                <CancelButton
                  disabled={deletingTxBusy}
                  onClick={() => setDeletingTx(null)}
                  className="min-h-[44px] px-4 rounded-xl text-sm"
                >
                  Tutup
                </CancelButton>
                <button
                  type="button"
                  disabled={deletingTxBusy}
                  onClick={() => void handleConfirmDeleteTransaction()}
                  className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-55 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {deletingTxBusy ? 'Menghapus...' : 'Hapus Permanen'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Temporary Development Bulk Permanent Delete Confirmation Modal */}
      {bulkDeleteModalOpen && (() => {
        const selectedSet = new Set(selectedBulkDeleteIds);
        const selectedTxs = transactions.filter(
          (tx) => selectedSet.has(tx.id) && canDeleteTransaction(tx)
        );
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Hapus Permanen Massal"
            onClick={() => !bulkDeletingBusy && setBulkDeleteModalOpen(false)}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs sm:p-4 overscroll-contain touch-none"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-w-lg w-full max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden touch-auto"
            >
              <div className="p-5 sm:p-6 pb-3 flex items-start gap-3 shrink-0">
                <div className="w-10 h-10 rounded-xl bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                    Hapus Permanen {selectedTxs.length} Transaksi?
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    Opsi ini aktif sementara untuk kepentingan pengembangan. Semua transaksi yang
                    dipilih akan dihapus permanen dari riwayat dan Google Spreadsheet serta tidak
                    dapat dikembalikan.
                  </p>
                </div>
              </div>

              {bulkDeleteError && (
                <div className="mx-5 sm:mx-6 mb-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 p-3 text-xs text-red-700 dark:text-red-300 shrink-0">
                  {bulkDeleteError}
                </div>
              )}

              <div className="mx-5 sm:mx-6 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800">
                {selectedTxs.map((tx) => (
                  <div key={tx.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {getTransactionDisplayTitle(tx)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {tx.residentName} · {tx.houseBlock} · {getPaymentMethodLabel(tx.paymentMethod)}
                        {tx.status === 'cancelled' ? ' · Batal' : ''}
                      </p>
                    </div>
                    <p className="font-mono-num text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 shrink-0">
                      {tx.type === 'income' ? '+' : '-'}
                      {formatRupiah(tx.amount)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="p-5 sm:p-6 pt-4 pb-safe flex justify-end gap-2.5 shrink-0">
                <CancelButton
                  disabled={bulkDeletingBusy}
                  onClick={() => setBulkDeleteModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl text-sm"
                >
                  Tutup
                </CancelButton>
                <button
                  type="button"
                  disabled={bulkDeletingBusy || selectedTxs.length === 0}
                  onClick={() => void handleConfirmBulkDeleteTransactions(selectedTxs)}
                  className="min-h-[44px] px-5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-55 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {bulkDeletingBusy
                    ? 'Menghapus...'
                    : `Hapus Permanen (${selectedTxs.length})`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
