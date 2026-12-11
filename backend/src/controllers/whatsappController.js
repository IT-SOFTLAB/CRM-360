const fs = require("fs");
const prisma = require("../config/prisma");
const { generateQuotationPDF } = require("../services/pdfService");
const { deletePatternCache } = require("../config/redisCache");
const {
  encrypt,
  verifyWebhookSignature,
} = require("../utils/whatsappCrypto");
const {
  normalizeWhatsAppPhone,
  sendTextMessage,
  sendTemplateMessage,
  uploadMedia,
  sendDocumentMessage,
  sendQuotationTemplateWithMedia,
  listApprovedTemplates,
} = require("../services/whatsappService");
const { sendDailyActivityReminders } = require("../services/whatsappReminderService");
// ==================================================
// 1. SETTINGS: GET / SAVE / DELETE INTEGRATION
// ==================================================

exports.getWhatsAppIntegration = async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const integration = await prisma.whatsAppIntegration.findUnique({
      where: { organizationId },
    });

    const hasEnvFallback = !!(
      process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
    );

    if (!integration) {
      return res.status(200).json({
        success: true,
        integration: null,
        envConfigured: hasEnvFallback,
        envPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || "",
        envBusinessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "",
        envGraphVersion: process.env.WHATSAPP_GRAPH_VERSION || "v21.0",
      });
    }

    return res.status(200).json({
      success: true,
      envConfigured: hasEnvFallback,
      integration: {
        id: integration.id,
        appId: integration.appId || "",
        phoneNumberId: integration.phoneNumberId,
        businessAccountId: integration.businessAccountId || "",
        businessPortfolioId: integration.businessPortfolioId || "",
        graphVersion: integration.graphVersion,
        isConfigured: integration.isConfigured,
        hasAccessToken: !!integration.accessToken,
        hasAppSecret: !!integration.appSecret,
        hasWebhookVerifyToken: !!integration.webhookVerifyToken,
      },
    });
  } catch (error) {
    console.error("Get WhatsApp Integration Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load WhatsApp integration",
    });
  }
};

exports.saveWhatsAppIntegration = async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const {
      appId,
      appSecret,
      accessToken,
      phoneNumberId,
      businessAccountId,
      businessPortfolioId,
      graphVersion,
      webhookVerifyToken,
    } = req.body;

    if (!phoneNumberId) {
      return res.status(400).json({
        success: false,
        message: "Phone Number ID is required",
      });
    }

    const existing = await prisma.whatsAppIntegration.findUnique({
      where: { organizationId },
    });

    if (!existing && !accessToken) {
      return res.status(400).json({
        success: false,
        message: "Access Token is required when configuring WhatsApp",
      });
    }

    const updateData = {
      appId: appId?.trim() || null,
      phoneNumberId: phoneNumberId.trim(),
      businessAccountId: businessAccountId?.trim() || null,
      businessPortfolioId: businessPortfolioId?.trim() || null,
      graphVersion: (graphVersion || "v21.0").trim(),
      isConfigured: true,
    };

    if (accessToken && accessToken.trim()) {
      updateData.accessToken = encrypt(accessToken.trim());
    }
    if (appSecret && appSecret.trim()) {
      updateData.appSecret = encrypt(appSecret.trim());
    }
    if (webhookVerifyToken && webhookVerifyToken.trim()) {
      updateData.webhookVerifyToken = webhookVerifyToken.trim();
    }

    const integration = await prisma.whatsAppIntegration.upsert({
      where: { organizationId },
      update: updateData,
      create: {
        organizationId,
        ...updateData,
        accessToken: encrypt(accessToken.trim()),
        appSecret: appSecret ? encrypt(appSecret.trim()) : null,
        webhookVerifyToken: webhookVerifyToken?.trim() || null,
      },
    });

    return res.status(200).json({
      success: true,
      message: "WhatsApp integration saved successfully",
      integration: {
        id: integration.id,
        appId: integration.appId,
        phoneNumberId: integration.phoneNumberId,
        businessAccountId: integration.businessAccountId,
        businessPortfolioId: integration.businessPortfolioId,
        graphVersion: integration.graphVersion,
        isConfigured: integration.isConfigured,
        hasAccessToken: !!integration.accessToken,
        hasAppSecret: !!integration.appSecret,
      },
    });
  } catch (error) {
    console.error("Save WhatsApp Integration Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to save WhatsApp integration",
    });
  }
};

