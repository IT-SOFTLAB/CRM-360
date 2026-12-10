const prisma = require("../config/prisma");
const {
  generateTrackingToken,
  isValidTrackingToken,
  getBackendBaseUrl,
  isSafeHttpUrl,
  ensureHtmlBody,
  rewriteLinksInHtml,
  appendTrackingPixel,
  hashClientIp,
  detectOpenProxy,
  detectClickScanner,
} = require("../utils/emailTrackingUtils");

const STATUS_LABELS = {
  FAILED: "Failed",
  BOUNCED: "Bounced",
  INVALID: "Invalid",
  OPENED_CLICKED: "Opened + Clicked",
  CLICKED: "Clicked",
  OPENED: "Opened",
  SENT: "Sent",
};

/**
 * Deterministic email status calculation following strict priority:
 * 1. Failed or confirmed Bounced (or Invalid pre-send)
 * 2. Opened + Clicked
 * 3. Clicked
 * 4. Opened
 * 5. Sent
 */
function calculateEmailStatus({
  baseStatus = "Sent",
  bouncedAt = null,
  openCount = 0,
  totalClickCount = 0,
}) {
  const normalizedBase = String(baseStatus || "").trim().toLowerCase();

  if (normalizedBase === "failed") {
    return { code: "FAILED", label: STATUS_LABELS.FAILED };
  }
  if (normalizedBase === "bounced" || Boolean(bouncedAt)) {
    return { code: "BOUNCED", label: STATUS_LABELS.BOUNCED };
  }
  if (normalizedBase === "invalid") {
    return { code: "INVALID", label: STATUS_LABELS.INVALID };
  }
  if (openCount > 0 && totalClickCount > 0) {
    return { code: "OPENED_CLICKED", label: STATUS_LABELS.OPENED_CLICKED };
  }
  if (totalClickCount > 0) {
    return { code: "CLICKED", label: STATUS_LABELS.CLICKED };
  }
  if (openCount > 0) {
    return { code: "OPENED", label: STATUS_LABELS.OPENED };
  }
  return { code: "SENT", label: STATUS_LABELS.SENT };
}

class EmailTrackingService {
  /**
   * Resolves Lead, Opportunity, and Customer IDs for an outgoing email within the organization.
   */
  async resolveRelatedEntities({ organizationId, recipientEmail, leadId = null, opportunityId = null, customerId = null }) {
    let resolvedLeadId = leadId || null;
    let resolvedOpportunityId = opportunityId || null;
    let resolvedCustomerId = customerId || null;
    let resolvedRecipientName = null;

    if (!organizationId || !recipientEmail) {
      return {
        leadId: resolvedLeadId,
        opportunityId: resolvedOpportunityId,
        customerId: resolvedCustomerId,
        recipientName: resolvedRecipientName,
      };
    }

    const [leadObj, oppObj, customerObj] = await Promise.all([
      resolvedLeadId
        ? prisma.lead.findFirst({ where: { id: resolvedLeadId, organizationId } })
        : prisma.lead.findFirst({
            where: { email: { equals: recipientEmail, mode: "insensitive" }, organizationId },
          }),
      resolvedOpportunityId
        ? prisma.opportunity.findFirst({ where: { id: resolvedOpportunityId, organizationId } })
        : prisma.opportunity.findFirst({
            where: { email: { equals: recipientEmail, mode: "insensitive" }, organizationId },
          }),
      resolvedCustomerId
        ? prisma.customer.findFirst({ where: { id: resolvedCustomerId, organizationId } })
        : prisma.customer.findFirst({
            where: { email: { equals: recipientEmail, mode: "insensitive" }, organizationId },
          }),
    ]);

    if (leadObj) {
      resolvedLeadId = leadObj.id;
      resolvedRecipientName = resolvedRecipientName || leadObj.contactName;
    }
    if (oppObj) {
      resolvedOpportunityId = oppObj.id;
      resolvedLeadId = resolvedLeadId || oppObj.leadId || null;
      resolvedRecipientName = resolvedRecipientName || oppObj.customerName;
    }
    if (customerObj) {
      resolvedCustomerId = customerObj.id;
      resolvedOpportunityId = resolvedOpportunityId || customerObj.opportunityId || null;
      resolvedRecipientName = resolvedRecipientName || customerObj.customerName;
    }

    return {
      leadId: resolvedLeadId,
      opportunityId: resolvedOpportunityId,
      customerId: resolvedCustomerId,
      recipientName: resolvedRecipientName,
    };
  }

