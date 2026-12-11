import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOptionItem {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface SelectOptionGroup {
  label: string;
  options: SelectOptionItem[];
}

interface DownwardSelectProps {
  value: string;
  onChange: (value: string) => void;
  options?: SelectOptionItem[];
  groups?: SelectOptionGroup[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  menuHeader?: React.ReactNode;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

export const DownwardSelect: React.FC<DownwardSelectProps> = ({
  value,
  onChange,
  options = [],
  groups = [],
  placeholder = 'Pilih opsi',
  disabled = false,
  ariaLabel,
  className = '',
  searchable = false,
  searchPlaceholder = 'Cari...',
  menuHeader,
}) => {
  const [open, setOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const initialValueRef = useRef(value);
  const triggerRef = useRef<HTMLElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const suppressNextFocusOpenRef = useRef(false);

  const normalizedQuery = searchTerm.trim().toLowerCase();
  const matchesQuery = useCallback(
    (opt: SelectOptionItem) =>
      opt.label.toLowerCase().includes(normalizedQuery) ||
      Boolean(opt.description && opt.description.toLowerCase().includes(normalizedQuery)),
    [normalizedQuery]
  );

  const filteredOptions = useMemo(() => {
    if (!searchable || !normalizedQuery) return options;
    return options.filter(matchesQuery);
  }, [matchesQuery, normalizedQuery, options, searchable]);

  const filteredGroups = useMemo(() => {
    if (!searchable || !normalizedQuery) return groups;
    return groups
      .map((grp) => ({
        ...grp,
        options: grp.options.filter(matchesQuery),
      }))
      .filter((grp) => grp.options.length > 0);
  }, [groups, matchesQuery, normalizedQuery, searchable]);

  const visibleSelectableOptions = useMemo(() => {
    const flat: SelectOptionItem[] = [];
    for (const opt of filteredOptions) {
      if (!opt.disabled) flat.push(opt);
    }
    for (const grp of filteredGroups) {
      for (const opt of grp.options) {
        if (!opt.disabled) flat.push(opt);
      }
    }
    return flat;
  }, [filteredGroups, filteredOptions]);

  const matchedOption = useMemo(() => {
    const flatMatch = options.find((opt) => opt.value === value);
    if (flatMatch) return flatMatch;
    for (const grp of groups) {
      const grpMatch = grp.options.find((opt) => opt.value === value);
      if (grpMatch) return grpMatch;
    }
    return null;
  }, [groups, options, value]);

  const selectedLabel = matchedOption ? matchedOption.label : placeholder;

  useEffect(() => {
    if (!matchedOption || value === '' || value === 'all') {
      setHasInteracted(false);
      initialValueRef.current = value;
    } else if (value !== initialValueRef.current) {
      setHasInteracted(true);
    }
  }, [matchedOption, value]);

  const isMutedLabel =
    !open && (!matchedOption || value === '' || value === 'all' || !hasInteracted);

  const computeCoords = useCallback((): MenuCoords | null => {
    const trigger = triggerRef.current;
    if (!trigger) return null;
    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const gap = 6;
    const desiredWidth = Math.min(Math.max(rect.width, 190), viewportW - 16);
    const maxLeft = Math.max(8, viewportW - desiredWidth - 8);
    const left = Math.min(Math.max(8, rect.left), maxLeft);
    const top = Math.min(rect.bottom + gap, viewportH - 140);
    const availableBelow = Math.max(120, Math.min(320, viewportH - top - 12));

    return {
      top,
      left,
      width: desiredWidth,
      maxHeight: availableBelow,
    };
  }, []);

  const updateCoords = useCallback(() => {
    const next = computeCoords();
    if (next) setCoords(next);
  }, [computeCoords]);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setSearchTerm('');
      setHighlightedIdx(-1);
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        suppressNextFocusOpenRef.current = true;
        setSearchTerm('');
        setHighlightedIdx(-1);
        setOpen(false);
        if (searchable) {
          inputRef.current?.blur();
        } else {
          triggerRef.current?.focus();
        }
      }
    };

    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      updateCoords();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open, searchable, updateCoords]);

  const lastPointerTypeRef = useRef<string>('mouse');

  useEffect(() => {
    if (!open) return;
    if (highlightedIdx < 0 || highlightedIdx >= visibleSelectableOptions.length) return;
    const highlightedVal = visibleSelectableOptions[highlightedIdx]?.value;
    if (highlightedVal === undefined || !menuRef.current) return;
    const escapedVal =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(highlightedVal)
        : highlightedVal.replace(/"/g, '\\"');
    const targetEl = menuRef.current.querySelector<HTMLElement>(
      `[data-option-value="${escapedVal}"]`
    );
    targetEl?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIdx, open, visibleSelectableOptions]);

  const openSearchableMenu = useCallback(() => {
    if (disabled) return;
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      if (window.innerHeight - rect.bottom < 170) {
        triggerRef.current.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
      setCoords(computeCoords());
    }
    setSearchTerm('');
    setHighlightedIdx(-1);
    setOpen(true);
  }, [computeCoords, disabled]);

  const openStandardMenu = useCallback(
    (initialIdx?: number) => {
      if (disabled) return;
      if (triggerRef.current) {
        const rect = triggerRef.current.getBoundingClientRect();
        if (window.innerHeight - rect.bottom < 170) {
          triggerRef.current.scrollIntoView({ block: 'center', behavior: 'auto' });
        }
        setCoords(computeCoords());
      }
      setSearchTerm('');
      if (typeof initialIdx === 'number') {
        setHighlightedIdx(initialIdx);
      } else {
        const currentIdx = visibleSelectableOptions.findIndex((opt) => opt.value === value);
        setHighlightedIdx(currentIdx >= 0 ? currentIdx : visibleSelectableOptions.length > 0 ? 0 : -1);
      }
      setOpen(true);
    },
    [computeCoords, disabled, value, visibleSelectableOptions]
  );

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      openStandardMenu();
    } else {
      setSearchTerm('');
      setHighlightedIdx(-1);
      setOpen(false);
    }
  };

  const handleSelect = (
    nextValue: string,
    opts?: { preserveFocus?: boolean; viaTab?: boolean }
  ) => {
    onChange(nextValue);
    setHasInteracted(nextValue !== '' && nextValue !== 'all');
    setSearchTerm('');
    setHighlightedIdx(-1);
    setOpen(false);

    if (opts?.viaTab) {
      // Allow browser's native Tab key behavior to move focus straight to the next control
      return;
    }

    if (searchable) {
      const isTouch = lastPointerTypeRef.current === 'touch';
      if (opts?.preserveFocus === false || isTouch) {
        suppressNextFocusOpenRef.current = true;
        inputRef.current?.blur();
      } else {
        suppressNextFocusOpenRef.current = true;
        inputRef.current?.focus();
      }
    } else if (opts?.preserveFocus !== false && lastPointerTypeRef.current !== 'touch') {
      triggerRef.current?.focus();
    }
  };

  const hasStickyTopBar = Boolean(menuHeader);

  const renderOptionButton = (opt: SelectOptionItem) => {
    const isSelected = opt.value === value;
    const flatIdx = visibleSelectableOptions.findIndex((item) => item.value === opt.value);
    const isHighlighted = flatIdx >= 0 && flatIdx === highlightedIdx;
    return (
      <button
        key={opt.value}
        type="button"
        role="option"
        tabIndex={-1}
        aria-selected={isSelected}
        data-option-value={opt.value}
        disabled={opt.disabled}
        onPointerDown={(e) => {
          lastPointerTypeRef.current = e.pointerType || 'mouse';
        }}
        onMouseDown={(e) => {
          // Preserve trigger/input focus until click completes so Tab immediately advances from this control
          e.preventDefault();
        }}
        onMouseMove={() => {
          if (flatIdx >= 0 && highlightedIdx !== flatIdx) {
            setHighlightedIdx(flatIdx);
          }
        }}
        onClick={() => handleSelect(opt.value)}
        className={`w-full min-h-[40px] px-3 py-2 text-left text-xs sm:text-sm flex ${
          opt.description ? 'items-start' : 'items-center'
        } justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
          isHighlighted
            ? isSelected
              ? 'bg-emerald-100 dark:bg-emerald-900/70 text-emerald-900 dark:text-emerald-200 font-semibold'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
            : isSelected
            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold'
            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="block break-words">{opt.label}</span>
          {opt.description && (
            <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400 leading-snug mt-0.5 break-words">
              {opt.description}
            </span>
          )}
        </span>
        {isSelected && (
          <Check className={`w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-400 ${opt.description ? 'mt-0.5' : ''}`} />
        )}
      </button>
    );
  };

  return (
    <>
      {searchable ? (
        <div
          ref={(el) => {
            triggerRef.current = el;
          }}
          onPointerDown={(e) => {
            lastPointerTypeRef.current = e.pointerType || 'mouse';
          }}
          onClick={() => {
            if (disabled) return;
            if (!open) {
              openSearchableMenu();
            }
            inputRef.current?.focus();
          }}
          className={`flex items-center justify-between gap-2 text-left text-slate-900 dark:text-slate-100 transition-colors cursor-text ${
            disabled ? 'opacity-60 cursor-not-allowed' : ''
          } ${
            open
              ? 'border-emerald-600 dark:border-emerald-500 ring-2 ring-emerald-500/15'
              : 'hover:border-slate-400 dark:hover:border-slate-600'
          } ${className}`}
        >
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-label={ariaLabel}
            disabled={disabled}
            autoComplete="off"
            value={open ? searchTerm : matchedOption ? matchedOption.label : ''}
            placeholder={
              open
                ? matchedOption && matchedOption.value !== ''
                  ? `${matchedOption.label} — ketik untuk ganti...`
                  : searchPlaceholder
                : placeholder
            }
            onFocus={() => {
              if (disabled) return;
              if (suppressNextFocusOpenRef.current) {
                suppressNextFocusOpenRef.current = false;
                return;
              }
              if (!open) {
                openSearchableMenu();
              }
            }}
            onChange={(e) => {
              const nextVal = e.target.value;
              if (!open) {
                openSearchableMenu();
              }
              setSearchTerm(nextVal);
              setHighlightedIdx(nextVal.trim() ? 0 : -1);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                if (!open) {
                  openSearchableMenu();
                  setHighlightedIdx(0);
                } else if (visibleSelectableOptions.length > 0) {
                  setHighlightedIdx((prev) =>
                    prev < visibleSelectableOptions.length - 1 ? prev + 1 : 0
                  );
                }
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                if (open && visibleSelectableOptions.length > 0) {
                  setHighlightedIdx((prev) =>
                    prev > 0 ? prev - 1 : visibleSelectableOptions.length - 1
                  );
                }
              } else if (e.key === 'Enter') {
                e.preventDefault();
                if (open && visibleSelectableOptions.length > 0) {
                  const pick =
                    highlightedIdx >= 0 && highlightedIdx < visibleSelectableOptions.length
                      ? visibleSelectableOptions[highlightedIdx]
                      : normalizedQuery
                      ? visibleSelectableOptions[0]
                      : null;
                  if (pick) {
                    lastPointerTypeRef.current = 'mouse';
                    handleSelect(pick.value, { preserveFocus: true });
                  }
                }
              } else if (e.key === 'Tab') {
                if (open) {
                  const pick =
                    visibleSelectableOptions.length > 0
                      ? highlightedIdx >= 0 && highlightedIdx < visibleSelectableOptions.length
                        ? visibleSelectableOptions[highlightedIdx]
                        : normalizedQuery
                        ? visibleSelectableOptions[0]
                        : null
                      : null;
                  if (pick) {
                    handleSelect(pick.value, { viaTab: true });
                  } else {
                    setSearchTerm('');
                    setHighlightedIdx(-1);
                    setOpen(false);
                  }
                }
              } else if (e.key === 'Escape') {
                e.preventDefault();
                suppressNextFocusOpenRef.current = true;
                setSearchTerm('');
                setHighlightedIdx(-1);
                setOpen(false);
                inputRef.current?.blur();
              }
            }}
            className={`flex-1 min-w-0 w-full bg-transparent border-0 p-0 text-inherit outline-none truncate placeholder:text-slate-400 dark:placeholder:text-slate-500 disabled:cursor-not-allowed ${
              !open && matchedOption && matchedOption.value === ''
                ? 'text-slate-400 dark:text-slate-500'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          />
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            aria-label={open ? `Tutup ${ariaLabel || 'daftar'}` : `Buka ${ariaLabel || 'daftar'}`}
            onMouseDown={(e) => {
              e.preventDefault();
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (disabled) return;
              if (open) {
                suppressNextFocusOpenRef.current = true;
                setSearchTerm('');
                setHighlightedIdx(-1);
                setOpen(false);
                inputRef.current?.blur();
              } else {
                openSearchableMenu();
                inputRef.current?.focus();
              }
            }}
            className="shrink-0 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${
                open ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
              }`}
            />
          </button>
        </div>
      ) : (
        <button
          ref={(el) => {
            triggerRef.current = el;
          }}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={ariaLabel}
          onPointerDown={(e) => {
            lastPointerTypeRef.current = e.pointerType || 'mouse';
          }}
          onClick={handleToggle}
          onKeyDown={(e) => {
            if (disabled) return;
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) {
                openStandardMenu();
              } else if (visibleSelectableOptions.length > 0) {
                setHighlightedIdx((prev) =>
                  prev < visibleSelectableOptions.length - 1 ? prev + 1 : 0
                );
              }
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (!open) {
                const currentIdx = visibleSelectableOptions.findIndex((opt) => opt.value === value);
                openStandardMenu(
                  currentIdx >= 0
                    ? currentIdx
                    : Math.max(0, visibleSelectableOptions.length - 1)
                );
              } else if (visibleSelectableOptions.length > 0) {
                setHighlightedIdx((prev) =>
                  prev > 0 ? prev - 1 : visibleSelectableOptions.length - 1
                );
              }
            } else if (e.key === 'Home' && open && visibleSelectableOptions.length > 0) {
              e.preventDefault();
              setHighlightedIdx(0);
            } else if (e.key === 'End' && open && visibleSelectableOptions.length > 0) {
              e.preventDefault();
              setHighlightedIdx(visibleSelectableOptions.length - 1);
            } else if ((e.key === 'Enter' || e.key === ' ') && open) {
              e.preventDefault();
              if (highlightedIdx >= 0 && highlightedIdx < visibleSelectableOptions.length) {
                const pick = visibleSelectableOptions[highlightedIdx];
                lastPointerTypeRef.current = 'mouse';
                handleSelect(pick.value, { preserveFocus: true });
              } else {
                setOpen(false);
                setHighlightedIdx(-1);
              }
            } else if (e.key === 'Tab') {
              if (open) {
                const pick =
                  highlightedIdx >= 0 && highlightedIdx < visibleSelectableOptions.length
                    ? visibleSelectableOptions[highlightedIdx]
                    : null;
                if (pick && (pick.value !== value || !hasInteracted)) {
                  handleSelect(pick.value, { viaTab: true });
                } else {
                  setSearchTerm('');
                  setHighlightedIdx(-1);
                  setOpen(false);
                }
              }
            } else if (
              e.key.length === 1 &&
              !e.ctrlKey &&
              !e.metaKey &&
              !e.altKey &&
              visibleSelectableOptions.length > 0
            ) {
              const char = e.key.toLowerCase();
              const startFrom = open && highlightedIdx >= 0 ? highlightedIdx + 1 : 0;
              let foundIdx = visibleSelectableOptions.findIndex(
                (opt, i) => i >= startFrom && opt.label.trim().toLowerCase().startsWith(char)
              );
              if (foundIdx === -1) {
                foundIdx = visibleSelectableOptions.findIndex((opt) =>
                  opt.label.trim().toLowerCase().startsWith(char)
                );
              }
              if (foundIdx >= 0) {
                e.preventDefault();
                if (!open) {
                  openStandardMenu(foundIdx);
                } else {
                  setHighlightedIdx(foundIdx);
                }
              }
            }
          }}
          className={`flex items-center justify-between gap-2 text-left text-slate-900 dark:text-slate-100 transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:border-emerald-600 dark:focus-visible:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/20 ${
            open
              ? 'border-emerald-600 dark:border-emerald-500 ring-2 ring-emerald-500/15'
              : 'hover:border-slate-400 dark:hover:border-slate-600'
          } ${className}`}
        >
          <span
            className={`truncate flex-1 min-w-0 transition-colors ${
              isMutedLabel
                ? 'text-slate-400 dark:text-slate-500'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {selectedLabel}
          </span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-slate-400 transition-transform duration-150 ${
              open ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''
            }`}
          />
        </button>
      )}

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              maxHeight: `${coords.maxHeight}px`,
            }}
            className="z-[120] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl py-1 text-slate-900 dark:text-slate-100"
          >
            {hasStickyTopBar && (
              <div className="sticky top-0 z-10 bg-white dark:bg-slate-900 px-2.5 pt-1.5 pb-2 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
                {menuHeader}
              </div>
            )}

            {filteredOptions.length === 0 && filteredGroups.length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400 text-center">
                Tidak ada data yang cocok.
              </div>
            ) : (
              <>
                {filteredOptions.map((opt) => renderOptionButton(opt))}

                {filteredGroups.map((grp) => (
                  <div key={grp.label} className="mt-1 first:mt-0">
                    <div
                      className={`px-3 py-1.5 text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/80 border-y border-slate-100 dark:border-slate-800/80 ${
                        hasStickyTopBar ? '' : 'sticky top-0'
                      }`}
                    >
                      {grp.label}
                    </div>
                    {grp.options.map((opt) => renderOptionButton(opt))}
                  </div>
                ))}
              </>
            )}
          </div>,
          document.body
        )}
    </>
  );
};
