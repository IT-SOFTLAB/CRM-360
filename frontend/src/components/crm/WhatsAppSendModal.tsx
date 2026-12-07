"use client";

import React, { useState, useEffect } from "react";
import { X, Send, Loader2, MessageCircle, FileText } from "lucide-react";
import { whatsappService, WhatsAppTemplate } from "@/services/whatsapp.service";

function countBodyParams(template?: WhatsAppTemplate): number {
  const body = template?.components?.find((c) => c.type === "BODY")?.text || "";
  const matches = body.match(/\{\{\d+\}\}/g);
  return matches ? new Set(matches).size : 0;
}

interface WhatsAppSendModalProps {
  isOpen: boolean;
  onClose: () => void;
  addToast: (type: "success" | "error" | "info", msg: string) => void;
  recipientName: string;
  phone: string;
  leadId?: string | null;
  customerId?: string | null;
  opportunityId?: string | null;
  quotation?: {
    id: string;
    quotationNumber: string;
    total: number;
    currency?: string;
    expirationDate?: string;
  } | null;
  onSuccess?: () => void;
}

export default function WhatsAppSendModal({
  isOpen,
  onClose,
  addToast,
  recipientName,
  phone,
  leadId = null,
  customerId = null,
  opportunityId = null,
  quotation = null,
  onSuccess,
}: WhatsAppSendModalProps) {
  const [targetPhone, setTargetPhone] = useState(phone || "");
  const [mode, setMode] = useState<"text" | "template">("text");
  const [templateName, setTemplateName] = useState(
    quotation ? "crm_quotation_pdf" : "hello_world"
  );
  const [languageCode, setLanguageCode] = useState("en_US");
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [message, setMessage] = useState("");
  const [templateParamsText, setTemplateParamsText] = useState("");
  const [sending, setSending] = useState(false);

  const applyTemplateSelection = (tpl: WhatsAppTemplate) => {
    setTemplateName(tpl.name);
    setLanguageCode(tpl.language || "en_US");
    if (!quotation) {
      const paramCount = countBodyParams(tpl);
      if (paramCount === 0) {
        setTemplateParamsText("");
      } else {
        const defaults = [
          recipientName || "Customer",
          "CRM 360",
          "Soon",
        ];
        setTemplateParamsText(
          Array.from({ length: paramCount }, (_, i) => defaults[i] || `Param ${i + 1}`).join(", ")
        );
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setTargetPhone(phone || "");
    if (quotation) {
      const validTill = quotation.expirationDate
        ? new Date(quotation.expirationDate).toDateString()
        : "-";
      setMessage(
        `Hello ${recipientName || "Customer"},\n\nPlease find attached Quotation ${quotation.quotationNumber} for ${quotation.currency || "INR"} ${Number(quotation.total || 0).toLocaleString()} (Valid till: ${validTill}).\n\nLet us know if you have any questions!`
      );
      setTemplateName("crm_quotation_pdf");
      setLanguageCode("en_US");
    } else {
      setMessage(
        `Hello ${recipientName || "there"},\n\nThank you for connecting with us. Let us know a good time to discuss your requirements.`
      );
      setTemplateName("hello_world");
      setLanguageCode("en_US");
      setTemplateParamsText("");
    }

    whatsappService
      .getTemplates()
      .then((res) => {
        if (!active) return;
        const list = res?.templates || [];
        setTemplates(list);
        const preferredName = quotation ? "crm_quotation_pdf" : "crm_lead_followup";
        const preferred =
          list.find((t) => t.name === preferredName) ||
          (!quotation
            ? list.find((t) => t.name === "hello_world") ||
              list.find((t) => !t.components?.some((c) => c.type === "HEADER" && c.format && c.format !== "TEXT"))
            : undefined);
        if (preferred) {
          applyTemplateSelection(preferred);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isOpen, phone, recipientName, quotation]);

  if (!isOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPhone.trim()) {
      addToast("error", "Please enter a valid WhatsApp phone number.");
      return;
    }

    setSending(true);
    try {
      if (quotation) {
        await whatsappService.sendQuotation(quotation.id, {
          phoneOverride: targetPhone.trim(),
          customCaption: message.trim(),
          useTemplate: mode === "template",
          templateName: templateName.trim(),
          languageCode: languageCode.trim() || "en_US",
        });
        addToast(
          "success",
          `Quotation ${quotation.quotationNumber} sent on WhatsApp!`
        );
      } else {
        await whatsappService.sendMessage({
          phone: targetPhone.trim(),
          recipientName,
          mode,
          message: message.trim(),
          templateName: templateName.trim(),
          languageCode: languageCode.trim() || "en_US",
          templateParams: templateParamsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          leadId,
          customerId,
          opportunityId,
        });
        addToast("success", "WhatsApp message sent successfully!");
      }

      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.message ||
        err?.message ||
        "Failed to send WhatsApp message";
      addToast("error", errMsg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 text-xs">
      <div className="bg-card border border-border-crm rounded-2xl shadow-2xl p-6 max-w-md w-full text-txt-primary space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-crm pb-3">
          <div className="flex items-center gap-2">
            <div className="bg-emerald-500/10 text-emerald-600 p-2 rounded-xl border border-emerald-500/20">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-txt-primary">
                {quotation ? "Send Quotation on WhatsApp" : "Send WhatsApp Message"}
              </h4>
              <p className="text-[11px] text-txt-secondary">
                To: {recipientName || "Contact"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4 text-slate-400" />
          </button>
        </div>

        <form onSubmit={handleSend} className="space-y-3">
          {quotation && (
            <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-2.5 text-emerald-700 dark:text-emerald-300">
              <FileText className="w-4 h-4 shrink-0" />
              <span className="font-semibold">
                Attachment: Quotation-{quotation.quotationNumber}.pdf
              </span>
            </div>
          )}

          {/* Phone */}
          <div>
            <label className="block text-txt-secondary font-semibold mb-1">
              WhatsApp Number (with Country Code)
            </label>
            <input
              type="text"
              required
              value={targetPhone}
              onChange={(e) => setTargetPhone(e.target.value)}
              placeholder="e.g. 919876543210"
              className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* Mode Toggle */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode("text")}
              className={`flex-1 py-1.5 rounded-xl font-semibold border cursor-pointer transition ${
                mode === "text"
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-bg-main text-txt-secondary border-border-crm"
              }`}
            >
              {quotation ? "Direct PDF" : "Direct Message (24h Window)"}
            </button>
            <button
              type="button"
              onClick={() => setMode("template")}
              className={`flex-1 py-1.5 rounded-xl font-semibold border cursor-pointer transition ${
                mode === "template"
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-bg-main text-txt-secondary border-border-crm"
              }`}
            >
              Approved Template
            </button>
          </div>

          {mode === "template" ? (
            <>
              {templates.length > 0 && (
                <div>
                  <label className="block text-txt-secondary font-semibold mb-1">
                    Approved Meta Template
                  </label>
                  <select
                    value={
                      templates.some(
                        (t) => t.name === templateName && t.language === languageCode
                      )
                        ? `${templateName}::${languageCode}`
                        : ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const [name, lang] = val.split("::");
                      const found = templates.find(
                        (t) => t.name === name && t.language === lang
                      );
                      if (found) applyTemplateSelection(found);
                    }}
                    className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">-- Select or type custom below --</option>
                    {templates.map((t) => (
                      <option key={t.id} value={`${t.name}::${t.language}`}>
                        {t.name} ({t.language})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-txt-secondary font-semibold mb-1">
                    Meta Template Name
                  </label>
                  <input
                    type="text"
                    required
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-txt-secondary font-semibold mb-1">
                    Language
                  </label>
                  <input
                    type="text"
                    required
                    value={languageCode}
                    onChange={(e) => setLanguageCode(e.target.value)}
                    placeholder="en_US"
                    className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              {!quotation && (
                <div>
                  <label className="block text-txt-secondary font-semibold mb-1">
                    Template Parameters (comma separated, leave blank if none)
                  </label>
                  <input
                    type="text"
                    value={templateParamsText}
                    onChange={(e) => setTemplateParamsText(e.target.value)}
                    placeholder="Leave empty for templates without {{1}} variables"
                    className="w-full border border-border-crm bg-bg-main rounded-xl px-3 py-2 text-txt-primary focus:outline-none focus:border-emerald-500"
                  />
                </div>
              )}
            </>
          ) : (
            <div>
              <label className="block text-txt-secondary font-semibold mb-1">
                {quotation ? "Caption / Message" : "Message"}
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full border border-border-crm bg-bg-main rounded-xl p-3 text-txt-primary focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-border-crm">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border-crm rounded-xl font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-semibold shadow cursor-pointer flex items-center gap-1.5"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{sending ? "Sending..." : "Send on WhatsApp"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}