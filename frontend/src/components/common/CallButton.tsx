
"use client";

import { Phone } from "lucide-react";

interface CallButtonProps {
  phone?: string | null;
  className?: string;
}

export default function CallButton({
  phone,
  className = "",
}: CallButtonProps) {

  const getDialNumber = (value?: string | null) => {
    if (!value) return null;

    // Preserve only digits and an optional leading +
    const cleaned = value.trim().replace(/[^\d+]/g, "");

    // Validate phone number length
    const digits = cleaned.replace(/\D/g, "");

    if (digits.length < 7 || digits.length > 15) {
      return null;
    }

    return cleaned;
  };

  const dialNumber = getDialNumber(phone);

  if (!dialNumber) {
    return (
      <button
        type="button"
        disabled
        title="Phone number unavailable"
        className="p-2 rounded-lg text-gray-400 cursor-not-allowed"
      >
        <Phone size={18} />
      </button>
    );
  }

  return (
    <a
      href={`tel:${dialNumber}`}
      aria-label={`Call ${phone}`}
      title={`Call ${phone}`}
      className={`inline-flex items-center justify-center
        p-2 rounded-lg text-green-600
        hover:bg-green-50 transition-colors
        ${className}`}
    >
      <Phone size={18} />
    </a>
  );
}
