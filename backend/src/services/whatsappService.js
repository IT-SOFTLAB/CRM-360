const axios = require("axios");
const FormData = require("form-data");
const fs = require("fs");
const prisma = require("../config/prisma");
const { decrypt } = require("../utils/whatsappCrypto");

/**
 * Resolves WhatsApp config for an organization:
 * 1) Checks WhatsAppIntegration table in DB
 * 2) Falls back to .env variables
 */
async function getWhatsAppConfig(organizationId) {
  const baseUrl = (
    process.env.WHATSAPP_API_BASE_URL || "https://graph.facebook.com"
  ).replace(/\/+$/, "");

  const dbConfig = organizationId
    ? await prisma.whatsAppIntegration.findUnique({
        where: { organizationId },
      })
    : null;

  const accessToken = dbConfig?.accessToken
    ? decrypt(dbConfig.accessToken)
    : process.env.WHATSAPP_ACCESS_TOKEN;

  const appSecret = dbConfig?.appSecret
    ? decrypt(dbConfig.appSecret)
    : process.env.WHATSAPP_APP_SECRET;

  const phoneNumberId =
    dbConfig?.phoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID;

  const graphVersion =
    dbConfig?.graphVersion || process.env.WHATSAPP_GRAPH_VERSION || "v21.0";

  if (!accessToken || !phoneNumberId) {
    throw new Error(
      "WhatsApp Cloud API is not configured. Missing Access Token or Phone Number ID."
    );
  }

  return {
    baseUrl,
    graphVersion,
    accessToken,
    appSecret,
    phoneNumberId,
    businessAccountId:
      dbConfig?.businessAccountId || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    businessPortfolioId:
      dbConfig?.businessPortfolioId ||
      process.env.WHATSAPP_BUSINESS_PORTFOLIO_ID,
    appId: dbConfig?.appId || process.env.WHATSAPP_APP_ID,
  };
}

/**
 * Converts CRM phone strings like "+91 98765-43210" or "9876543210" -> "919876543210"
 */
function normalizeWhatsAppPhone(phone) {
  if (!phone) return "";
  let digits = String(phone).replace(/\D/g, "");
  // Remove leading single 0 (e.g., 09876543210 -> 9876543210)
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  const defaultCode = (
    process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "91"
  ).replace(/\D/g, "");
  // If 10-digit local number, prepend default country code
  if (digits.length === 10 && defaultCode) {
    digits = defaultCode + digits;
  }
  return digits;
}

function parseMetaError(err) {
  const metaErr = err?.response?.data?.error;
  if (metaErr) {
    return `${metaErr.message} (Code: ${metaErr.code}${
      metaErr.error_subcode ? `/${metaErr.error_subcode}` : ""
    })`;
  }
  return err?.message || "WhatsApp API request failed";
}

/**
 * 1. Send Free-Form Text Message (Works within 24h customer reply window)
 */
