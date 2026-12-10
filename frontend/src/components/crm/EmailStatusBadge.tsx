"use client";

import React from "react";

interface Props {
  status?: string;
  openCount?: number;
  totalClickCount?: number;
}

const STATUS_META: Record<
  string,
  { badgeClass: string; dotClass: string; tooltip: string }
> = {
  Sent: {
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    dotClass: "bg-slate-400",
    tooltip: "Email accepted by Microsoft Graph. No open or link click detected yet.",
  },
  Opened: {
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
    dotClass: "bg-emerald-500",
    tooltip: "Tracking pixel load detected (note: image proxies/privacy protection may pre-load pixels).",
  },
  Clicked: {
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
    dotClass: "bg-blue-500",
    tooltip: "Recipient clicked at least one tracked link in this email.",
  },
  "Opened + Clicked": {
    badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800",
    dotClass: "bg-indigo-600",
    tooltip: "Both tracking pixel open and tracked link click have been detected.",
  },
  Failed: {
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
    dotClass: "bg-rose-500",
    tooltip: "Microsoft Graph API rejected or failed to send this email.",
  },
  Bounced: {
    badgeClass: "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800",
    dotClass: "bg-orange-500",
    tooltip: "Confirmed delivery failure / Non-Delivery Report received from mail server.",
  },
  Invalid: {
    badgeClass: "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
    dotClass: "bg-slate-400",
    tooltip: "Recipient email address failed format validation before sending.",
  },
  Pending: {
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
    dotClass: "bg-amber-500",
    tooltip: "Email is queued for sending.",
  },
};

export default function EmailStatusBadge({
  status = "Sent",
  openCount = 0,
  totalClickCount = 0,
}: Props) {
  const meta = STATUS_META[status] || STATUS_META.Sent;
  const countsHint =
    openCount > 0 || totalClickCount > 0
      ? ` (Opens: ${openCount}, Clicks: ${totalClickCount})`
      : "";

  return (
    <span
      title={`${meta.tooltip}${countsHint}`}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${meta.badgeClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${meta.dotClass}`} />
      <span>{status}</span>
    </span>
  );
}