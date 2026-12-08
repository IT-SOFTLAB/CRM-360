"use client";

import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check, Globe } from "lucide-react";
import { PRESET_CURRENCIES, PRESET_CURRENCY_CODES } from "@/utils/currency";

interface CurrencyDropdownProps {
  value: string;
  onChange: (currency: string) => void;
  size?: "xs" | "sm" | "md";
  variant?: "card" | "compact";
  align?: "left" | "right";
  className?: string;
  buttonClassName?: string;
  disabled?: boolean;
  showCustomInput?: boolean;
}

/** Crisp inline SVG flags so every OS/browser renders sharp flags instead of two-letter fallback text. */
export function CurrencyFlag({ code, className = "w-5 h-3.5 rounded-[2px] shrink-0 shadow-[0_0_0_1px_rgba(0,0,0,0.08)]" }: { code: string; className?: string }) {
  switch (code.toUpperCase()) {
    case "INR":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="5.33" fill="#FF9933" />
          <rect y="5.33" width="24" height="5.34" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#138808" />
          <circle cx="12" cy="8" r="2" fill="none" stroke="#000080" strokeWidth="0.8" />
          <circle cx="12" cy="8" r="0.5" fill="#000080" />
        </svg>
      );
    case "USD":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect width="24" height="2.28" y="0" fill="#B22234" />
          <rect width="24" height="2.28" y="4.57" fill="#B22234" />
          <rect width="24" height="2.28" y="9.14" fill="#B22234" />
          <rect width="24" height="2.29" y="13.71" fill="#B22234" />
          <rect width="10.5" height="8.5" fill="#3C3B6E" />
          <circle cx="2.5" cy="2.2" r="0.6" fill="#FFFFFF" />
          <circle cx="5.2" cy="2.2" r="0.6" fill="#FFFFFF" />
          <circle cx="8" cy="2.2" r="0.6" fill="#FFFFFF" />
          <circle cx="3.8" cy="4.3" r="0.6" fill="#FFFFFF" />
          <circle cx="6.6" cy="4.3" r="0.6" fill="#FFFFFF" />
          <circle cx="2.5" cy="6.4" r="0.6" fill="#FFFFFF" />
          <circle cx="5.2" cy="6.4" r="0.6" fill="#FFFFFF" />
          <circle cx="8" cy="6.4" r="0.6" fill="#FFFFFF" />
        </svg>
      );
    case "GBP":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#012169" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.6" />
          <path d="M12,0 V16 M0,8 H24" stroke="#FFFFFF" strokeWidth="5" />
          <path d="M12,0 V16 M0,8 H24" stroke="#C8102E" strokeWidth="3" />
        </svg>
      );
    case "EUR":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#003399" />
          <circle cx="12" cy="3.2" r="0.7" fill="#FFCC00" />
          <circle cx="14.4" cy="3.8" r="0.7" fill="#FFCC00" />
          <circle cx="16.2" cy="5.6" r="0.7" fill="#FFCC00" />
          <circle cx="16.8" cy="8" r="0.7" fill="#FFCC00" />
          <circle cx="16.2" cy="10.4" r="0.7" fill="#FFCC00" />
          <circle cx="14.4" cy="12.2" r="0.7" fill="#FFCC00" />
          <circle cx="12" cy="12.8" r="0.7" fill="#FFCC00" />
          <circle cx="9.6" cy="12.2" r="0.7" fill="#FFCC00" />
          <circle cx="7.8" cy="10.4" r="0.7" fill="#FFCC00" />
          <circle cx="7.2" cy="8" r="0.7" fill="#FFCC00" />
          <circle cx="7.8" cy="5.6" r="0.7" fill="#FFCC00" />
          <circle cx="9.6" cy="3.8" r="0.7" fill="#FFCC00" />
        </svg>
      );
    case "CAD":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="6" height="16" fill="#FF0000" />
          <rect x="6" width="12" height="16" fill="#FFFFFF" />
          <rect x="18" width="6" height="16" fill="#FF0000" />
          <path d="M12,3.2 L13.1,6 L15.5,5.3 L14.3,7.7 L16,8.8 L13.5,9.5 L13.8,11.5 L12.4,10.9 L12.4,13 L11.6,13 L11.6,10.9 L10.2,11.5 L10.5,9.5 L8,8.8 L9.7,7.7 L8.5,5.3 L10.9,6 Z" fill="#FF0000" />
        </svg>
      );
    case "AUD":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#00008B" />
          <rect width="11" height="8" fill="#012169" />
          <path d="M0,0 L11,8 M11,0 L0,8" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M5.5,0 V8 M0,4 H11" stroke="#FFFFFF" strokeWidth="2.4" />
          <path d="M5.5,0 V8 M0,4 H11" stroke="#C8102E" strokeWidth="1.4" />
          <circle cx="5.5" cy="12" r="1.1" fill="#FFFFFF" />
          <circle cx="17.5" cy="4" r="0.8" fill="#FFFFFF" />
          <circle cx="20.5" cy="6.5" r="0.8" fill="#FFFFFF" />
          <circle cx="15.5" cy="7.5" r="0.8" fill="#FFFFFF" />
          <circle cx="18" cy="12" r="0.9" fill="#FFFFFF" />
        </svg>
      );
    case "AED":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect x="6" width="18" height="5.33" fill="#00732F" />
          <rect x="6" y="5.33" width="18" height="5.34" fill="#FFFFFF" />
          <rect x="6" y="10.67" width="18" height="5.33" fill="#000000" />
          <rect width="6" height="16" fill="#FF0000" />
        </svg>
      );
    case "SGD":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="8" fill="#EF3340" />
          <rect y="8" width="24" height="8" fill="#FFFFFF" />
          <circle cx="5.2" cy="4" r="2.3" fill="#FFFFFF" />
          <circle cx="6.2" cy="4" r="2.1" fill="#EF3340" />
          <circle cx="6.8" cy="3" r="0.4" fill="#FFFFFF" />
          <circle cx="7.8" cy="4" r="0.4" fill="#FFFFFF" />
          <circle cx="6.8" cy="5" r="0.4" fill="#FFFFFF" />
        </svg>
      );
    case "JPY":
      return (
        <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="4.2" fill="#BC002D" />
        </svg>
      );
    default:
      return <Globe className="w-4 h-4 text-slate-400 shrink-0" />;
  }
}