  /**
   * Creates EmailLog + EmailTracking + EmailLinkTracking records BEFORE sending via Graph API,
   * and returns the modified HTML containing rewritten links and the 1x1 tracking pixel.
   * Note: EmailLog.emailBody intentionally stores the clean HTML so CRM log previews never trigger false opens.
   */
  async prepareTrackedOutgoingEmail({
    req,
    organizationId,
    recipientEmail,
    recipientName = null,
    subject,
    rawBody,
    sentByUserId,
    leadId = null,
    opportunityId = null,
    customerId = null,
    ccEmails = null,
    bccEmails = null,
    attachments = null,
    source = "email_client",
  }) {
    const baseUrl = getBackendBaseUrl(req);
    const cleanHtmlBody = ensureHtmlBody(rawBody);
    const trackingToken = generateTrackingToken(24);
    const emailLogId = `elog_${Date.now()}_${generateTrackingToken(6)}`;

    const { rewrittenHtml, trackedLinks } = rewriteLinksInHtml(
      cleanHtmlBody,
      baseUrl,
      () => generateTrackingToken(24)
    );

    const pixelUrl = `${baseUrl}/api/email/track/${trackingToken}`;
    const trackedHtmlBody = appendTrackingPixel(rewrittenHtml, pixelUrl);

    const entities = await this.resolveRelatedEntities({
      organizationId,
      recipientEmail,
      leadId,
      opportunityId,
      customerId,
    });

    const createdLog = await prisma.$transaction(async (tx) => {
      const log = await tx.emailLog.create({
        data: {
          id: emailLogId,
          organizationId,
          recipientEmail,
          recipientName: recipientName || entities.recipientName || null,
          subject: subject || "(No Subject)",
          leadId: entities.leadId,
          opportunityId: entities.opportunityId,
          customerId: entities.customerId,
          sentByUserId: sentByUserId || "System",
          ccEmails: ccEmails || null,
          bccEmails: bccEmails || null,
          source,
          status: "Sent",
          attachments: attachments || null,
          emailBody: cleanHtmlBody,
          sentAt: new Date(),
        },
      });

      const tracking = await tx.emailTracking.create({
        data: {
          emailLogId: log.id,
          organizationId,
          trackingToken,
          recipientEmail,
          computedStatus: "SENT",
        },
      });

      if (trackedLinks.length > 0) {
        await tx.emailLinkTracking.createMany({
          data: trackedLinks.map((lnk) => ({
            emailTrackingId: tracking.id,
            emailLogId: log.id,
            linkToken: lnk.linkToken,
            originalUrl: lnk.originalUrl,
            linkText: lnk.linkText,
          })),
        });
      }

      return log;
    });

    return {
      emailLog: createdLog,
      trackingToken,
      trackedHtmlBody,
      cleanHtmlBody,
      trackedLinksCount: trackedLinks.length,
    };
  }

  /**
   * Marks an outgoing email as Failed if Microsoft Graph sendMail rejects the send request.
   * Never marks as Bounced here (Failed != Bounced).
   */
  async markSendFailed(emailLogId, errorMessage) {
    if (!emailLogId) return null;

    return prisma.$transaction(async (tx) => {
      await tx.emailTracking.updateMany({
        where: { emailLogId },
        data: { computedStatus: "FAILED" },
      });

      return tx.emailLog.update({
        where: { id: emailLogId },
        data: {
          status: "Failed",
          errorMessage: errorMessage || "Microsoft Graph sendMail failed",
        },
      });
    });
  }

  /**
   * Marks an email as Bounced ONLY upon a confirmed bounce / NDR signal.
   */
  async markEmailBounced(emailLogId, bounceReason) {
    if (!emailLogId) return null;
    const now = new Date();

    return prisma.$transaction(async (tx) => {
      await tx.emailTracking.updateMany({
        where: { emailLogId },
        data: { computedStatus: "BOUNCED" },
      });

      return tx.emailLog.update({
        where: { id: emailLogId },
        data: {
          status: "Bounced",
          bounceReason: bounceReason || "Delivery bounce confirmed by mail server",
          bouncedAt: now,
        },
      });
    });
  }

  /**
   * Logs an Invalid recipient email attempt without creating tracking pixels/links.
   */
  async logInvalidEmail({
    organizationId,
    recipientEmail,
    subject,
    rawBody,
    sentByUserId,
    leadId = null,
    opportunityId = null,
    customerId = null,
    attachments = null,
    errorMessage = "Recipient email address is invalid.",
  }) {
    const emailLogId = `elog_${Date.now()}_${generateTrackingToken(6)}`;
    const entities = await this.resolveRelatedEntities({
      organizationId,
      recipientEmail,
      leadId,
      opportunityId,
      customerId,
    });

    return prisma.emailLog.create({
      data: {
        id: emailLogId,
        organizationId,
        recipientEmail: recipientEmail || "",
        recipientName: entities.recipientName || null,
        subject: subject || "(No Subject)",
        leadId: entities.leadId,
        opportunityId: entities.opportunityId,
        customerId: entities.customerId,
        sentByUserId: sentByUserId || "System",
        status: "Invalid",
        errorMessage,
        attachments,
        emailBody: ensureHtmlBody(rawBody),
        sentAt: new Date(),
      },
    });
  }