exports.deleteWhatsAppIntegration = async (req, res) => {
  try {
    const organizationId = req.organizationId;
    await prisma.whatsAppIntegration.deleteMany({
      where: { organizationId },
    });
    return res.status(200).json({
      success: true,
      message: "WhatsApp integration removed",
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to remove WhatsApp integration",
    });
  }
};

// ==================================================
// 2. SEND WHATSAPP MESSAGE TO LEAD / CUSTOMER
// ==================================================

exports.sendMessage = async (req, res) => {
  const organizationId = req.organizationId;
  const userId = req.user?.id || null;

  const {
    phone,
    recipientName,
    message,
    mode = "text", // "text" | "template"
    templateName,
    languageCode = "en_US",
    templateParams = [],
    leadId = null,
    customerId = null,
    opportunityId = null,
  } = req.body;

  let targetPhone = phone;
  let resolvedName = recipientName;

  try {
    // Auto-lookup phone if only leadId or customerId was sent
    if (!targetPhone && leadId) {
      const lead = await prisma.lead.findFirst({
        where: { id: leadId, organizationId },
      });
      if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });
      targetPhone = lead.phone;
      resolvedName = resolvedName || lead.contactName;
    }

    if (!targetPhone && customerId) {
      const customer = await prisma.customer.findFirst({
        where: { id: customerId, organizationId },
      });
      if (!customer) return res.status(404).json({ success: false, message: "Customer not found" });
      targetPhone = customer.phone;
      resolvedName = resolvedName || customer.customerName;
    }

    if (!targetPhone) {
      return res.status(400).json({
        success: false,
        message: "Phone number is missing for this contact.",
      });
    }

    let result;
    let loggedBody = message;

    if (mode === "template") {
      if (!templateName) {
        return res.status(400).json({
          success: false,
          message: "Template name is required in template mode",
        });
      }
      const components =
        templateParams.length > 0
          ? [
              {
                type: "body",
                parameters: templateParams.map((p) => ({
                  type: "text",
                  text: String(p ?? ""),
                })),
              },
            ]
          : [];

      result = await sendTemplateMessage({
        organizationId,
        to: targetPhone,
        templateName,
        languageCode,
        components,
      });
      loggedBody = `[Template: ${templateName}] ${templateParams.join(" | ")}`;
    } else {
      if (!message || !message.trim()) {
        return res.status(400).json({
          success: false,
          message: "Message text is required",
        });
      }
      result = await sendTextMessage({
        organizationId,
        to: targetPhone,
        text: message.trim(),
      });
    }

    const log = await prisma.whatsAppLog.create({
      data: {
        organizationId,
        wamid: result.wamid,
        direction: "OUTBOUND",
        recipientPhone: result.recipient,
        recipientName: resolvedName || null,
        messageType: mode,
        messageBody: loggedBody,
        templateName: mode === "template" ? templateName : null,
        leadId,
        customerId,
        opportunityId,
        sentByUserId: userId,
        status: "sent",
      },
    });

    return res.status(200).json({
      success: true,
      message: "WhatsApp message sent successfully",
      data: log,
    });
  } catch (err) {
    console.error("Send WhatsApp Message Error:", err);

    await prisma.whatsAppLog
      .create({
        data: {
          organizationId,
          direction: "OUTBOUND",
          recipientPhone: normalizeWhatsAppPhone(targetPhone) || "unknown",
          recipientName: resolvedName || null,
          messageType: mode,
          messageBody: message || null,
          leadId,
          customerId,
          opportunityId,
          sentByUserId: userId,
          status: "failed",
          errorMessage: err.message,
        },
      })
      .catch(() => {});

    return res.status(500).json({
      success: false,
      message: err.message || "Failed to send WhatsApp message",
    });
  }
};

// ==================================================
// 3. SEND QUOTATION PDF ON WHATSAPP
// ==================================================

