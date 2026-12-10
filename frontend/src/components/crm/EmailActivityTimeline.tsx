"use client";

import React, { useEffect, useState } from "react";
import { Mail, Eye, MousePointerClick, AlertTriangle, XCircle, Loader2, ShieldAlert } from "lucide-react";
import { emailService } from "@/services/email.service";
import { EmailTimelineEvent } from "@/types/email";

interface Props {
  leadId?: string | null;
  opportunityId?: string | null;
  customerId?: string | null;
  email?: string | null;
  initialEvents?: EmailTimelineEvent[];
  title?: string;
}

export default function EmailActivityTimeline({
  leadId,
  opportunityId,
  customerId,
  email,
  initialEvents,
  title = "Email Activity Timeline",
}: Props) {
  const [events, setEvents] = useState<EmailTimelineEvent[]>(initialEvents || []);
  const [loading, setLoading] = useState(!initialEvents);

  useEffect(() => {
    if (initialEvents) {
      setEvents(initialEvents);
      setLoading(false);
      return;
    }

    if (!leadId && !opportunityId && !customerId && !email) {
      setEvents([]);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);

    emailService
      .getEmailTimeline({
        leadId: leadId || undefined,
        opportunityId: opportunityId || undefined,
        customerId: customerId || undefined,
        email: email || undefined,
      })
      .then((res) => {
        if (active && res?.success) {
          setEvents(res.events || []);
        }
      })
      .catch(() => {
        if (active) setEvents([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [leadId, opportunityId, customerId, email, initialEvents]);

  // Group chronologically by date heading (e.g. "9 December 2026")
  const groupedByDate = events.reduce<Record<string, EmailTimelineEvent[]>>((acc, ev) => {
    const dateKey = new Date(ev.timestamp).toLocaleDateString(undefined, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    if (!acc[dateKey]) acc[dateKey] = [];
    acc[dateKey].push(ev);
    return acc;
  }, {});

  const renderIcon = (type: EmailTimelineEvent["type"]) => {
    switch (type) {
      case "EMAIL_OPENED":
        return <Eye className="w-3.5 h-3.5 text-emerald-600" />;
      case "LINK_CLICKED":
        return <MousePointerClick className="w-3.5 h-3.5 text-blue-600" />;
      case "EMAIL_BOUNCED":
        return <AlertTriangle className="w-3.5 h-3.5 text-orange-600" />;
      case "EMAIL_FAILED":
        return <XCircle className="w-3.5 h-3.5 text-rose-600" />;
      default:
        return <Mail className="w-3.5 h-3.5 text-slate-600" />;
    }
  };

  return (
    <div className="border-t border-border-crm pt-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-slate-400 font-semibold uppercase text-[10px] tracking-wider">
          {title}
        </p>
        {events.length > 0 && (
          <span className="text-[10px] text-slate-400 font-medium">
            {events.length} event{events.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Loading email timeline...</span>
        </div>
      ) : events.length === 0 ? (
        <p className="text-xs text-slate-400 py-1">No tracked email events yet.</p>
      ) : (
        <div className="space-y-4">
          {Object.entries(groupedByDate).map(([dateLabel, dayEvents]) => (
            <div key={dateLabel} className="space-y-2">
              <p className="text-[11px] font-bold text-txt-primary">{dateLabel}</p>
              <div className="border-l-2 border-slate-200 dark:border-slate-700 ml-2 pl-3 space-y-2.5">
                {dayEvents.map((ev) => (
                  <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                    <div className="mt-0.5 shrink-0">{renderIcon(ev.type)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-400 text-[10px]">
                          {new Date(ev.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                        <span className="font-semibold text-txt-primary">{ev.title}</span>
                        {(ev.isLikelyProxy || ev.isLikelyScanner) && (
                          <span
                            title={
                              ev.isLikelyProxy
                                ? `Detected via ${ev.proxyProvider || "image proxy"} (may be automated)`
                                : "Automated security link scanner detected"
                            }
                            className="inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200"
                          >
                            <ShieldAlert className="w-2.5 h-2.5" />
                            {ev.isLikelyProxy ? "Proxy" : "Scanner"}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-txt-secondary break-all">
                        {ev.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}