  /**
   * Records a tracking pixel hit for GET /api/email/track/:trackingId.
   * Deduplicates rapid identical requests within 5 seconds and preserves Failed/Bounced priority.
   */
  async recordOpenEvent(trackingToken, req) {
    if (!isValidTrackingToken(trackingToken)) {
      return { valid: false, reason: "Malformed tracking token" };
    }

    const tracking = await prisma.emailTracking.findUnique({
      where: { trackingToken },
      include: { emailLog: true },
    });

    if (!tracking) {
      return { valid: false, reason: "Tracking token not found" };
    }

    const now = new Date();
    const userAgent = String(req.headers["user-agent"] || "").slice(0, 500) || null;
    const ipHash = hashClientIp(req);
    const { isLikelyProxy, proxyProvider } = detectOpenProxy(userAgent);

    // Deduplicate immediate duplicate image preloads within 5 seconds from same client
    const fiveSecondsAgo = new Date(now.getTime() - 5000);
    const recentDuplicate = await prisma.emailOpenEvent.findFirst({
      where: {
        emailTrackingId: tracking.id,
        ipHash: ipHash || undefined,
        userAgent: userAgent || undefined,
        openedAt: { gte: fiveSecondsAgo },
      },
      orderBy: { openedAt: "desc" },
    });

    if (recentDuplicate) {
      return {
        valid: true,
        deduplicated: true,
        emailLogId: tracking.emailLogId,
      };
    }

    const newOpenCount = tracking.openCount + 1;
    const nextStatus = calculateEmailStatus({
      baseStatus: tracking.emailLog.status,
      bouncedAt: tracking.emailLog.bouncedAt,
      openCount: newOpenCount,
      totalClickCount: tracking.totalClickCount,
    });

    await prisma.$transaction(async (tx) => {
      await tx.emailOpenEvent.create({
        data: {
          emailTrackingId: tracking.id,
          openedAt: now,
          userAgent,
          ipHash,
          isLikelyProxy,
          proxyProvider,
        },
      });

      await tx.emailTracking.update({
        where: { id: tracking.id },
        data: {
          firstOpenedAt: tracking.firstOpenedAt || now,
          lastOpenedAt: now,
          openCount: newOpenCount,
          computedStatus: nextStatus.code,
        },
      });

      // Do not overwrite Failed / Bounced / Invalid
      if (!["Failed", "Bounced", "Invalid"].includes(tracking.emailLog.status)) {
        await tx.emailLog.update({
          where: { id: tracking.emailLogId },
          data: { status: nextStatus.label },
        });
      }
    });

    return {
      valid: true,
      deduplicated: false,
      emailLogId: tracking.emailLogId,
      status: nextStatus.label,
      isLikelyProxy,
      proxyProvider,
    };
  }