exports.sendQuotationOnWhatsApp = async (req, res) => {
  const organizationId = req.organizationId;
  const quotationId = req.params.id;
  const userId = req.user?.id || null;

  const {
    phoneOverride,
    customCaption,
    useTemplate = false,
    templateName = "crm_quotation_pdf",
    languageCode = "en_US",
  } = req.body || {};

  let pdfPath = null;

  try {
    const quotation = await prisma.quotation.findFirst({
      where: { id: quotationId, organizationId },
      include: { items: true },
    });

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: "Quotation not found",
      });
    }

    const targetPhone = phoneOverride || quotation.customerPhoneSnapshot;
    if (!targetPhone) {
      return res.status(400).json({
        success: false,
        message: "Customer phone number is missing on this quotation.",
      });
    }

    // 1. Generate PDF using existing pdfService
    pdfPath = await generateQuotationPDF(quotation);
    const pdfFilename = `Quotation-${quotation.quotationNumber}.pdf`;

    // 2. Upload PDF to WhatsApp Cloud Media API
    const mediaId = await uploadMedia({
      organizationId,
      filePath: pdfPath,
      mimeType: "application/pdf",
      filename: pdfFilename,
    });

    const formattedTotal = `${quotation.currency || "INR"} ${Number(
      quotation.total || 0
    ).toLocaleString()}`;
    const validTill = quotation.expirationDate
      ? new Date(quotation.expirationDate).toDateString()
      : "-";

    const defaultCaption =
      customCaption?.trim() ||
      `Hello ${quotation.customerNameSnapshot},\n\nPlease find attached Quotation *${quotation.quotationNumber}* for *${formattedTotal}* (Valid till: ${validTill}).\n\nRegards,\n${quotation.salesperson || "CRM 360 Team"}`;

    // 3. Send either Template w/ PDF Header OR direct Document message
    let result;
    if (useTemplate) {
      result = await sendQuotationTemplateWithMedia({
        organizationId,
        to: targetPhone,
        templateName,
        languageCode,
        mediaId,
        filename: pdfFilename,
        bodyParams: [
          quotation.customerNameSnapshot,
          quotation.quotationNumber,
          formattedTotal,
          validTill,
        ],
      });
    } else {
      result = await sendDocumentMessage({
        organizationId,
        to: targetPhone,
        mediaId,
        filename: pdfFilename,
        caption: defaultCaption,
      });
    }

    // 4. Mark quotation as Sent if it was Draft
    if (quotation.status === "Draft") {
      await prisma.quotation.update({
        where: { id: quotation.id },
        data: { status: "Sent" },
      });
      await deletePatternCache(`crm:quotations:${organizationId}:*`);
    }

    // 5. Log WhatsApp delivery
    const log = await prisma.whatsAppLog.create({
      data: {
        organizationId,
        wamid: result.wamid,
        direction: "OUTBOUND",
        recipientPhone: result.recipient,
        recipientName: quotation.customerNameSnapshot,
        messageType: useTemplate ? "template" : "document",
        messageBody: defaultCaption,
        templateName: useTemplate ? templateName : null,
        mediaId,
        fileName: pdfFilename,
        quotationId: quotation.id,
        customerId: quotation.customerId || null,
        opportunityId: quotation.opportunityId || null,
        sentByUserId: userId,
        status: "sent",
      },
    });

    return res.status(200).json({
      success: true,
      message: `Quotation ${quotation.quotationNumber} sent on WhatsApp.`,
      data: log,
    });
  } catch (err) {
    console.error("Send Quotation WhatsApp Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to send quotation on WhatsApp",
    });
  } finally {
    // Cleanup temporary generated PDF file
    if (pdfPath && fs.existsSync(pdfPath)) {
      fs.unlinkSync(pdfPath);
    }
  }
};

exports.getWhatsAppTemplates = async (req, res) => {
  try {
    const templates = await listApprovedTemplates(req.organizationId);
    return res.status(200).json({ success: true, templates });
  } catch (err) {
    console.error("Get WhatsApp Templates Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to fetch approved WhatsApp templates",
    });
  }
};

// ==================================================
// 4. GET MESSAGE HISTORY LOGS
// ==================================================

exports.getWhatsAppLogs = async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const { leadId, customerId, quotationId, phone } = req.query;

    const where = { organizationId };
    if (leadId) where.leadId = String(leadId);
    if (customerId) where.customerId = String(customerId);
    if (quotationId) where.quotationId = String(quotationId);
    if (phone) where.recipientPhone = normalizeWhatsAppPhone(phone);

    const logs = await prisma.whatsAppLog.findMany({
      where,
      orderBy: { sentAt: "desc" },
      take: 100,
    });

    return res.status(200).json({ success: true, logs });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch WhatsApp logs",
    });
  }
};

// ==================================================
// 5. META WEBHOOK VERIFY (GET) & EVENTS (POST)
// ==================================================

exports.verifyWebhook = async (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  const expectedToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

  if (mode === "subscribe" && token && token === expectedToken) {
    console.log("WhatsApp Webhook Verified Successfully");
    return res.status(200).send(challenge);
  }

  return res.sendStatus(403);
};

