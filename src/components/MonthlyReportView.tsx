import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Download,
  Printer,
  RotateCcw,
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  ActivityRecord,
  CoordinatorAccountId,
  FinancialAccountRecord,
  KasTransaction,
  ResidentPublic,
  ResidentRegistryEntry,
  RtSettings,
  TransactionCategory,
  TransactionCategoryRecord,
  TransferAccountId,
} from '../types';
import {
  buildCategoryGroupsFromRecords,
  computeFinancialAccountSummaries,
  downloadMonthlyReportCSV,
  FAMILY_STATUS_LABELS,
  formatMonthLabel,
  formatRupiah,
  getCategoryLabel,
  getCurrentYearMonth,
  getPaymentMethodLabel,
  getResidentMonthDuesSummary,
  getResidentPaidMonthsCoverage,
  getTransactionDisplayTitle,
  getTransactionMethodDisplayLabel,
  getTransactionPaymentMethodLabel,
  isInternalTransferCategory,
  isOpeningBalanceTransaction,
  isTransactionResubmitted,
  isTransactionUpdated,
  LEGACY_DROPDOWN_EXCLUDED_CATEGORY_IDS,
  normalizeCategoryGroupLabel,
  normalizeCoordinatorAccountId,
  normalizeTransactionCategoryRecord,
  normalizeTransferAccount,
} from '../utils/format';
import {
  getCoordinatorActivityMeta,
  getPositionLabel,
  isCategoryAllowedForCoordinator,
  isDuesExemptCoordinator,
  isNonParticipantStatus,
  isTransactionScopedToCoordinator,
} from '../utils/rbac';
import { DownwardSelect } from './DownwardSelect';

interface RecapItemDef {
  key: string;
  label: string;
  categories: TransactionCategory[];
}

interface RecapGroupDef {
  groupLabel: string;
  items: RecapItemDef[];
}

const INCOME_RECAP_GROUPS: RecapGroupDef[] = [
  {
    groupLabel: 'Penerimaan',
    items: [
      { key: 'iuran_rt', label: 'Iuran RT', categories: ['iuran_rt', 'iuran_bulanan'] },
      {
        key: 'bunga_bank_terima',
        label: 'Bunga Bank, Terima',
        categories: ['bunga_bank_terima', 'pdl_bunga_bank'],
      },
      {
        key: 'pinjaman_ke_pihak_lain',
        label: 'Pinjaman ke Pihak Lain',
        categories: ['pinjaman_ke_pihak_lain', 'penerimaan_hutang'],
      },
      {
        key: 'pengembalian_pinjaman_terima',
        label: 'Pengembalian Pinjaman, Terima',
        categories: ['pengembalian_pinjaman_terima', 'pelunasan_piutang'],
      },
      {
        key: 'pendapatan_lainnya',
        label: 'Pendapatan Lainnya',
        categories: [
          'pendapatan_lainnya',
          'bantuan_pemerintah',
          'sumbangan_donasi',
          'donasi',
          'hasil_usaha_kemitraan',
          'iuran_17an_rt',
          'iuran_17an_rw',
          'iuran_pkk',
          'arisan',
          'lain_lain',
          'lainnya',
        ],
      },
    ],
  },
];

const EXPENSE_RECAP_GROUPS: RecapGroupDef[] = [
  {
    groupLabel: 'Rutin',
    items: [
      {
        key: 'biaya_operasional',
        label: 'Biaya Operasional',
        categories: [
          'biaya_operasional',
          'kebersihan_lingkungan',
          'kebersihan',
          'keamanan_ketertiban',
          'keamanan',
          'perbaikan_joglo',
          'pemeliharaan_taman',
          'pemeliharaan_taman_toga',
          'perbaikan_balai_rt',
          'perbaikan',
          'sosial',
          'pengeluaran_iuran_17an_rw',
        ],
      },
      {
        key: 'biaya_bank_pajak_denda',
        label: 'Biaya Bank & Pajak',
        categories: ['biaya_bank_pajak_denda'],
      },
      { key: 'gaji_thr', label: 'Gaji / THR', categories: ['gaji_thr'] },
      { key: 'sampah', label: 'Sampah', categories: ['sampah'] },
      {
        key: 'konsumsi',
        label: 'Konsumsi',
        categories: ['konsumsi'],
      },
      {
        key: 'listrik_pdam_internet',
        label: 'Listrik / PDAM / Internet',
        categories: ['listrik_pdam_internet', 'listrik', 'pdam', 'internet'],
      },
      {
        key: 'alat_tulis_fotocopy',
        label: 'Alat Tulis / Fotokopi',
        categories: ['alat_tulis_fotocopy'],
      },
      { key: 'iuran_rw', label: 'Iuran RW 20', categories: ['iuran_rw'] },
      { key: 'fogging', label: 'Fogging', categories: ['fogging'] },
      { key: 'inventaris', label: 'Inventaris', categories: ['inventaris'] },
      {
        key: 'pengeluaran_hutang',
        label: 'Hutang',
        categories: ['pengeluaran_hutang', 'pemberian_pinjaman'],
      },
      {
        key: 'bayar_hutang',
        label: 'Bayar Hutang',
        categories: ['bayar_hutang', 'pembayaran_hutang'],
      },
    ],
  },
  {
    groupLabel: 'Kegiatan / Insidentil',
    items: [
      {
        key: 'kegiatan_biaya_pelaksanaan',
        label: 'Biaya Pelaksanaan',
        categories: [
          'kegiatan_biaya_pelaksanaan',
          'panitia_dasolin',
          'panitia_17an_rt',
          'panitia_17an_rw',
          'panitia_pkk',
          'panitia_arisan',
        ],
      },
      {
        key: 'kegiatan_biaya_bahan',
        label: 'Biaya Bahan',
        categories: ['kegiatan_biaya_bahan'],
      },
      {
        key: 'kegiatan_biaya_alat',
        label: 'Biaya Alat',
        categories: ['kegiatan_biaya_alat'],
      },
      {
        key: 'kegiatan_transport',
        label: 'Transport Kegiatan',
        categories: ['kegiatan_transport'],
      },
      {
        key: 'kegiatan_upah_honor',
        label: 'Upah / Honor',
        categories: ['kegiatan_upah_honor'],
      },
      {
        key: 'kegiatan_administrasi',
        label: 'Administrasi',
        categories: ['kegiatan_administrasi'],
      },
      {
        key: 'kegiatan_atk_laporan',
        label: 'ATK / Laporan',
        categories: ['kegiatan_atk_laporan'],
      },
    ],
  },
];