  /**
   * Records a link click event for GET /api/email/click/:trackingToken and returns the verified original URL.
   */
  async recordClickEvent(linkToken, req) {
    if (!isValidTrackingToken(linkToken)) {
      return { valid: false, reason: "Malformed link tracking token" };
    }

    const linkRecord = await prisma.emailLinkTracking.findUnique({
      where: { linkToken },
      include: {
        emailTracking: {
          include: { emailLog: true },
        },
      },
    });

    if (!linkRecord) {
      return { valid: false, reason: "Link tracking token not found" };
    }

    // Strict open-redirect protection: validate DB-stored URL protocol & structure before redirecting
    if (!isSafeHttpUrl(linkRecord.originalUrl)) {
      return { valid: false, unsafe: true, reason: "Unsafe destination URL blocked" };
    }

    const now = new Date();
    const userAgent = String(req.headers["user-agent"] || "").slice(0, 500) || null;
    const referrer = String(req.headers["referer"] || "").slice(0, 500) || null;
    const ipHash = hashClientIp(req);
    const isLikelyScanner = detectClickScanner(userAgent);

    const tracking = linkRecord.emailTracking;
    const newLinkClickCount = linkRecord.clickCount + 1;
    const newTotalClickCount = tracking.totalClickCount + 1;

    const nextStatus = calculateEmailStatus({
      baseStatus: tracking.emailLog.status,
      bouncedAt: tracking.emailLog.bouncedAt,
      openCount: tracking.openCount,
      totalClickCount: newTotalClickCount,
    });

    await prisma.$transaction(async (tx) => {
      await tx.emailClickEvent.create({
        data: {
          linkTrackingId: linkRecord.id,
          clickedAt: now,
          userAgent,
          ipHash,
          referrer,
          isLikelyScanner,
        },
      });

      await tx.emailLinkTracking.update({
        where: { id: linkRecord.id },
        data: {
          clickCount: newLinkClickCount,
          firstClickedAt: linkRecord.firstClickedAt || now,
          lastClickedAt: now,
        },
      });

      await tx.emailTracking.update({
        where: { id: tracking.id },
        data: {
          firstClickedAt: tracking.firstClickedAt || now,
          lastClickedAt: now,
          totalClickCount: newTotalClickCount,
          computedStatus: nextStatus.code,
        },
      });

      if (!["Failed", "Bounced", "Invalid"].includes(tracking.emailLog.status)) {
        await tx.emailLog.update({
          where: { id: tracking.emailLogId },
          data: { status: nextStatus.label },
        });
      }
    });

    return {
      valid: true,
      redirectUrl: linkRecord.originalUrl,
      emailLogId: linkRecord.emailLogId,
      status: nextStatus.label,
      isLikelyScanner,
    };
  }

  /**
   * Formats a single EmailLog + EmailTracking + links + open/click events for the CRM details drawer.
   */
  formatTrackingDetails(log, senderUser = null) {
    const tracking = log.tracking;
    const statusInfo = calculateEmailStatus({
      baseStatus: log.status,
      bouncedAt: log.bouncedAt,
      openCount: tracking?.openCount || 0,
      totalClickCount: tracking?.totalClickCount || 0,
    });

    const links = (tracking?.links || []).map((lnk) => ({
      id: lnk.id,
      linkToken: lnk.linkToken,
      linkText: lnk.linkText || lnk.originalUrl,
      originalUrl: lnk.originalUrl,
      clickCount: lnk.clickCount,
      firstClickedAt: lnk.firstClickedAt,
      lastClickedAt: lnk.lastClickedAt,
      clickEvents: (lnk.clickEvents || []).map((ev) => ({
        id: ev.id,
        eventId: ev.eventId,
        clickedAt: ev.clickedAt,
        isLikelyScanner: ev.isLikelyScanner,
      })),
    }));

    const openEvents = (tracking?.openEvents || []).map((ev) => ({
      id: ev.id,
      openedAt: ev.openedAt,
      isLikelyProxy: ev.isLikelyProxy,
      proxyProvider: ev.proxyProvider,
    }));

    // Build chronological timeline for this email
    const timeline = this.buildTimelineEventsFromLogs([log]);

    return {
      id: log.id,
      recipientName: log.recipientName || log.recipientEmail,
      recipientEmail: log.recipientEmail,
      subject: log.subject,
      sentAt: log.sentAt,
      sentByUserId: log.sentByUserId,
      sentByName: senderUser?.name || null,
      status: statusInfo.label,
      statusCode: statusInfo.code,
      errorMessage: log.errorMessage,
      bounceReason: log.bounceReason,
      bouncedAt: log.bouncedAt,
      attachments: log.attachments,
      emailBody: log.emailBody,
      openTracking: {
        isOpened: (tracking?.openCount || 0) > 0,
        firstOpenedAt: tracking?.firstOpenedAt || null,
        lastOpenedAt: tracking?.lastOpenedAt || null,
        openCount: tracking?.openCount || 0,
        events: openEvents,
      },
      clickTracking: {
        totalClickedLinks: links.filter((l) => l.clickCount > 0).length,
        totalClickCount: tracking?.totalClickCount || 0,
        firstClickedAt: tracking?.firstClickedAt || null,
        lastClickedAt: tracking?.lastClickedAt || null,
        links,
      },
      timeline,
    };
  }

