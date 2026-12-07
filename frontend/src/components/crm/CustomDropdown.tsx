"use client";
 
import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';
 
export interface DropdownOption {
  value: string | number;
  label: React.ReactNode;
  icon?: React.ReactNode;
  group?: string;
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
  const containerRef = useRef<HTMLDivElement>(null);
 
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
 
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
 
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
 
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
 
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);
 
  const isPrimary = variant === 'primary';
 
  const sizeClasses =
    size === 'xs'
      ? 'px-2.5 py-1 text-[11px]'
      : size === 'sm'
      ? 'px-3 py-1.5 text-xs'
      : 'px-3.5 py-2 text-xs';
 
  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      {/* Trigger Button - exactly styled like the user reference */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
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
 
      {/* Dropdown Menu Popover - modern rounded floating card */}
      {isOpen && (
        <div
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} mt-1.5 w-full min-w-[180px] bg-card border border-border-crm rounded-2xl shadow-xl py-1.5 z-50 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150 ${dropdownClassName}`}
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
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs rounded-xl transition cursor-pointer text-left font-medium ${
                      isSelected
                        ? 'bg-primary/10 text-primary font-bold dark:bg-primary/20'
                        : 'text-txt-primary hover:bg-slate-100 dark:hover:bg-slate-800'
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
        </div>
      )}
    </div>
  );
}
 