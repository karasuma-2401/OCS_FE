import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

export interface ComboboxOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ComboboxProps {
  options: ComboboxOption[];
  value: string;
  onChange: (value: string) => void;
  /** Accessible name when no visible label is provided. */
  ariaLabel?: string;
  label?: ReactNode;
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  id?: string;
  error?: ReactNode;
  helperText?: ReactNode;
  className?: string;
  surfaceClassName?: string;
  menuClassName?: string;
  size?: 'sm' | 'md';
}

/** A controlled, select-only combobox with keyboard and form support. */
export function Combobox({ options, value, onChange, ariaLabel, label, placeholder = 'Chọn một mục', disabled = false, name, id, error, helperText, className, surfaceClassName = 'bg-paper', menuClassName = 'max-h-60', size = 'md' }: ComboboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listId = `${inputId}-list`;
  const descriptionId = `${inputId}-description`;
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef('');
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom');
  const [menuPosition, setMenuPosition] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selected = options[selectedIndex];

  const updateMenuPosition = useCallback(() => {
    const button = buttonRef.current;
    if (!button || typeof window === 'undefined') return;
    const rect = button.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const nextPlacement = spaceBelow < 240 && spaceAbove > spaceBelow ? 'top' : 'bottom';
    const minWidth = size === 'sm' ? 144 : 176;
    const maxWidth = Math.max(0, window.innerWidth - 16);
    const width = Math.min(Math.max(rect.width, minWidth), maxWidth || rect.width);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    setPlacement(nextPlacement);
    setMenuPosition(
      nextPlacement === 'top'
        ? { left, width, bottom: window.innerHeight - rect.top + 6 }
        : { left, width, top: rect.bottom + 6 },
    );
  }, [size]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!rootRef.current?.contains(target) && !listRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    updateMenuPosition();
    const onScrollOrResize = (event: Event) => {
      if (event.type === 'scroll' && listRef.current?.contains(event.target as Node | null)) {
        return;
      }
      updateMenuPosition();
    };
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => () => { if (searchTimer.current) clearTimeout(searchTimer.current); }, []);

  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);

  useEffect(() => {
    if (!open || active < 0) return;
    const list = listRef.current;
    const optionEl = document.getElementById(`${listId}-option-${active}`);
    if (!list || !optionEl) return;
    const top = optionEl.offsetTop;
    const bottom = top + optionEl.offsetHeight;
    if (top < list.scrollTop) {
      list.scrollTop = top;
    } else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }, [open, active, listId]);

  function enabledFrom(start: number, direction: 1 | -1) {
    if (!options.length) return -1;
    for (let offset = 0; offset < options.length; offset++) {
      const index = (start + direction * offset + options.length * 2) % options.length;
      if (!options[index].disabled) return index;
    }
    return -1;
  }

  function showMenu() {
    updateMenuPosition();
    const initial = selectedIndex >= 0 && !options[selectedIndex].disabled ? selectedIndex : enabledFrom(0, 1);
    setActive(initial);
    setOpen(true);
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      if (!open) { showMenu(); return; }
      setActive(enabledFrom(active < 0 ? (direction === 1 ? 0 : options.length - 1) : active + direction, direction));
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      if (!open) setOpen(true);
      setActive(enabledFrom(event.key === 'Home' ? 0 : options.length - 1, event.key === 'Home' ? 1 : -1));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(active); else showMenu();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === 'Tab') {
      setOpen(false);
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const prefix = `${searchRef.current}${event.key}`.toLocaleLowerCase('vi-VN');
      searchRef.current = prefix;
      if (searchTimer.current) clearTimeout(searchTimer.current);
      searchTimer.current = setTimeout(() => { searchRef.current = ''; }, 700);
      const index = options.findIndex((option) => !option.disabled && option.label.toLocaleLowerCase('vi-VN').startsWith(prefix));
      if (index >= 0) { setActive(index); setOpen(true); }
    }
  }

  const menuList = open && (
    <ul
      ref={listRef}
      id={listId}
      role="listbox"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabel ? undefined : inputId}
      style={typeof document !== 'undefined' && menuPosition ? {
        position: 'fixed',
        left: `${menuPosition.left}px`,
        width: `${menuPosition.width}px`,
        ...(menuPosition.top !== undefined ? { top: `${menuPosition.top}px` } : { bottom: `${menuPosition.bottom}px` }),
      } : undefined}
      className={`animate-inv-fade-in z-[1200] ${menuClassName} overflow-y-auto rounded-xl border border-border ${surfaceClassName} p-1.5 shadow-lg ${
        typeof document !== 'undefined' && menuPosition
          ? 'fixed'
          : `absolute w-full max-w-[calc(100vw-2rem)] ${size === 'sm' ? 'min-w-36' : 'min-w-44'} ${placement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`
      }`}
    >
      {options.length === 0 && <li className="px-3 py-2 text-sm text-muted">Không có lựa chọn</li>}
      {options.map((option, index) => <li
        id={`${listId}-option-${index}`}
        key={option.value}
        role="option"
        tabIndex={-1}
        aria-selected={option.value === value}
        aria-disabled={option.disabled || undefined}
        onMouseDown={(event) => event.preventDefault()}
        onMouseEnter={() => { if (!option.disabled) setActive(index); }}
        onClick={() => choose(index)}
        className={`flex items-center justify-between gap-2 rounded-lg transition-all duration-150 ease-out select-none ${size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2.5 text-sm'} ${
          option.disabled
            ? 'cursor-not-allowed text-muted/50'
            : `cursor-pointer active:scale-[0.98] ${
                active === index
                  ? 'bg-brand-pink-surface text-brand-highlight font-semibold translate-x-1 shadow-xs'
                  : option.value === value
                    ? 'bg-brand-pink-surface/60 text-brand-highlight font-medium'
                    : 'text-ink hover:bg-brand-pink-surface/40 hover:text-brand-highlight hover:translate-x-0.5'
              }`
        }`}
      >
        <span>{option.label}</span>
        {option.value === value && (
          <Check size={size === 'sm' ? 14 : 16} className="shrink-0 text-brand-highlight animate-inv-pop" aria-hidden="true" />
        )}
      </li>)}
    </ul>
  );

  return (
    <div
      ref={rootRef}
      className={className}
      onBlur={(event) => {
        const related = event.relatedTarget as Node | null;
        if (!event.currentTarget.contains(related) && !listRef.current?.contains(related)) {
          setOpen(false);
        }
      }}
    >
      {label && <label htmlFor={inputId} className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-ink">{label}</label>}
      <div className="relative">
        <button
          ref={buttonRef}
          id={inputId}
          type="button"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && active >= 0 && active < options.length ? `${listId}-option-${active}` : undefined}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error || helperText ? descriptionId : undefined}
          disabled={disabled}
          onClick={() => { if (open) setOpen(false); else showMenu(); }}
          onKeyDown={onKeyDown}
          className={`flex w-full items-center justify-between border ${surfaceClassName} text-left text-ink outline-none transition focus-visible:ring-2 focus-visible:ring-brand-pink/40 disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:opacity-70 ${size === 'sm' ? 'min-h-7 gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold' : 'min-h-10 gap-3 rounded-xl px-3.5 py-2.5 text-sm'} ${error ? 'border-state-danger' : open ? 'border-brand-pink-focus' : 'border-border hover:border-brand-pink-focus'}`}
        >
          <span className={selected ? 'min-w-0 truncate' : 'min-w-0 truncate text-muted'}>{selected?.label ?? placeholder}</span>
          <ChevronDown size={size === 'sm' ? 13 : 16} aria-hidden="true" className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {name && <input type="hidden" name={name} value={value} disabled={disabled} />}
        {menuList && (typeof document !== 'undefined' && menuPosition ? createPortal(menuList, document.body) : menuList)}
      </div>
      {(error || helperText) && <p id={descriptionId} className={`mt-1.5 text-xs ${error ? 'text-state-danger' : 'text-muted'}`}>{error || helperText}</p>}
    </div>
  );
}
