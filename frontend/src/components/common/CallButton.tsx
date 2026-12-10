
"use client";

import { useState } from "react";
import { Phone, X, Delete } from "lucide-react";

interface CallButtonProps {
  phone?: string | null;
  name?: string;
  className?: string;
}

export default function CallButton({
  phone,
  name = "Contact",
  className = "",
}: CallButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [number, setNumber] = useState("");

  const getDialNumber = (value?: string | null) => {
    if (!value) return "";

    const cleaned = value.trim().replace(/[^\d+]/g, "");
    const digits = cleaned.replace(/\D/g, "");

    if (digits.length < 7 || digits.length > 15) return "";

    return cleaned;
  };

  const openDialer = () => {
    const validNumber = getDialNumber(phone);
    if (!validNumber) return;

    setNumber(validNumber);
    setIsOpen(true);
  };

  const addDigit = (digit: string) => {
    setNumber((prev) => prev + digit);
  };

  const removeDigit = () => {
    setNumber((prev) => prev.slice(0, -1));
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
    <>
      <button
        type="button"
        onClick={openDialer}
        aria-label={`Call ${name}`}
        title={`Call ${phone}`}
        className={`inline-flex items-center justify-center
          p-2 rounded-lg text-green-600
          hover:bg-green-50 transition-colors
          ${className}`}
      >
        <Phone size={18} />
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl overflow-hidden">

            {/* Header */}
            <div className="flex items-center justify-between border-b p-4">
              <div>
                <h2 className="font-semibold text-gray-900">
                  CRM-360 Phone
                </h2>
                <p className="text-xs text-gray-500">
                  {name}
                </p>
              </div>

              <button
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            {/* Number display */}
            <div className="px-5 pt-6 pb-4 text-center">
              <input
                type="tel"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
                className="w-full border-b border-gray-200 pb-3 text-center text-2xl font-semibold text-gray-800 outline-none"
                placeholder="Enter phone number"
              />

              <p className="mt-3 text-xs text-gray-400">
                Browser-based calling
              </p>
            </div>

            {/* Dial pad */}
            <div className="grid grid-cols-3 gap-3 px-8 py-4">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map(
                (digit) => (
                  <button
                    key={digit}
                    onClick={() => addDigit(digit)}
                    className="h-12 rounded-full bg-gray-100 text-lg font-medium text-gray-800 hover:bg-gray-200"
                  >
                    {digit}
                  </button>
                )
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-center gap-6 px-6 py-5">
              <button
                onClick={removeDigit}
                title="Delete last digit"
                className="rounded-full p-3 text-gray-500 hover:bg-gray-100"
              >
                <Delete size={20} />
              </button>

              <button
                disabled
                title="Calling will be enabled after Exotel integration"
                className="flex h-14 w-14 items-center justify-center rounded-full bg-gray-300 text-white cursor-not-allowed"
              >
                <Phone size={24} />
              </button>

              <div className="w-11" />
            </div>

            <div className="bg-amber-50 px-4 py-3 text-center text-xs text-amber-700">
              Calling is not connected yet. Exotel integration is the next step.
            </div>

          </div>
        </div>
      )}
    </>
  );
}
