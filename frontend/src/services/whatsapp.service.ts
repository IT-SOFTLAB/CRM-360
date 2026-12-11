import api from "./api";

export interface WhatsAppIntegrationPayload {
  appId?: string;
  appSecret?: string;
  accessToken: string;
  phoneNumberId: string;
  businessAccountId?: string;
  businessPortfolioId?: string;
  graphVersion?: string;
  webhookVerifyToken?: string;
}

export interface SendWhatsAppMessagePayload {
  phone?: string;
  recipientName?: string;
  message?: string;
  mode?: "text" | "template";
  templateName?: string;
  languageCode?: string;
  templateParams?: string[];
  leadId?: string | null;
  customerId?: string | null;
  opportunityId?: string | null;
}

export interface SendQuotationWhatsAppPayload {
  phoneOverride?: string;
  customCaption?: string;
  useTemplate?: boolean;
  templateName?: string;
  languageCode?: string;
}

export interface WhatsAppTemplateComponent {
  type: string;
  format?: string;
  text?: string;
}

export interface WhatsAppTemplate {
  id: string;
  name: string;
  language: string;
  category?: string;
  components?: WhatsAppTemplateComponent[];
}

export const whatsappService = {
  getTemplates: async (): Promise<{ success: boolean; templates: WhatsAppTemplate[] }> => {
    const res = await api.get("/whatsapp/templates");
    return res.data;
  },

  getIntegration: async () => {
    const res = await api.get("/whatsapp/integration");
    return res.data;
  },

  saveIntegration: async (payload: WhatsAppIntegrationPayload) => {
    const res = await api.put("/whatsapp/integration", payload);
    return res.data;
  },

  deleteIntegration: async () => {
    const res = await api.delete("/whatsapp/integration");
    return res.data;
  },

  sendMessage: async (payload: SendWhatsAppMessagePayload) => {
    const res = await api.post("/whatsapp/send", payload);
    return res.data;
  },

  sendQuotation: async (
    quotationId: string,
    payload: SendQuotationWhatsAppPayload = {}
  ) => {
    const res = await api.post(`/quotations/${quotationId}/send-whatsapp`, payload);
    return res.data;
  },

  getLogs: async (params?: {
    leadId?: string;
    customerId?: string;
    quotationId?: string;
  }) => {
    const res = await api.get("/whatsapp/logs", { params });
    return res.data;
  },
    getMyReminderSettings: async () => {
    const res = await api.get("/users/me/whatsapp-settings");
    return res.data;
  },

  updateMyReminderSettings: async (payload: {
    phone?: string;
    whatsappDailyReminder?: boolean;
  }) => {
    const res = await api.put("/users/me/whatsapp-settings", payload);
    return res.data;
  },

  triggerDailyReminders: async (payload?: {
    scope?: "self" | "all";
    force?: boolean;
  }) => {
    const res = await api.post("/whatsapp/send-daily-reminders", payload || { scope: "self", force: true });
    return res.data;
  },
};