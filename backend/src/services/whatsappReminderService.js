const prisma = require("../config/prisma");
const {
  normalizeWhatsAppPhone,
  sendTemplateMessage,
  sendTextMessage,
} = require("./whatsappService");

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns today's [start, end] in UTC corresponding to 00:00:00 - 23:59:59.999 IST,
 * plus a readable IST date label (e.g., "10 Dec 2026").
 */
function getTodayIstWindow(referenceDate = new Date()) {
  const istShifted = new Date(referenceDate.getTime() + IST_OFFSET_MS);
  const year = istShifted.getUTCFullYear();
  const month = istShifted.getUTCMonth();
  const day = istShifted.getUTCDate();

  const startUtc = new Date(Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS);
  const endUtc = new Date(Date.UTC(year, month, day, 23, 59, 59, 999) - IST_OFFSET_MS);

  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(referenceDate);

  return { startUtc, endUtc, dateLabel };
}

/**
 * Sanitizes text for Meta template parameters (no raw newlines/tabs or >4 consecutive spaces).
 */
function sanitizeTemplateParam(str) {
  return String(str || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function formatActivityTime(activity) {
  if (activity.time && String(activity.time).trim()) {
    return String(activity.time).trim();
  }
  if (activity.startTime) {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(activity.startTime));
  }
  return "Scheduled";
}

/**
 * Formats all pending activities for a single user into one numbered string:
 * 1) 10:00 AM [Call] Rahul (ABC Corp, 9876543210) - Quotation discussion | 2) ...
 */
function buildNumberedScheduleText(activities, leadMap, oppMap, maxLength = 900) {
  const lines = activities.map((act, idx) => {
    const num = idx + 1;
    const timeStr = formatActivityTime(act);
    const typeStr = act.type || "Task";

    const opp = act.opportunityId ? oppMap.get(act.opportunityId) : null;
    const lead = act.leadId ? leadMap.get(act.leadId) : null;

    const contactName = opp?.customerName || lead?.contactName || "";
    const companyName = opp?.company || lead?.company || "";
    const contactPhone = opp?.phone || lead?.phone || "";

    const personParts = [];
    if (contactName) personParts.push(contactName);
    if (companyName) personParts.push(companyName);
    if (contactPhone) personParts.push(contactPhone);

    const whoStr = personParts.length > 0 ? ` with ${personParts.join(", ")}` : "";
    const topic = sanitizeTemplateParam(act.title || "Activity");
    const desc = sanitizeTemplateParam(act.description || "");
    const detailsStr = desc && desc.toLowerCase() !== topic.toLowerCase()
      ? `${topic} (${desc})`
      : topic;

    return sanitizeTemplateParam(`${num}) ${timeStr} [${typeStr}]${whoStr} - Regarding: ${detailsStr}`);
  });

  // Join without raw newlines so Meta template API never throws #132018
  let combined = "";
  let includedCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const piece = i === 0 ? lines[i] : ` | ${lines[i]}`;
    const remaining = lines.length - (i + 1);
    const reserve = remaining > 0 ? 35 : 0;

    if (combined.length + piece.length + reserve > maxLength) {
      const leftCount = lines.length - includedCount;
      combined += ` | ...and ${leftCount} more in CRM Calendar`;
      break;
    }
    combined += piece;
    includedCount += 1;
  }

  return combined;
}

/**
 * Fetches recipients (Users + SuperAdmins) and sends 1 daily WhatsApp digest per user.
 */