async function sendTextMessage({ organizationId, to, text }) {
  const config = await getWhatsAppConfig(organizationId);
  const recipient = normalizeWhatsAppPhone(to);
  if (!recipient) throw new Error("Valid recipient phone number is required");

  const url = `${config.baseUrl}/${config.graphVersion}/${config.phoneNumberId}/messages`;

  try {
    const res = await axios.post(
      url,
      {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "text",
        text: {
          preview_url: false,
          body: text,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    return {
      wamid: res.data?.messages?.[0]?.id || null,
      recipient,
      raw: res.data,
    };
  } catch (err) {
    throw new Error(parseMetaError(err));
  }
}

/**
 * 2. Send Approved Template Message (Works anytime, even for new/cold Leads)
 */
async function sendTemplateMessage({
  organizationId,
  to,
  templateName,
  languageCode = "en_US",
  components = [],
}) {
  const config = await getWhatsAppConfig(organizationId);
  const recipient = normalizeWhatsAppPhone(to);
  if (!recipient) throw new Error("Valid recipient phone number is required");

  const url = `${config.baseUrl}/${config.graphVersion}/${config.phoneNumberId}/messages`;

  try {
    const res = await axios.post(
      url,
      {
        messaging_product: "whatsapp",
        to: recipient,
        type: "template",
        template: {
          name: templateName,
          language: { code: languageCode },
          ...(components.length > 0 ? { components } : {}),
        },
      },
      {
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    return {
      wamid: res.data?.messages?.[0]?.id || null,
      recipient,
      raw: res.data,
    };
  } catch (err) {
    throw new Error(parseMetaError(err));
  }
}

/**
 * 3. Upload local PDF file to Meta Media API -> returns mediaId
 */
async function uploadMedia({
  organizationId,
  filePath,
  mimeType = "application/pdf",
  filename,
}) {
  const config = await getWhatsAppConfig(organizationId);
  const url = `${config.baseUrl}/${config.graphVersion}/${config.phoneNumberId}/media`;

  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", mimeType);
  form.append("file", fs.createReadStream(filePath), {
    filename: filename || "document.pdf",
    contentType: mimeType,
  });

  try {
    const res = await axios.post(url, form, {
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        ...form.getHeaders(),
      },
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });

    if (!res.data?.id) {
      throw new Error("Meta Media API did not return a media ID");
    }
    return res.data.id;
  } catch (err) {
    throw new Error(parseMetaError(err));
  }
}

/**
 * 4a. Send Document (PDF) inside 24h window
 */
async function sendDocumentMessage({
  organizationId,
  to,
  mediaId,
  filename,
  caption = "",
}) {
  const config = await getWhatsAppConfig(organizationId);
  const recipient = normalizeWhatsAppPhone(to);
  if (!recipient) throw new Error("Valid recipient phone number is required");

  const url = `${config.baseUrl}/${config.graphVersion}/${config.phoneNumberId}/messages`;

  try {
    const res = await axios.post(
      url,
      {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: recipient,
        type: "document",
        document: {
          id: mediaId,
          filename,
          caption,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${config.accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    return {
      wamid: res.data?.messages?.[0]?.id || null,
      recipient,
      raw: res.data,
    };
  } catch (err) {
    throw new Error(parseMetaError(err));
  }
}

/**
 * 4b. Send Document (PDF) using an Approved Meta Template (Works anytime!)
 */
async function sendQuotationTemplateWithMedia({
  organizationId,
  to,
  templateName,
  languageCode = "en_US",
  mediaId,
  filename,
  bodyParams = [],
}) {
  const components = [
    {
      type: "header",
      parameters: [
        {
          type: "document",
          document: {
            id: mediaId,
            filename,
          },
        },
      ],
    },
  ];

  if (bodyParams.length > 0) {
    components.push({
      type: "body",
      parameters: bodyParams.map((val) => ({
        type: "text",
        text: String(val ?? "-"),
      })),
    });
  }

  return sendTemplateMessage({
    organizationId,
    to,
    templateName,
    languageCode,
    components,
  });
}

/**
 * 5. List approved WhatsApp message templates from Meta for this organization's WABA
 */
async function listApprovedTemplates(organizationId) {
  const config = await getWhatsAppConfig(organizationId);
  if (!config.businessAccountId) {
    throw new Error("WhatsApp Business Account ID is not configured.");
  }

  const url = `${config.baseUrl}/${config.graphVersion}/${config.businessAccountId}/message_templates`;

  try {
    const res = await axios.get(url, {
      params: {
        fields: "name,status,language,category,components",
        limit: 100,
      },
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
      },
    });

    const all = res.data?.data || [];
    return all
      .filter((t) => t.status === "APPROVED")
      .map((t) => ({
        id: t.id,
        name: t.name,
        language: t.language,
        category: t.category,
        components: t.components || [],
      }));
  } catch (err) {
    throw new Error(parseMetaError(err));
  }
}

module.exports = {
  getWhatsAppConfig,
  normalizeWhatsAppPhone,
  sendTextMessage,
  sendTemplateMessage,
  uploadMedia,
  sendDocumentMessage,
  sendQuotationTemplateWithMedia,
  listApprovedTemplates,
};