  /**
   * Builds chronological timeline events from EmailLog records with tracking relations.
   */
  buildTimelineEventsFromLogs(logs = []) {
    const events = [];

    for (const log of logs) {
      const statusInfo = calculateEmailStatus({
        baseStatus: log.status,
        bouncedAt: log.bouncedAt,
        openCount: log.tracking?.openCount || 0,
        totalClickCount: log.tracking?.totalClickCount || 0,
      });

      if (statusInfo.code === "FAILED") {
        events.push({
          id: `${log.id}_failed`,
          type: "EMAIL_FAILED",
          timestamp: log.sentAt,
          title: `Email failed to "${log.subject}"`,
          description: log.errorMessage || "Microsoft Graph failed to send email.",
          emailLogId: log.id,
        });
        continue;
      }

      if (statusInfo.code === "INVALID") {
        events.push({
          id: `${log.id}_invalid`,
          type: "EMAIL_FAILED",
          timestamp: log.sentAt,
          title: `Invalid recipient for "${log.subject}"`,
          description: log.errorMessage || "Recipient email address is invalid.",
          emailLogId: log.id,
        });
        continue;
      }

      events.push({
        id: `${log.id}_sent`,
        type: "EMAIL_SENT",
        timestamp: log.sentAt,
        title: `Email sent: ${log.subject}`,
        description: `Sent to ${log.recipientEmail}`,
        emailLogId: log.id,
      });

      if (log.bouncedAt) {
        events.push({
          id: `${log.id}_bounced`,
          type: "EMAIL_BOUNCED",
          timestamp: log.bouncedAt,
          title: `Email bounced: ${log.subject}`,
          description: log.bounceReason || "Delivery failure confirmed.",
          emailLogId: log.id,
        });
      }

      for (const openEv of log.tracking?.openEvents || []) {
        events.push({
          id: openEv.id,
          type: "EMAIL_OPENED",
          timestamp: openEv.openedAt,
          title: "Email open detected",
          description: openEv.isLikelyProxy
            ? `Pixel loaded via ${openEv.proxyProvider || "email image proxy"}`
            : `Tracking pixel loaded by ${log.recipientEmail}`,
          isLikelyProxy: openEv.isLikelyProxy,
          proxyProvider: openEv.proxyProvider,
          emailLogId: log.id,
        });
      }

      for (const link of log.tracking?.links || []) {
        for (const clickEv of link.clickEvents || []) {
          const linkLabel = link.linkText || link.originalUrl;
          events.push({
            id: clickEv.id,
            type: "LINK_CLICKED",
            timestamp: clickEv.clickedAt,
            title: `Customer clicked ${linkLabel}`,
            description: link.originalUrl,
            linkText: linkLabel,
            originalUrl: link.originalUrl,
            isLikelyScanner: clickEv.isLikelyScanner,
            emailLogId: log.id,
          });
        }
      }
    }

    return events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }

  /**
   * Checks Outlook Inbox for confirmed NDR / bounce messages and updates matching EmailLogs to Bounced.
   */
  async syncConfirmedBouncesFromInbox({ graphClient, organizationId }) {
    if (!graphClient || !organizationId) return { checked: 0, bounced: 0 };

    const inboxMessages = await graphClient
      .api("/me/mailFolders/Inbox/messages")
      .top(25)
      .orderby("receivedDateTime DESC")
      .select("id,subject,bodyPreview,from,receivedDateTime")
      .get();

    const items = inboxMessages?.value || [];
    let bouncedCount = 0;

    for (const mail of items) {
      const senderAddr = (mail.from?.emailAddress?.address || "").toLowerCase();
      const subj = (mail.subject || "").toLowerCase();
      const preview = mail.bodyPreview || "";

      const isNdrSender =
        senderAddr.includes("postmaster@") ||
        senderAddr.includes("mailer-daemon@") ||
        senderAddr.includes("microsoftexchange");
      const isNdrSubject =
        subj.includes("undeliverable:") ||
        subj.includes("delivery status notification (failure)") ||
        subj.includes("mail delivery failed");

      if (!isNdrSender && !isNdrSubject) continue;

      const emailMatches = preview.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
      const candidateEmails = [...new Set(emailMatches.map((e) => e.toLowerCase()))].filter(
        (e) => !e.includes("postmaster@") && !e.includes("mailer-daemon@")
      );

      if (candidateEmails.length === 0) continue;

      const matchingLogs = await prisma.emailLog.findMany({
        where: {
          organizationId,
          recipientEmail: { in: candidateEmails, mode: "insensitive" },
          status: { in: ["Sent", "Opened", "Clicked", "Opened + Clicked"] },
          sentAt: { lte: new Date(mail.receivedDateTime) },
        },
        orderBy: { sentAt: "desc" },
        take: 5,
      });

      for (const log of matchingLogs) {
        await this.markEmailBounced(log.id, `${mail.subject}: ${preview.slice(0, 200)}`);
        bouncedCount += 1;
      }
    }

    return { checked: items.length, bounced: bouncedCount };
  }
}

module.exports = new EmailTrackingService();
module.exports.calculateEmailStatus = calculateEmailStatus;
module.exports.STATUS_LABELS = STATUS_LABELS;