"use client";

import React from 'react';
import { UserCheck, X, Loader2 } from 'lucide-react';

interface AssignConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  itemCount?: number;
  itemName?: string;
  assigneeName: string;
  loading?: boolean;
}

export default function AssignConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = "Assign leads?",
  itemCount,
  itemName = "leads",
  assigneeName,
  loading = false,
}: AssignConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-sm rounded-2xl bg-card border border-border-crm p-6 shadow-2xl text-txt-primary">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-txt-secondary hover:text-txt-primary cursor-pointer transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Assign Icon Badge */}
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-500/10 mb-4">
          <UserCheck className="w-6 h-6 text-blue-600 dark:text-blue-400" />
        </div>

        {/* Title */}
        <h3 className="text-lg font-bold text-txt-primary">
          {title}
        </h3>

        {/* Confirmation Message */}
        <p className="text-sm text-txt-secondary mt-2 leading-relaxed">
          Are you sure you want to assign{" "}
          <span className="font-semibold text-txt-primary">
            {itemCount !== undefined ? `${itemCount} selected ${itemName}` : itemName}
          </span>{" "}
          to{" "}
          <span className="font-semibold text-primary">
            {assigneeName}
          </span>
          ?
        </p>

        <p className="text-xs text-txt-secondary mt-1">
          The selected salesperson will become the owner of these records.
        </p>

        {/* Action Buttons */}
        <div className="flex justify-end gap-3 mt-6">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl border border-border-crm text-sm font-medium text-txt-secondary hover:bg-bg-main transition cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition cursor-pointer flex items-center gap-2 shadow-md shadow-blue-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <UserCheck className="w-4 h-4" />
            )}
            {loading ? "Assigning..." : "Assign"}
          </button>
        </div>
      </div>
    </div>
  );
}