async function sendDailyActivityReminders({
  organizationId = null,
  onlyUserId = null,
  force = false,
} = {}) {
  const { startUtc, endUtc, dateLabel } = getTodayIstWindow(new Date());
  const templateName =
    process.env.WHATSAPP_DAILY_REMINDER_TEMPLATE || "crm_daily_activity_reminder";
  const languageCode =
    process.env.WHATSAPP_DAILY_REMINDER_LANGUAGE || "en";
  const deliveryMode =
    (process.env.WHATSAPP_DAILY_REMINDER_MODE || "template").toLowerCase();

  const orgFilter = organizationId ? { organizationId } : {};

  // 1. Load active Users & SuperAdmins who have WhatsApp reminders enabled and a phone number
  const [users, superAdmins] = await Promise.all([
    prisma.user.findMany({
      where: {
        ...orgFilter,
        ...(onlyUserId ? { id: onlyUserId } : {}),
        status: { not: "Inactive" },
        isLocked: false,
        whatsappDailyReminder: true,
        phone: { not: null },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        organizationId: true,
      },
    }),
    prisma.superAdmin.findMany({
      where: {
        ...orgFilter,
        ...(onlyUserId ? { id: onlyUserId } : {}),
        status: { not: "Inactive" },
        whatsappDailyReminder: true,
        phone: { not: null },
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        organizationId: true,
      },
    }),
  ]);

  const allRecipients = [
    ...users.map((u) => ({ ...u, accountType: "USER" })),
    ...superAdmins.map((sa) => ({ ...sa, role: "SUPER_ADMIN", accountType: "SUPER_ADMIN" })),
  ].filter((u) => normalizeWhatsAppPhone(u.phone));

  if (allRecipients.length === 0) {
    return {
      date: dateLabel,
      totalUsersChecked: 0,
      sentCount: 0,
      skippedCount: 0,
      failedCount: 0,
      details: [],
    };
  }

  // Group recipients by organizationId
  const orgIds = [...new Set(allRecipients.map((r) => r.organizationId))];
  const summary = {
    date: dateLabel,
    totalUsersChecked: allRecipients.length,
    sentCount: 0,
    skippedCount: 0,
    failedCount: 0,
    details: [],
  };

  for (const orgId of orgIds) {
    const orgRecipients = allRecipients.filter((r) => r.organizationId === orgId);

    // 2. Fetch today's incomplete activities in this organization
    const todaysActivities = await prisma.activity.findMany({
      where: {
        organizationId: orgId,
        done: false,
        OR: [
          { date: { gte: startUtc, lte: endUtc } },
          { startTime: { gte: startUtc, lte: endUtc } },
        ],
      },
      orderBy: [{ startTime: "asc" }, { date: "asc" }, { time: "asc" }],
    });

    if (todaysActivities.length === 0) {
      for (const r of orgRecipients) {
        summary.skippedCount += 1;
        summary.details.push({
          userId: r.id,
          name: r.name,
          status: "skipped",
          reason: "No activities scheduled today",
        });
      }
      continue;
    }

    // 3. Batch-load related Leads and Opportunities for contact names & numbers
    const leadIds = [...new Set(todaysActivities.map((a) => a.leadId).filter(Boolean))];
    const oppIds = [...new Set(todaysActivities.map((a) => a.opportunityId).filter(Boolean))];

    const [leads, opportunities] = await Promise.all([
      leadIds.length > 0
        ? prisma.lead.findMany({
            where: { id: { in: leadIds }, organizationId: orgId },
            select: { id: true, contactName: true, company: true, phone: true },
          })
        : [],
      oppIds.length > 0
        ? prisma.opportunity.findMany({
            where: { id: { in: oppIds }, organizationId: orgId },
            select: { id: true, customerName: true, company: true, phone: true },
          })
        : [],
    ]);

    const leadMap = new Map(leads.map((l) => [l.id, l]));
    const oppMap = new Map(opportunities.map((o) => [o.id, o]));

    // 4. Send 1 combined WhatsApp reminder per user
    for (const recipient of orgRecipients) {
      const normalizedPhone = normalizeWhatsAppPhone(recipient.phone);
      const userNameKey = String(recipient.name || "").trim().toLowerCase();

      const userActivities = todaysActivities.filter((act) => {
        const sp = String(act.salesperson || "").trim().toLowerCase();
        return sp && sp === userNameKey;
      });

      if (userActivities.length === 0) {
        summary.skippedCount += 1;
        summary.details.push({
          userId: recipient.id,
          name: recipient.name,
          status: "skipped",
          reason: "No pending activities assigned to this user today",
        });
        continue;
      }

      // Duplicate protection (1 daily reminder per user per IST day unless force=true)
      if (!force) {
        const alreadySent = await prisma.whatsAppLog.findFirst({
          where: {
            organizationId: orgId,
            recipientPhone: normalizedPhone,
            templateName,
            status: { in: ["sent", "delivered", "read"] },
            sentAt: { gte: startUtc },
          },
        });

        if (alreadySent) {
          summary.skippedCount += 1;
          summary.details.push({
            userId: recipient.id,
            name: recipient.name,
            status: "skipped",
            reason: "Daily reminder already sent today",
          });
          continue;
        }
      }

      const numberedList = buildNumberedScheduleText(userActivities, leadMap, oppMap);
      const countStr = String(userActivities.length);
      const userNameParam = sanitizeTemplateParam(recipient.name || "Team Member");

      try {
        let result;
        let loggedBody;

        if (deliveryMode === "text") {
          const readableText = [
            `Good morning ${userNameParam},`,
            `Here are your ${countStr} CRM Calendar activities for ${dateLabel}:`,
            "",
            numberedList.replace(/ \| /g, "\n"),
          ].join("\n");

          result = await sendTextMessage({
            organizationId: orgId,
            to: normalizedPhone,
            text: readableText,
          });
          loggedBody = readableText;
        } else {
          result = await sendTemplateMessage({
            organizationId: orgId,
            to: normalizedPhone,
            templateName,
            languageCode,
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", text: userNameParam },
                  { type: "text", text: dateLabel },
                  { type: "text", text: countStr },
                  { type: "text", text: numberedList },
                ],
              },
            ],
          });
          loggedBody = `[Daily Reminder: ${templateName}] ${userNameParam} | ${dateLabel} | (${countStr}) ${numberedList}`;
        }

        await prisma.whatsAppLog.create({
          data: {
            organizationId: orgId,
            wamid: result.wamid,
            direction: "OUTBOUND",
            recipientPhone: result.recipient,
            recipientName: recipient.name,
            messageType: deliveryMode === "text" ? "text" : "template",
            messageBody: loggedBody,
            templateName: deliveryMode === "text" ? null : templateName,
            sentByUserId: recipient.id,
            status: "sent",
          },
        });

        summary.sentCount += 1;
        summary.details.push({
          userId: recipient.id,
          name: recipient.name,
          phone: result.recipient,
          activitiesCount: userActivities.length,
          status: "sent",
        });
      } catch (err) {
        await prisma.whatsAppLog
          .create({
            data: {
              organizationId: orgId,
              direction: "OUTBOUND",
              recipientPhone: normalizedPhone,
              recipientName: recipient.name,
              messageType: deliveryMode === "text" ? "text" : "template",
              messageBody: `[Daily Reminder Failed] ${numberedList}`,
              templateName: deliveryMode === "text" ? null : templateName,
              sentByUserId: recipient.id,
              status: "failed",
              errorMessage: err.message,
            },
          })
          .catch(() => {});

        summary.failedCount += 1;
        summary.details.push({
          userId: recipient.id,
          name: recipient.name,
          phone: normalizedPhone,
          status: "failed",
          error: err.message,
        });
      }
    }
  }

  return summary;
}

module.exports = {
  sendDailyActivityReminders,
  getTodayIstWindow,
  buildNumberedScheduleText,
};