export default function CurrencyDropdown({
  value,
  onChange,
  size = "sm",
  variant = "card",
  align = "left",
  className = "",
  buttonClassName = "",
  disabled = false,
  showCustomInput = true,
}: CurrencyDropdownProps) {
  const normalizedValue = (value || "").trim().toUpperCase();
  const isPreset = PRESET_CURRENCY_CODES.includes(normalizedValue);
  const [isCustomMode, setIsCustomMode] = useState(!isPreset && value !== undefined);
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    maxHeight: number;
    openUp: boolean;
  }>({
    top: 0,
    left: 0,
    width: 170,
    maxHeight: 260,
    openUp: false,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isPreset) {
      setIsCustomMode(false);
    } else if (value !== undefined) {
      setIsCustomMode(true);
    }
  }, [value, isPreset]);

  const updatePosition = () => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const menuWidth = Math.max(rect.width, 168);

    const rawLeft = align === "right" ? rect.right - menuWidth : rect.left;
    const left = Math.max(8, Math.min(rawLeft, viewportW - menuWidth - 8));

    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(280, openUp ? spaceAbove : spaceBelow));

    if (openUp) {
      setCoords({
        bottom: viewportH - rect.top + 6,
        left,
        width: menuWidth,
        maxHeight,
        openUp: true,
      });
    } else {
      setCoords({
        top: rect.bottom + 6,
        left,
        width: menuWidth,
        maxHeight,
        openUp: false,
      });
    }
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
      if (event.key === "Escape") setIsOpen(false);
    };

    const handleScrollOrResize = () => {
      if (isOpen) updatePosition();
    };

    if (isOpen) {
      updatePosition();
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
      window.addEventListener("scroll", handleScrollOrResize, true);
      window.addEventListener("resize", handleScrollOrResize);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [isOpen, align]);

  const sizeClasses =
    size === "xs"
      ? "px-2 py-1 text-[11px]"
      : size === "sm"
      ? "px-2.5 py-1.5 text-xs"
      : "px-3 py-2 text-xs";

  const radiusClasses = variant === "compact" ? "rounded-xl" : "rounded-2xl";

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-1.5 ${radiusClasses} bg-card border border-border-crm text-txt-primary hover:border-primary shadow-xs font-semibold transition cursor-pointer select-none ${sizeClasses} ${
          disabled ? "opacity-60 cursor-not-allowed" : ""
        } ${buttonClassName}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-1.5 min-w-0 truncate">
          {isCustomMode ? (
            <>
              <Globe className="w-3.5 h-3.5 text-primary shrink-0" />
              <span className="truncate font-bold tracking-wide">
                {normalizedValue || "Custom"}
              </span>
            </>
          ) : (
            <>
              <CurrencyFlag code={normalizedValue || "INR"} className="w-4 h-3 rounded-[2px] shrink-0 shadow-[0_0_0_1px_rgba(0,0,0,0.08)]" />
              <span className="truncate font-bold tracking-wide">
                {normalizedValue || "INR"}
              </span>
            </>
          )}
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-txt-secondary transition-transform duration-200 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isCustomMode && showCustomInput && (
        <input
          type="text"
          maxLength={10}
          className="mt-1.5 w-full border border-border-crm bg-bg-main dark:bg-slate-900 rounded-xl px-2.5 py-1.5 text-xs text-txt-primary focus:outline-none focus:border-primary uppercase"
          placeholder="Code (e.g. CHF)"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
        />
      )}

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: "fixed",
              ...(coords.openUp
                ? { bottom: `${coords.bottom}px` }
                : { top: `${coords.top}px` }),
              left: `${coords.left}px`,
              minWidth: `${coords.width}px`,
            }}
            className={`bg-card border border-border-crm rounded-2xl shadow-xl py-1.5 z-[9999] overflow-hidden animate-in fade-in duration-150 ${
              coords.openUp ? "slide-in-from-bottom-1" : "slide-in-from-top-1"
            }`}
            role="listbox"
          >
            <div
              style={{ maxHeight: `${coords.maxHeight}px` }}
              className="overflow-y-auto space-y-0.5 px-1"
            >
              {PRESET_CURRENCIES.map((curr) => {
                const isSelected = !isCustomMode && normalizedValue === curr.code;
                return (
                  <button
                    key={curr.code}
                    type="button"
                    onClick={() => {
                      setIsCustomMode(false);
                      onChange(curr.code);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-xl transition text-left cursor-pointer ${
                      isSelected
                        ? "bg-primary/10 text-primary font-bold dark:bg-primary/20"
                        : "text-txt-primary hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                    }`}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <CurrencyFlag code={curr.code} />
                      <span className="tracking-wide">{curr.code}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-slate-400 font-medium">{curr.symbol.trim()}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-primary" />}
                    </div>
                  </button>
                );
              })}

              <div className="border-t border-border-crm/50 my-1" />

              <button
                type="button"
                onClick={() => {
                  setIsCustomMode(true);
                  if (isPreset) {
                    onChange("");
                  }
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-xl transition text-left cursor-pointer ${
                  isCustomMode
                    ? "bg-primary/10 text-primary font-bold dark:bg-primary/20"
                    : "text-txt-primary hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                }`}
                role="option"
                aria-selected={isCustomMode}
              >
                <div className="flex items-center gap-2 truncate">
                  <Globe className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>Custom</span>
                </div>
                {isCustomMode && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