function parseTxDate(ts: unknown): Date | null {
  if (!ts) return null;
  let date: Date;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toDate' in ts &&
    typeof (ts as { toDate: () => Date }).toDate === 'function'
  ) {
    date = (ts as { toDate: () => Date }).toDate();
  } else if (typeof ts === 'string' || typeof ts === 'number') {
    date = new Date(ts);
  } else if (ts instanceof Date) {
    date = ts;
  } else {
    return null;
  }
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatTxDate(ts: unknown): string {
  const date = parseTxDate(ts);
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function formatTxTime(ts: unknown): string {
  const date = parseTxDate(ts);
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

interface MonthlyReportViewProps {
  canManageReports: boolean;
  canManageResidents: boolean;
  assignedCoordinatorAccount?: CoordinatorAccountId | null;
  rtSettings: RtSettings;
  transactions: KasTransaction[];
  financialAccounts?: FinancialAccountRecord[];
  activities?: ActivityRecord[];
  categories?: TransactionCategoryRecord[];
  residents: ResidentPublic[];
  registryEntries?: ResidentRegistryEntry[];
  onSendPaymentReminders: (unpaidResidents: ResidentPublic[], yearMonth: string) => Promise<number>;
  onOpenResidentRegistry?: () => void;
}

export const MonthlyReportView: React.FC<MonthlyReportViewProps> = ({
  canManageReports,
  canManageResidents,
  assignedCoordinatorAccount = null,
  rtSettings,
  transactions,
  financialAccounts = [],
  activities = [],
  categories = [],
  residents,
  registryEntries = [],
  onSendPaymentReminders,
  onOpenResidentRegistry,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(getCurrentYearMonth());
  const [recapSearch, setRecapSearch] = useState('');
  const [recapCategory, setRecapCategory] = useState<string>('all');
  const [recapMethod, setRecapMethod] = useState<'all' | TransferAccountId>('all');
  const [recapFlow, setRecapFlow] = useState<'all' | 'income' | 'expense'>('all');
  const [residentFilter, setResidentFilter] = useState<
    'all' | 'lunas' | 'unpaid' | 'non_partisipan'
  >('all');
  const [residentSearch, setResidentSearch] = useState('');
  const [sendingReminders, setSendingReminders] = useState(false);
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null);
  const [clickedAction, setClickedAction] = useState<'csv' | 'print' | null>(null);
  const clickTimerRef = useRef<number | null>(null);
  const kpiGridRef = useRef<HTMLDivElement | null>(null);
  const kpiBoxIncomeRef = useRef<HTMLDivElement | null>(null);
  const kpiBoxExpenseRef = useRef<HTMLDivElement | null>(null);
  const kpiBoxNetRef = useRef<HTMLDivElement | null>(null);
  const kpiNetLabelRef = useRef<HTMLParagraphElement | null>(null);
  const kpiValueIncomeRef = useRef<HTMLParagraphElement | null>(null);
  const kpiValueExpenseRef = useRef<HTMLParagraphElement | null>(null);
  const kpiValueNetRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    };
  }, []);

  const triggerActionClick = (key: 'csv' | 'print', callback: () => void) => {
    setClickedAction(key);
    if (clickTimerRef.current) window.clearTimeout(clickTimerRef.current);
    clickTimerRef.current = window.setTimeout(() => {
      setClickedAction(null);
    }, 450);
    callback();
  };

  const scopedTransactions = useMemo(
    () =>
      assignedCoordinatorAccount
        ? transactions.filter((t) => isTransactionScopedToCoordinator(t, assignedCoordinatorAccount))
        : transactions,
    [transactions, assignedCoordinatorAccount]
  );

  const monthTransactions = useMemo(
    () => scopedTransactions.filter((t) => t.billingMonth === selectedMonth),
    [scopedTransactions, selectedMonth]
  );

  const approvedMonthTx = useMemo(
    () => monthTransactions.filter((t) => t.status === 'approved' || t.status === 'kurang_bayar'),
    [monthTransactions]
  );

  const recapDisplayMonthTx = useMemo(
    () =>
      monthTransactions.filter(
        (t) =>
          t.status === 'approved' ||
          t.status === 'kurang_bayar' ||
          t.status === 'cancelled' ||
          isTransactionUpdated(t)
      ),
    [monthTransactions]
  );

  const monthIncome = approvedMonthTx
    .filter(
      (t) =>
        t.type === 'income' &&
        !isInternalTransferCategory(t.category) &&
        !isOpeningBalanceTransaction(t)
    )
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const monthExpense = approvedMonthTx
    .filter(
      (t) =>
        t.type === 'expense' &&
        !isInternalTransferCategory(t.category) &&
        !isOpeningBalanceTransaction(t)
    )
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const monthNet = monthIncome - monthExpense;

  const fitUniformKpiFontSize = useCallback(() => {
    const grid = kpiGridRef.current;
    const boxes = [kpiBoxIncomeRef.current, kpiBoxExpenseRef.current, kpiBoxNetRef.current];
    const values = [kpiValueIncomeRef.current, kpiValueExpenseRef.current, kpiValueNetRef.current];
    if (!grid || boxes.some((b) => !b) || values.some((v) => !v)) return;

    const validBoxes = boxes as HTMLDivElement[];
    const validValues = values as HTMLParagraphElement[];
    if (validBoxes.some((b) => b.clientWidth <= 0)) return;

    const getAvailableWidth = (boxEl: HTMLDivElement, isNetBox: boolean): number => {
      const cs = window.getComputedStyle(boxEl);
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const borderX =
        (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
      let avail = boxEl.getBoundingClientRect().width - padX - borderX;
      if (isNetBox && cs.display === 'flex' && kpiNetLabelRef.current) {
        const gap = parseFloat(cs.columnGap || cs.gap) || 0;
        const labelWidth = kpiNetLabelRef.current.getBoundingClientRect().width;
        avail -= labelWidth + gap;
      }
      return Math.max(0, avail);
    };

    const availableWidths = validBoxes.map((b, idx) => getAvailableWidth(b, idx === 2));
    if (availableWidths.some((w) => w <= 0)) return;

    const range = document.createRange();
    const doesSizeFit = (sizePx: number): boolean => {
      grid.style.setProperty('--kpi-value-size', `${sizePx}px`);
      for (let i = 0; i < validValues.length; i += 1) {
        range.selectNodeContents(validValues[i]);
        const textWidth = range.getBoundingClientRect().width;
        if (textWidth > availableWidths[i] - 1) {
          return false;
        }
      }
      return true;
    };

    const MAX_FONT_PX = 30;
    const MIN_FONT_PX = 8;

    if (doesSizeFit(MAX_FONT_PX)) {
      return;
    }

    let lo = MIN_FONT_PX;
    let hi = MAX_FONT_PX;
    for (let step = 0; step < 9; step += 1) {
      const mid = (lo + hi) / 2;
      if (doesSizeFit(mid)) {
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const finalSize = Math.floor(lo * 10) / 10;
    grid.style.setProperty('--kpi-value-size', `${finalSize}px`);
  }, []);

  useLayoutEffect(() => {
    fitUniformKpiFontSize();
  }, [fitUniformKpiFontSize, monthIncome, monthExpense, monthNet, selectedMonth]);

  useEffect(() => {
    const grid = kpiGridRef.current;
    if (!grid) return;

    let rafId: number | null = null;
    const scheduleFit = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        fitUniformKpiFontSize();
      });
    };

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleFit) : null;
    observer?.observe(grid);
    window.addEventListener('resize', scheduleFit);

    let cancelled = false;
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!cancelled) fitUniformKpiFontSize();
      });
    }

    return () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', scheduleFit);
    };
  }, [fitUniformKpiFontSize]);

  const accountSummaries = useMemo(
    () => computeFinancialAccountSummaries(scopedTransactions, financialAccounts, activities),
    [scopedTransactions, financialAccounts, activities]
  );

  const incomeByCategoryMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of approvedMonthTx) {
      if (tx.type === 'income') {
        map.set(tx.category, (map.get(tx.category) || 0) + Number(tx.amount || 0));
      }
    }
    return map;
  }, [approvedMonthTx]);

  const expenseByCategoryMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of approvedMonthTx) {
      if (tx.type === 'expense') {
        map.set(tx.category, (map.get(tx.category) || 0) + Number(tx.amount || 0));
      }
    }
    return map;
  }, [approvedMonthTx]);

  const { effectiveIncomeRecapGroups, effectiveExpenseRecapGroups } = useMemo(() => {
    const mergeRecapGroups = (
      base: RecapGroupDef[],
      type: 'income' | 'expense'
    ): RecapGroupDef[] => {
      const normalized = categories
        .map((c) => normalizeTransactionCategoryRecord(c))
        .filter((c) => c.type === type);
      if (normalized.length === 0) return base;

      const recordById = new Map(normalized.map((c) => [c.id, c]));
      const coveredIds = new Set<string>();

      const merged: RecapGroupDef[] = base.map((grp) => {
        const mappedItems = grp.items.map((item, idx) => {
          item.categories.forEach((cid) => coveredIds.add(cid));
          const synced = recordById.get(item.key);
          return {
            item: {
              ...item,
              label: synced?.label || item.label,
            },
            sortOrder: synced ? synced.sortOrder : 1000 + idx,
          };
        });
        mappedItems.sort((a, b) => a.sortOrder - b.sortOrder);
        return {
          groupLabel: grp.groupLabel,
          items: mappedItems.map((entry) => entry.item),
        };
      });

      const relevantActive = normalized
        .filter((c) => c.active !== false)
        .sort((a, b) => a.sortOrder - b.sortOrder);

      for (const rec of relevantActive) {
        if (coveredIds.has(rec.id) || LEGACY_DROPDOWN_EXCLUDED_CATEGORY_IDS.has(rec.id)) {
          continue;
        }
        coveredIds.add(rec.id);
        const targetGroupLabel = normalizeCategoryGroupLabel(rec.groupLabel || 'Kategori Tambahan');
        const targetGroup = merged.find(
          (g) => g.groupLabel.toLowerCase() === targetGroupLabel.toLowerCase()
        );
        const newItem: RecapItemDef = {
          key: rec.id,
          label: rec.label,
          categories: [rec.id as TransactionCategory],
        };
        if (targetGroup) {
          targetGroup.items.push(newItem);
        } else {
          merged.push({
            groupLabel: targetGroupLabel,
            items: [newItem],
          });
        }
      }

      return merged;
    };

    return {
      effectiveIncomeRecapGroups: mergeRecapGroups(INCOME_RECAP_GROUPS, 'income'),
      effectiveExpenseRecapGroups: mergeRecapGroups(EXPENSE_RECAP_GROUPS, 'expense'),
    };
  }, [categories]);

  const unmappedIncomeCategories = useMemo(() => {
    const mapped = new Set<string>(
      effectiveIncomeRecapGroups.flatMap((g) => g.items.flatMap((i) => i.categories))
    );
    return Array.from(incomeByCategoryMap.entries()).filter(
      ([cat, total]) => !mapped.has(cat) && total > 0
    );
  }, [effectiveIncomeRecapGroups, incomeByCategoryMap]);

  const unmappedExpenseCategories = useMemo(() => {
    const mapped = new Set<string>(
      effectiveExpenseRecapGroups.flatMap((g) => g.items.flatMap((i) => i.categories))
    );
    return Array.from(expenseByCategoryMap.entries()).filter(
      ([cat, total]) => !mapped.has(cat) && total > 0
    );
  }, [effectiveExpenseRecapGroups, expenseByCategoryMap]);

  const categoryFilterMap = useMemo(() => {
    const map = new Map<string, TransactionCategory[]>();
    for (const g of [...effectiveIncomeRecapGroups, ...effectiveExpenseRecapGroups]) {
      for (const item of g.items) {
        map.set(item.key, item.categories);
      }
    }
    return map;
  }, [effectiveIncomeRecapGroups, effectiveExpenseRecapGroups]);

  const recapCategoryDropdownGroups = useMemo(() => {
    const incomeGroups = buildCategoryGroupsFromRecords(categories, 'income');
    const expenseGroups = buildCategoryGroupsFromRecords(categories, 'expense');
    const mergedMap = new Map<
      string,
      Array<{ value: string; label: string; description?: string }>
    >();
    const seenValues = new Set<string>();

    const pushGroups = (groups: ReturnType<typeof buildCategoryGroupsFromRecords>) => {
      for (const grp of groups) {
        const list = mergedMap.get(grp.groupLabel) || [];
        for (const item of grp.items) {
          if (
            assignedCoordinatorAccount &&
            !isCategoryAllowedForCoordinator(
              { id: item.id, label: item.label, groupLabel: grp.groupLabel },
              assignedCoordinatorAccount
            )
          ) {
            continue;
          }
          const val = String(item.id);
          if (seenValues.has(val)) continue;
          seenValues.add(val);
          list.push({ value: val, label: item.label, description: item.description });
        }
        if (list.length > 0) {
          mergedMap.set(grp.groupLabel, list);
        }
      }
    };

    pushGroups(incomeGroups);
    pushGroups(expenseGroups);

    return Array.from(mergedMap.entries()).map(([label, options]) => ({
      label,
      options,
    }));
  }, [categories, assignedCoordinatorAccount]);

  const filteredRecapTransactions = useMemo(() => {
    const q = recapSearch.trim().toLowerCase();
    const matchedCats = recapCategory === 'all' ? null : categoryFilterMap.get(recapCategory);
    const selectedCoordinatorId =
      recapCategory === 'all' ? null : normalizeCoordinatorAccountId(recapCategory);
    return recapDisplayMonthTx.filter((tx) => {
      if (recapFlow !== 'all') {
        if (tx.category === 'pindah_buku') return false;
        if (tx.type !== recapFlow) return false;
      }
      if (recapMethod !== 'all') {
        const matchesPrimary = normalizeTransferAccount(tx.paymentMethod) === recapMethod;
        const matchesTransferFrom = Boolean(
          tx.transferFromAccount && normalizeTransferAccount(tx.transferFromAccount) === recapMethod
        );
        const matchesTransferTo = Boolean(
          tx.transferToAccount && normalizeTransferAccount(tx.transferToAccount) === recapMethod
        );
        if (!matchesPrimary && !matchesTransferFrom && !matchesTransferTo) {
          return false;
        }
      }
      if (recapCategory !== 'all') {
        const matchesCategory = matchedCats
          ? matchedCats.includes(tx.category)
          : tx.category === recapCategory;
        const matchesCoordinatorAccount = Boolean(
          selectedCoordinatorId &&
            (normalizeCoordinatorAccountId(tx.paymentMethod) === selectedCoordinatorId ||
              (tx.transferFromAccount &&
                normalizeCoordinatorAccountId(tx.transferFromAccount) === selectedCoordinatorId) ||
              (tx.transferToAccount &&
                normalizeCoordinatorAccountId(tx.transferToAccount) === selectedCoordinatorId))
        );
        if (!matchesCategory && !matchesCoordinatorAccount) {
          return false;
        }
      }
      if (q) {
        const flowText =
          tx.category === 'pindah_buku'
            ? 'pindah buku transfer'
            : tx.type === 'income'
            ? 'penerimaan pemasukan masuk'
            : 'pengeluaran keluar';
        const revText = `${isTransactionResubmitted(tx) ? 'pembaruan' : ''} ${
          tx.status === 'cancelled' ? 'batal dibatalkan' : ''
        }`;
        const hay = `${getTransactionDisplayTitle(tx)} ${tx.title} ${tx.residentName} ${tx.houseBlock} ${getCategoryLabel(
          tx.category
        )} ${getPaymentMethodLabel(tx.paymentMethod)} ${getTransactionMethodDisplayLabel(tx)} ${getTransactionPaymentMethodLabel(tx)} ${tx.notes || ''} ${flowText} ${revText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recapDisplayMonthTx, recapSearch, recapCategory, recapMethod, recapFlow, categoryFilterMap]);

  const filteredRecapIncome = useMemo(
    () =>
      filteredRecapTransactions
        .filter(
          (t) =>
            !isInternalTransferCategory(t.category) &&
            t.type === 'income' &&
            (t.status === 'approved' || t.status === 'kurang_bayar')
        )
        .reduce((sum, t) => sum + Number(t.amount || 0), 0),
    [filteredRecapTransactions]
  );

  const filteredRecapExpense = useMemo(
    () =>
      filteredRecapTransactions
        .filter(
          (t) =>
            !isInternalTransferCategory(t.category) &&
            t.type === 'expense' &&
            (t.status === 'approved' || t.status === 'kurang_bayar')
        )
        .reduce((sum, t) => sum + Number(t.amount || 0), 0),
    [filteredRecapTransactions]
  );

  const hasRecapFilters =
    Boolean(recapSearch.trim()) ||
    recapCategory !== 'all' ||
    recapMethod !== 'all' ||
    recapFlow !== 'all';

  const handleResetRecapFilters = () => {
    setRecapSearch('');
    setRecapCategory('all');
    setRecapMethod('all');
    setRecapFlow('all');
  };

  const coordinatorResidentKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const entry of registryEntries) {
      if (isDuesExemptCoordinator(entry)) {
        if (entry.registryId) keys.add(entry.registryId);
        if (entry.claimedUid) keys.add(entry.claimedUid);
      }
    }
    return keys;
  }, [registryEntries]);

  const participantResidents = useMemo(
    () =>
      residents.filter(
        (res) =>
          !isDuesExemptCoordinator(res) &&
          !coordinatorResidentKeys.has(res.uid) &&
          !(res.registryId && coordinatorResidentKeys.has(res.registryId))
      ),
    [residents, coordinatorResidentKeys]
  );

  const residentSummaries = useMemo(
    () =>
      participantResidents.map((res) => ({
        resident: res,
        summary: getResidentMonthDuesSummary(res, transactions, selectedMonth),
        coverage: getResidentPaidMonthsCoverage(res, transactions, selectedMonth),
      })),
    [participantResidents, transactions, selectedMonth]
  );

  const paidResidentsCount = useMemo(
    () => residentSummaries.filter((item) => item.summary.status === 'lunas').length,
    [residentSummaries]
  );

  const unpaidResidents = useMemo(
    () =>
      residentSummaries
        .filter((item) => item.summary.status !== 'lunas')
        .map((item) => item.resident),
    [residentSummaries]
  );

  const nonParticipantList = useMemo(() => {
    const itemsMap = new Map<
      string,
      { id: string; displayName: string; houseBlock: string; reason: string }
    >();
    const coveredRegistryIds = new Set<string>();

    for (const entry of registryEntries) {
      if (!isDuesExemptCoordinator(entry)) continue;
      const key = entry.claimedUid || entry.registryId;
      const reason = isNonParticipantStatus(entry.residentStatus)
        ? 'Status Hunian: Non-Partisipan'
        : entry.pengurusPosition
        ? getPositionLabel(entry.pengurusPosition)
        : 'Non-Partisipan';
      itemsMap.set(key, {
        id: key,
        displayName: entry.fullName,
        houseBlock: entry.houseBlock,
        reason,
      });
      if (entry.registryId) coveredRegistryIds.add(entry.registryId);
    }

    for (const res of residents) {
      const isNonPart =
        isDuesExemptCoordinator(res) ||
        coordinatorResidentKeys.has(res.uid) ||
        Boolean(res.registryId && coordinatorResidentKeys.has(res.registryId));
      if (!isNonPart) continue;
      if (itemsMap.has(res.uid)) continue;
      if (res.registryId && coveredRegistryIds.has(res.registryId)) continue;
      const reason = isNonParticipantStatus(res.residentStatus)
        ? 'Status Hunian: Non-Partisipan'
        : res.pengurusPosition
        ? getPositionLabel(res.pengurusPosition)
        : 'Non-Partisipan';
      itemsMap.set(res.uid, {
        id: res.uid,
        displayName: res.displayName,
        houseBlock: res.houseBlock,
        reason,
      });
    }

    return Array.from(itemsMap.values()).sort((a, b) =>
      a.houseBlock.localeCompare(b.houseBlock)
    );
  }, [registryEntries, residents, coordinatorResidentKeys]);

  const visibleResidents = useMemo(() => {
    if (residentFilter === 'non_partisipan') return [];
    const q = residentSearch.trim().toLowerCase();
    return residentSummaries.filter(({ resident, summary }) => {
      if (residentFilter === 'lunas' && summary.status !== 'lunas') return false;
      if (residentFilter === 'unpaid' && summary.status === 'lunas') return false;
      if (q) {
        return `${resident.displayName} ${resident.houseBlock}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [residentSummaries, residentFilter, residentSearch]);

  const visibleNonParticipants = useMemo(() => {
    if (residentFilter === 'lunas' || residentFilter === 'unpaid') return [];
    const q = residentSearch.trim().toLowerCase();
    if (!q) return nonParticipantList;
    return nonParticipantList.filter((item) =>
      `${item.displayName} ${item.houseBlock} ${item.reason} non-partisipan non partisipan`
        .toLowerCase()
        .includes(q)
    );
  }, [nonParticipantList, residentFilter, residentSearch]);

  const handleReminders = async () => {
    if (unpaidResidents.length === 0) return;
    setSendingReminders(true);
    setReminderFeedback(null);
    try {
      const sentCount = await onSendPaymentReminders(unpaidResidents, selectedMonth);
      setReminderFeedback(
        `Pengingat iuran ${formatMonthLabel(selectedMonth)} berhasil dikirim ke ${sentCount} warga.`
      );
    } catch {
      setReminderFeedback('Gagal mengirim pengingat pembayaran.');
    } finally {
      setSendingReminders(false);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
        <div>
          <h1 className="text-base sm:text-2xl font-extrabold tracking-tight leading-tight text-slate-900 dark:text-slate-100">
            Laporan Keuangan Bulanan
          </h1>
          <p className="text-[11px] sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5 sm:mt-1 leading-snug">
            {rtSettings.rtName} · {rtSettings.rwName} · Rekap periode {formatMonthLabel(selectedMonth)}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 print:hidden">
          <input
            type="month"
            aria-label="Pilih bulan laporan"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="col-span-2 sm:w-auto min-h-[42px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          />
          <button
            type="button"
            onClick={() =>
              triggerActionClick('csv', () =>
                downloadMonthlyReportCSV(selectedMonth, monthTransactions, rtSettings.rtName)
              )
            }
            className={`col-span-1 sm:w-auto min-h-[42px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl border font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap cursor-pointer touch-manipulation select-none active:scale-[0.98] ${
              clickedAction === 'csv'
                ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
            }`}
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Unduh CSV</span>
          </button>
          <button
            type="button"
            onClick={() => triggerActionClick('print', () => window.print())}
            className={`col-span-1 sm:w-auto min-h-[42px] sm:min-h-[44px] px-3 sm:px-3.5 rounded-xl border font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap cursor-pointer touch-manipulation select-none active:scale-[0.98] ${
              clickedAction === 'print'
                ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                : 'bg-white dark:bg-slate-800/40 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white hover:bg-emerald-700 dark:hover:bg-emerald-700 hover:border-emerald-700 dark:hover:border-emerald-700 hover:text-white dark:hover:text-white active:bg-emerald-700 dark:active:bg-emerald-700 active:border-emerald-700 dark:active:border-emerald-700 active:text-white dark:active:text-white'
            }`}
          >
            <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Cetak / PDF</span>
          </button>
        </div>
      </div>

      {/* 3-Column Monthly KPI Summary */}
      <div ref={kpiGridRef} className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-4">
        <div
          ref={kpiBoxIncomeRef}
          className="min-w-0 rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-[10.5px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 leading-tight truncate">
              Pemasukan Terverifikasi
            </p>
            <ArrowDownLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <p
            ref={kpiValueIncomeRef}
            className="mt-1 sm:mt-2.5 min-w-0 max-w-full overflow-hidden whitespace-nowrap font-mono-num text-[length:var(--kpi-value-size,30px)] font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums leading-tight"
          >
            {formatRupiah(monthIncome)}
          </p>
        </div>
        <div
          ref={kpiBoxExpenseRef}
          className="min-w-0 rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-1.5">
            <p className="text-[10.5px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 leading-tight truncate">
              Pengeluaran Operasional
            </p>
            <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-red-600 dark:text-red-400 shrink-0" />
          </div>
          <p
            ref={kpiValueExpenseRef}
            className="mt-1 sm:mt-2.5 min-w-0 max-w-full overflow-hidden whitespace-nowrap font-mono-num text-[length:var(--kpi-value-size,30px)] font-extrabold text-red-600 dark:text-red-400 tabular-nums leading-tight"
          >
            {formatRupiah(monthExpense)}
          </p>
        </div>
        <div
          ref={kpiBoxNetRef}
          className="min-w-0 col-span-2 sm:col-span-1 rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-2.5 sm:p-6 flex items-center justify-between sm:block gap-2"
        >
          <p
            ref={kpiNetLabelRef}
            className="shrink-0 text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 leading-tight"
          >
            Surplus / Selisih Bulan Ini
          </p>
          <p
            ref={kpiValueNetRef}
            className={`sm:mt-2.5 min-w-0 max-w-full overflow-hidden whitespace-nowrap font-mono-num text-[length:var(--kpi-value-size,30px)] font-extrabold tabular-nums leading-tight ${
              monthNet >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {monthNet >= 0 ? '+' : ''}
            {formatRupiah(monthNet)}
          </p>
        </div>
      </div>

      {/* Financial Accounts Summary Strip (Scoped for Koordinator) */}
      {assignedCoordinatorAccount ? (() => {
        const coord = accountSummaries.coordinatorById[assignedCoordinatorAccount];
        const coordMeta = getCoordinatorActivityMeta(assignedCoordinatorAccount);
        if (!coord || !coordMeta) return null;
        return (
          <section
            aria-label={`Posisi Saldo ${coordMeta.koordLabel}`}
            className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/70 p-3 sm:p-5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
                Posisi Saldo Akun · {coordMeta.koordLabel}
              </h2>
              <span className="text-[11px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-400 font-mono-num tabular-nums">
                Saldo {coordMeta.accountLabel}: {formatRupiah(coord.balance)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/30 p-3">
                <p className="text-[10.5px] sm:text-xs font-bold text-indigo-900 dark:text-indigo-200 truncate">
                  {coordMeta.accountLabel}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {coord.meta.balanceLabel}
                </p>
                <p className="font-mono-num text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5 truncate">
                  {formatRupiah(coord.balance)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3">
                <p className="text-[10.5px] sm:text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                  Total Dana Masuk
                </p>
                <p className="font-mono-num text-sm sm:text-base font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums mt-1 truncate">
                  +{formatRupiah(coord.income)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-3">
                <p className="text-[10.5px] sm:text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                  Total Pengeluaran
                </p>
                <p className="font-mono-num text-sm sm:text-base font-extrabold text-red-600 dark:text-red-400 tabular-nums mt-1 truncate">
                  -{formatRupiah(coord.expense)}
                </p>
              </div>
            </div>
          </section>
        );
      })() : (
        <section
          aria-label="Ringkasan Saldo Akun Keuangan"
          className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 sm:p-5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">
              Posisi Saldo Akun Keuangan
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:text-xs font-semibold font-mono-num tabular-nums">
              <span className="text-emerald-700 dark:text-emerald-400">
                Total Kas Likuid: {formatRupiah(accountSummaries.liquidCashTotal)}
              </span>
              {accountSummaries.totalReceivable !== 0 && (
                <span className="text-sky-700 dark:text-sky-400">
                  Total Aset RT: {formatRupiah(accountSummaries.totalAssets)}
                </span>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
            {accountSummaries.accounts.map((acc) => (
              <button
                key={acc.meta.id}
                type="button"
                onClick={() =>
                  setRecapMethod((prev) => (prev === acc.meta.id ? 'all' : acc.meta.id))
                }
                className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                  recapMethod === acc.meta.id
                    ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <p className="text-[10.5px] sm:text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                  {acc.meta.label}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {acc.meta.balanceLabel}
                </p>
                <p className="font-mono-num text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5 truncate">
                  {formatRupiah(acc.balance)}
                </p>
              </button>
            ))}
          </div>

          {accountSummaries.coordinatorAccounts.length > 0 && (
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-300">
                  Akun Keuangan Kegiatan
                </p>
                <span className="text-[11px] sm:text-xs font-semibold text-indigo-700 dark:text-indigo-400 font-mono-num tabular-nums">
                  Total Dana Kegiatan: {formatRupiah(accountSummaries.totalCoordinatorBalance)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
                {accountSummaries.coordinatorAccounts.map((coord) => {
                  const isActive = recapMethod === coord.meta.id;
                  const metaInfo = getCoordinatorActivityMeta(coord.meta.id);
                  return (
                    <button
                      key={coord.meta.id}
                      type="button"
                      onClick={() => {
                        setRecapMethod((prev) => (prev === coord.meta.id ? 'all' : coord.meta.id));
                      }}
                      className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'border-indigo-600 dark:border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <p className="text-[10.5px] sm:text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                        {metaInfo?.accountLabel || coord.meta.label}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {metaInfo?.koordLabel || coord.meta.balanceLabel}
                      </p>
                      <p className="font-mono-num text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5 truncate">
                        {formatRupiah(coord.balance)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Rekap Pemasukan & Pengeluaran (Tabel Interaktif & Filter) */}
      <section className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-3 sm:px-6 py-2.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 space-y-2 sm:space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                {recapFlow === 'income'
                  ? 'Rekap Transaksi Pemasukan'
                  : recapFlow === 'expense'
                  ? 'Rekap Transaksi Pengeluaran'
                  : 'Rekap Transaksi Pengeluaran & Pemasukan'}
              </h2>
              {hasRecapFilters && (
                <button
                  type="button"
                  onClick={handleResetRecapFilters}
                  className="min-h-[28px] sm:min-h-[32px] px-2 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer print:hidden"
                >
                  <RotateCcw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] sm:text-xs font-mono-num tabular-nums leading-tight">
              <span className="text-slate-500 dark:text-slate-400 font-sans font-semibold">
                {filteredRecapTransactions.length} baris
              </span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                +{formatRupiah(filteredRecapIncome)}
              </span>
              <span className="font-bold text-red-600 dark:text-red-400">
                -{formatRupiah(filteredRecapExpense)}
              </span>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center gap-1.5 sm:gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 sm:left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={recapSearch}
                onChange={(e) => setRecapSearch(e.target.value)}
                placeholder="Cari uraian, warga, atau kategori..."
                aria-label="Cari rekap pemasukan dan pengeluaran"
                className="w-full min-h-[36px] sm:min-h-[42px] pl-9 sm:pl-10 pr-3 sm:pr-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <DownwardSelect
              value={recapCategory}
              onChange={setRecapCategory}
              ariaLabel="Filter kategori rekap"
              options={[{ value: 'all', label: 'Semua kategori' }]}
              groups={recapCategoryDropdownGroups}
              className="w-full lg:w-60 min-h-[36px] sm:min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
            />

            <DownwardSelect
              value={recapMethod}
              onChange={(val) => setRecapMethod(val as 'all' | TransferAccountId)}
              ariaLabel="Filter akun keuangan rekap"
              options={[{ value: 'all', label: 'Semua akun' }]}
              groups={
                assignedCoordinatorAccount
                  ? [
                      {
                        label: (
                          getCoordinatorActivityMeta(assignedCoordinatorAccount)?.koordLabel ||
                          'KOORDINATOR'
                        ).toUpperCase(),
                        options: [
                          {
                            value: assignedCoordinatorAccount,
                            label:
                              getCoordinatorActivityMeta(assignedCoordinatorAccount)
                                ?.accountLabel || getPaymentMethodLabel(assignedCoordinatorAccount),
                          },
                        ],
                      },
                    ]
                  : [
                      {
                        label: 'AKUN KEUANGAN',
                        options: accountSummaries.accounts.map((acc) => ({
                          value: acc.meta.id,
                          label: acc.meta.label,
                        })),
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
                    ]
              }
              className="w-full lg:w-44 min-h-[36px] sm:min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 text-xs sm:text-sm text-slate-800 dark:text-slate-100"
            />

            <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 shrink-0">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'income', label: 'Masuk' },
                  { id: 'expense', label: 'Keluar' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRecapFlow(tab.id)}
                  className={`min-h-[30px] sm:min-h-[34px] px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    recapFlow === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredRecapTransactions.length === 0 ? (
          <div className="p-6 sm:p-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Tidak ada transaksi terverifikasi sesuai filter pada bulan {formatMonthLabel(selectedMonth)}.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto no-scrollbar">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-950/40">
                    <th className="py-3 pl-6 pr-3 whitespace-nowrap">Tanggal</th>
                    <th className="py-3 px-3 whitespace-nowrap">Jam</th>
                    <th className="py-3 px-3">Uraian</th>
                    <th className="py-3 px-3 whitespace-nowrap">Kategori</th>
                    <th className="py-3 px-3 whitespace-nowrap">Metode Pembayaran</th>
                    <th className="py-3 pl-3 pr-6 text-right whitespace-nowrap">Jumlah</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {filteredRecapTransactions.map((tx) => {
                    const isIncome = tx.type === 'income';
                    const isCancelled = tx.status === 'cancelled';
                    const isPending = tx.status === 'pending';
                    const hasPembaruan = isTransactionResubmitted(tx);
                    return (
                      <tr
                        key={tx.id}
                        className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors ${
                          isCancelled ? 'opacity-75' : ''
                        }`}
                      >
                        <td className="py-3.5 pl-6 pr-3 text-xs text-slate-500 dark:text-slate-400 font-mono-num whitespace-nowrap">
                          {formatTxDate(tx.createdAt)}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-500 dark:text-slate-400 font-mono-num whitespace-nowrap">
                          {formatTxTime(tx.createdAt)}
                        </td>
                        <td className="py-3.5 px-3 min-w-[220px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p
                              className={`font-semibold leading-snug ${
                                isCancelled
                                  ? 'line-through text-slate-500 dark:text-slate-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {getTransactionDisplayTitle(tx)}
                            </p>
                            {hasPembaruan && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 text-[10px] font-bold leading-none">
                                Pembaruan
                              </span>
                            )}
                            {isCancelled && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 text-[10px] font-bold leading-none">
                                Batal
                              </span>
                            )}
                            {isPending && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] font-bold leading-none">
                                Menunggu Verifikasi
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {tx.residentName} · {tx.houseBlock}
                            {tx.notes ? ` · ${tx.notes}` : ''}
                            {isCancelled && tx.rejectionReason ? ` · ${tx.rejectionReason}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {getCategoryLabel(tx.category)}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {getTransactionMethodDisplayLabel(tx)}
                        </td>
                        <td
                          className={`py-3.5 pl-3 pr-6 text-right font-mono-num font-bold tabular-nums whitespace-nowrap ${
                            isCancelled
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : isPending
                              ? 'text-amber-700 dark:text-amber-400'
                              : tx.category === 'pindah_buku'
                              ? 'text-blue-700 dark:text-blue-400'
                              : isIncome
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {tx.category === 'pindah_buku' ? '' : isIncome ? '+' : '-'}
                          {formatRupiah(tx.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecapTransactions.map((tx) => {
                const isIncome = tx.type === 'income';
                const isCancelled = tx.status === 'cancelled';
                const isPending = tx.status === 'pending';
                const hasPembaruan = isTransactionResubmitted(tx);
                return (
                  <div
                    key={tx.id}
                    className={`px-3 py-2 space-y-0.5 ${isCancelled ? 'opacity-75' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <p
                            className={`text-xs font-semibold leading-snug ${
                              isCancelled
                                ? 'line-through text-slate-500 dark:text-slate-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {getTransactionDisplayTitle(tx)}
                          </p>
                          {hasPembaruan && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 text-[9.5px] font-bold leading-none">
                              Pembaruan
                            </span>
                          )}
                          {isCancelled && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 text-[9.5px] font-bold leading-none">
                              Batal
                            </span>
                          )}
                          {isPending && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[9.5px] font-bold leading-none">
                              Menunggu
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-tight">
                          {formatTxDate(tx.createdAt)} · {formatTxTime(tx.createdAt)} ·{' '}
                          {getTransactionMethodDisplayLabel(tx)}
                        </p>
                      </div>
                      <p
                        className={`font-mono-num text-xs font-bold tabular-nums shrink-0 leading-tight ${
                          isCancelled
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : isPending
                            ? 'text-amber-700 dark:text-amber-400'
                            : tx.category === 'pindah_buku'
                            ? 'text-blue-700 dark:text-blue-400'
                            : isIncome
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {tx.category === 'pindah_buku' ? '' : isIncome ? '+' : '-'}
                        {formatRupiah(tx.amount)}
                      </p>
                    </div>
                    <p className="text-[10.5px] text-slate-600 dark:text-slate-300 leading-tight">
                      {getCategoryLabel(tx.category)} · {tx.residentName} ({tx.houseBlock})
                      {isCancelled && tx.rejectionReason ? ` · ${tx.rejectionReason}` : ''}
                    </p>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Resident Dues Transparency List & Auto Reminder */}
      <section className="rounded-2xl sm:rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="px-3 sm:px-6 py-2.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-lg sm:rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div>
                <h2 className="text-[13px] sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-tight">
                  Status Iuran Warga ({paidResidentsCount}/{participantResidents.length} Lunas)
                </h2>
                <p className="text-[10.5px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                  Partisipan: {participantResidents.length} KK · Non-Partisipan: {nonParticipantList.length}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {canManageReports && unpaidResidents.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleReminders()}
                  disabled={sendingReminders}
                  className="min-h-[36px] sm:min-h-[44px] px-3 sm:px-4 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-semibold text-[11px] sm:text-xs inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>
                    {sendingReminders
                      ? 'Mengirim Pengingat...'
                      : `Kirim Pengingat (${unpaidResidents.length} Warga)`}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="px-3 sm:px-6 py-2 sm:py-3 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 print:hidden">
            <div className="grid grid-cols-2 sm:flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 w-full sm:w-fit">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'lunas', label: 'Lunas' },
                  { id: 'unpaid', label: 'Belum Lunas' },
                  { id: 'non_partisipan', label: `Non-Partisipan (${nonParticipantList.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setResidentFilter(tab.id)}
                  className={`min-h-[30px] sm:min-h-[38px] px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    residentFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={residentSearch}
                onChange={(e) => setResidentSearch(e.target.value)}
                placeholder="Cari nama atau blok..."
                aria-label="Cari status warga"
                className="w-full min-h-[34px] sm:min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
              />
            </div>
          </div>

          {reminderFeedback && (
            <div className="px-3 sm:px-6 py-2 sm:py-3 bg-emerald-50 dark:bg-emerald-950/40 text-[11px] sm:text-xs font-semibold text-emerald-800 dark:text-emerald-200 border-b border-emerald-200 dark:border-emerald-800 leading-snug">
              {reminderFeedback}
            </div>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[440px] overflow-y-auto">
            {residentFilter !== 'non_partisipan' && (
              <>
                {residentFilter === 'all' && visibleNonParticipants.length > 0 && (
                  <div className="px-3 sm:px-6 py-2 bg-emerald-50/70 dark:bg-emerald-950/25 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                    Kelompok Partisipan ({visibleResidents.length})
                  </div>
                )}
                {visibleResidents.length === 0 ? (
                  residentFilter !== 'all' || visibleNonParticipants.length === 0 ? (
                    <p className="p-6 sm:p-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                      Tidak ada data warga sesuai filter.
                    </p>
                  ) : null
                ) : (
                  visibleResidents.map(({ resident: res, summary, coverage }) => (
                    <div
                      key={res.uid}
                      className="px-3 sm:px-6 py-2 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate leading-snug">
                          {res.displayName}
                        </p>
                        <p className="text-[10.5px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {res.houseBlock} · {FAMILY_STATUS_LABELS[summary.familyStatus]} ·{' '}
                          {summary.isCustomTariff ? (
                            <span
                              title={summary.customTariffReason || 'Tarif Iuran Khusus (Pengecualian)'}
                              className="text-violet-700 dark:text-violet-300 font-semibold"
                            >
                              Tarif Pengecualian{' '}
                              <span className="font-mono-num">{formatRupiah(summary.tariff)}</span>
                            </span>
                          ) : (
                            <>
                              Tarif <span className="font-mono-num">{formatRupiah(summary.tariff)}</span>
                            </>
                          )}
                          {summary.carryOverFromPrev > 0 && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              {' '}· Saldo lalu {formatRupiah(summary.carryOverFromPrev)}
                            </span>
                          )}
                          {summary.status === 'lunas' &&
                          coverage.streakMonthsCount > 1 &&
                          coverage.streakEndMonth ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              {' '}· Lunas {coverage.streakMonthsCount} bln (s.d. {formatMonthLabel(coverage.streakEndMonth)})
                              {coverage.partialCarryOverForNext > 0
                                ? ` + saldo ${formatRupiah(coverage.partialCarryOverForNext)}`
                                : ''}
                            </span>
                          ) : summary.surplus > 0 ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              {' '}· Lebih +{formatRupiah(summary.surplus)} (ke bln depan)
                            </span>
                          ) : null}
                        </p>
                      </div>
                      {summary.status === 'lunas' ? (
                        <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-bold text-emerald-700 dark:text-emerald-400 shrink-0 leading-tight">
                          <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                          <span>
                            {coverage.totalPaidMonths > 1
                              ? `Lunas (${coverage.totalPaidMonths} Bln)`
                              : 'Lunas'}
                          </span>
                        </span>
                      ) : summary.status === 'kurang_bayar' ? (
                        <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-bold text-amber-700 dark:text-amber-400 shrink-0 leading-tight">
                          <XCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span className="font-mono-num">Kurang (-{formatRupiah(summary.shortfall)})</span>
                        </span>
                      ) : summary.status === 'menunggu' ? (
                        <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-semibold text-amber-700 dark:text-amber-400 shrink-0 leading-tight">
                          <span>Menunggu Verifikasi</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 shrink-0 leading-tight">
                          <XCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>Belum Bayar</span>
                        </span>
                      )}
                    </div>
                  ))
                )}
              </>
            )}

            {(residentFilter === 'non_partisipan' ||
              (residentFilter === 'all' && visibleNonParticipants.length > 0)) && (
              <>
                <div className="px-3 sm:px-6 py-2 bg-indigo-50/70 dark:bg-indigo-950/25 text-[11px] font-bold text-indigo-800 dark:text-indigo-300">
                  Kelompok Non-Partisipan ({visibleNonParticipants.length})
                </div>
                {visibleNonParticipants.length === 0 ? (
                  <p className="p-6 sm:p-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Belum ada warga dalam Kelompok Non-Partisipan.
                  </p>
                ) : (
                  visibleNonParticipants.map((item) => (
                    <div
                      key={item.id}
                      className="px-3 sm:px-6 py-2 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate leading-snug">
                          {item.displayName}
                        </p>
                        <p className="text-[10.5px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {item.houseBlock} · {item.reason}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] sm:text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 shrink-0 leading-tight">
                        Bebas Iuran
                      </span>
                    </div>
                  ))
                )}
              </>
            )}
          </div>
        </section>
    </div>
  );
};