exports.handleWebhook = async (req, res) => {
  try {
    // Verify Meta X-Hub-Signature-256 using WHATSAPP_APP_SECRET
    const signature = req.headers["x-hub-signature-256"];
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    if (appSecret && !verifyWebhookSignature(req.rawBody, signature, appSecret)) {
      console.warn("Invalid WhatsApp Webhook Signature");
      return res.sendStatus(403);
    }

    const body = req.body;
    if (body?.object !== "whatsapp_business_account") {
      return res.sendStatus(404);
    }

    // Respond 200 immediately as required by Meta (or process fast async)
    for (const entry of body.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        const phoneNumberId = value.metadata?.phone_number_id;

        // 1. Update delivery statuses (sent -> delivered -> read -> failed)
        for (const statusObj of value.statuses || []) {
          const wamid = statusObj.id;
          const status = statusObj.status; // sent | delivered | read | failed
          const errMsg = statusObj.errors?.[0]?.message || null;

          if (wamid) {
            await prisma.whatsAppLog
              .updateMany({
                where: { wamid },
                data: {
                  status,
                  ...(errMsg ? { errorMessage: errMsg } : {}),
                },
              })
              .catch(() => {});
          }
        }

        // 2. Save incoming messages from Leads / Customers
        for (const msg of value.messages || []) {
          const fromPhone = msg.from; // e.g., "919876543210"
          const contactName = value.contacts?.[0]?.profile?.name || null;
          const textBody =
            msg.text?.body ||
            msg.button?.text ||
            `[${msg.type || "media"} message received]`;

          // Find which organization owns this phoneNumberId (fallback orgA)
          const integration = phoneNumberId
            ? await prisma.whatsAppIntegration.findFirst({
                where: { phoneNumberId },
              })
            : null;
          const organizationId = integration?.organizationId || "orgA";

          // Try matching last 10 digits to a Lead or Customer
          const last10 = fromPhone.slice(-10);
          const matchedLead = await prisma.lead.findFirst({
            where: {
              organizationId,
              phone: { contains: last10 },
            },
          });
          const matchedCustomer = !matchedLead
            ? await prisma.customer.findFirst({
                where: {
                  organizationId,
                  phone: { contains: last10 },
                },
              })
            : null;

          await prisma.whatsAppLog
            .create({
              data: {
                organizationId,
                wamid: msg.id,
                direction: "INBOUND",
                recipientPhone: fromPhone,
                recipientName: contactName,
                messageType: msg.type || "text",
                messageBody: textBody,
                leadId: matchedLead?.id || null,
                customerId: matchedCustomer?.id || null,
                status: "received",
              },
            })
            .catch(() => {});
        }
      }
    }

    return res.sendStatus(200);
  } catch (err) {
    console.error("WhatsApp Webhook Error:", err);
    return res.sendStatus(200); // Always return 200 to prevent Meta retry storms
  }
};
// ==================================================
// 6. DAILY CRM ACTIVITY REMINDERS (MANUAL + CRON)
// ==================================================

// Authenticated CRM users can trigger their own today's reminder (SuperAdmin/Admin can pass scope="all")
exports.triggerDailyReminders = async (req, res) => {
  try {
    const role = String(req.user?.role || "").toUpperCase().replace(/[\s_]+/g, "_");
    const scope = req.body?.scope === "all" && (role === "SUPER_ADMIN" || role === "ADMIN")
      ? "all"
      : "self";

    const result = await sendDailyActivityReminders({
      organizationId: req.organizationId,
      onlyUserId: scope === "self" ? req.user.id : null,
      force: Boolean(req.body?.force ?? true),
    });

    return res.status(200).json({
      success: true,
      message: `Processed ${result.totalUsersChecked} user(s): ${result.sentCount} sent, ${result.skippedCount} skipped, ${result.failedCount} failed.`,
      result,
    });
  } catch (err) {
    console.error("Trigger Daily Reminders Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to send daily WhatsApp reminders",
    });
  }
};

// Public Render Cron endpoint protected by x-cron-secret header
exports.runDailyRemindersCron = async (req, res) => {
  try {
    const expectedSecret = process.env.CRON_SECRET;
    const providedSecret = req.headers["x-cron-secret"] || req.query.secret;

    if (!expectedSecret || providedSecret !== expectedSecret) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized cron trigger",
      });
    }

    const result = await sendDailyActivityReminders({
      organizationId: req.body?.organizationId || req.query?.organizationId || null,
      force: Boolean(req.body?.force || false),
    });

    return res.status(200).json({
      success: true,
      result,
    });
  } catch (err) {
    console.error("Cron Daily Reminders Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};