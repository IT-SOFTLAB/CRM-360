"use client";

import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

export interface DropdownOption {
  value: string | number;
  label: React.ReactNode;
  icon?: React.ReactNode;
  group?: string;
  disabled?: boolean;
}

interface CustomDropdownProps {
  value: string | number;
  onChange: (value: any) => void;
  options: (DropdownOption | string | number)[];
  placeholder?: string;
  icon?: React.ReactNode;
  variant?: 'primary' | 'card';
  size?: 'xs' | 'sm' | 'md';
  align?: 'left' | 'right';
  className?: string;
  buttonClassName?: string;
  dropdownClassName?: string;
  disabled?: boolean;
}

export default function CustomDropdown({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  icon,
  variant = 'card',
  size = 'md',
  align = 'left',
  className = '',
  buttonClassName = '',
  dropdownClassName = '',
  disabled = false,
}: CustomDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 180,
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Normalize options into DropdownOption array
  const normalizedOptions: DropdownOption[] = options.map((opt) => {
    if (typeof opt === 'string' || typeof opt === 'number') {
      return { value: opt, label: String(opt) };
    }
    return opt;
  });

  const selectedOption = normalizedOptions.find(
    (opt) => String(opt.value) === String(value)
  );

  const updatePosition = () => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const menuWidth = Math.max(rect.width, 180);
    const left = align === 'right' ? rect.right - menuWidth : rect.left;

    setCoords({
      top: rect.bottom + 6,
      left: Math.max(8, left),
      width: menuWidth,
    });
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };

    const handleScrollOrResize = () => {
      if (isOpen) updatePosition();
    };

    if (isOpen) {
      updatePosition();
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
      window.addEventListener('scroll', handleScrollOrResize, true);
      window.addEventListener('resize', handleScrollOrResize);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [isOpen, align]);

  const isPrimary = variant === 'primary';

  const sizeClasses =
    size === 'xs'
      ? 'px-2.5 py-1 text-[11px]'
      : size === 'sm'
      ? 'px-3 py-1.5 text-xs'
      : 'px-3.5 py-2 text-xs';

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 rounded-2xl transition cursor-pointer select-none ${sizeClasses} ${
          isPrimary
            ? 'bg-primary hover:bg-primary-hover text-white shadow-xs font-semibold'
            : 'bg-card border border-border-crm text-txt-primary hover:border-primary shadow-xs font-medium'
        } ${disabled ? 'opacity-60 cursor-not-allowed' : ''} ${buttonClassName}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-2 truncate">
          {icon && <span className="shrink-0">{icon}</span>}
          <span className="truncate">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          } ${isPrimary ? 'text-white' : 'text-txt-secondary'}`}
        />
      </button>

      {/* Dropdown Menu Popover - rendered via Portal to prevent table overflow clipping */}
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              minWidth: `${coords.width}px`,
            }}
            className={`bg-card border border-border-crm rounded-2xl shadow-xl py-1.5 z-[9999] overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150 ${dropdownClassName}`}
            role="listbox"
          >
            <div className="max-h-60 overflow-y-auto space-y-0.5 px-1">
              {normalizedOptions.map((opt, idx) => {
                const isSelected = String(opt.value) === String(value);
                const prevOpt = idx > 0 ? normalizedOptions[idx - 1] : null;
                const isNewGroup = opt.group && (!prevOpt || prevOpt.group !== opt.group);

                return (
                  <React.Fragment key={`${String(opt.value)}-${idx}`}>
                    {isNewGroup && (
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-3 pt-2 pb-1 border-t border-border-crm/40 first:border-t-0 select-none">
                        {opt.group}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => {
                        if (opt.disabled) return;
                        onChange(opt.value);
                        setIsOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-xl transition text-left font-medium ${
                        opt.disabled
                          ? 'opacity-50 cursor-not-allowed text-slate-400'
                          : isSelected
                          ? 'bg-primary/10 text-primary font-bold dark:bg-primary/20 cursor-pointer'
                          : 'text-txt-primary hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                      }`}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <div className="flex items-center gap-2 truncate">
                        {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                        <span className="truncate">{opt.label}</span>
                      </div>
                      {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
