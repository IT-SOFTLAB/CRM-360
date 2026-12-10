const prisma = require("../config/prisma");
const { getGraphClient, getOutlookTokens } = require("../services/graphService");
const emailTrackingService = require("../services/emailTrackingService");
const { TRANSPARENT_PIXEL_BUFFER } = require("../utils/emailTrackingUtils");

function isAdminLike(user) {
  const role = String(user?.role || "").toUpperCase().replace(/[\s_]+/g, "_");
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

/**
 * Public: GET /api/email/track/:trackingId
 */
exports.trackOpen = async (req, res) => {
  try {
    const { trackingId } = req.params;
    const result = await emailTrackingService.recordOpenEvent(trackingId, req);

    if (!result.valid) {
      return res.status(404).json({
        success: false,
        message: result.reason || "Invalid tracking token",
      });
    }

    res.setHeader("Content-Type", "image/gif");
    res.setHeader("Content-Length", TRANSPARENT_PIXEL_BUFFER.length);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    return res.status(200).send(TRANSPARENT_PIXEL_BUFFER);
  } catch (err) {
    console.error("Email open tracking error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to process open tracking event",
    });
  }
};

/**
 * Public: GET /api/email/click/:trackingToken
 */
exports.trackClick = async (req, res) => {
  try {
    const { trackingToken } = req.params;
    const result = await emailTrackingService.recordClickEvent(trackingToken, req);

    if (!result.valid) {
      const statusCode = result.unsafe ? 400 : 404;
      return res.status(statusCode).json({
        success: false,
        message: result.reason || "Invalid link tracking token",
      });
    }

    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    return res.redirect(302, result.redirectUrl);
  } catch (err) {
    console.error("Email click tracking error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to process link click event",
    });
  }
};

/**
 * Authenticated: GET /api/org/:organizationId/emails/logs/:id/tracking
 */
exports.getTrackingDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const organizationId = req.organizationId;

    const where = { id, organizationId };
    if (!isAdminLike(req.user)) {
      where.sentByUserId = req.user.id;
    }

    const log = await prisma.emailLog.findFirst({
      where,
      include: {
        tracking: {
          include: {
            openEvents: { orderBy: { openedAt: "asc" } },
            links: {
              orderBy: { createdAt: "asc" },
              include: {
                clickEvents: { orderBy: { clickedAt: "asc" } },
              },
            },
          },
        },
      },
    });

    if (!log) {
      return res.status(404).json({
        success: false,
        message: "Email log not found",
      });
    }

    const senderUser =
      log.sentByUserId && log.sentByUserId !== "System"
        ? await prisma.user.findUnique({
            where: { id: log.sentByUserId },
            select: { id: true, name: true, email: true },
          })
        : null;

    return res.json({
      success: true,
      details: emailTrackingService.formatTrackingDetails(log, senderUser),
    });
  } catch (err) {
    console.error("Get tracking details error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load email tracking details",
    });
  }
};

/**
 * Authenticated: GET /api/org/:organizationId/emails/timeline
 * Query params: leadId | opportunityId | customerId | email
 */
exports.getEmailTimeline = async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const { leadId, opportunityId, customerId, email } = req.query;

    if (!leadId && !opportunityId && !customerId && !email) {
      return res.status(400).json({
        success: false,
        message: "Provide leadId, opportunityId, customerId, or email.",
      });
    }

    const matchFilters = [];
    if (leadId) matchFilters.push({ leadId: String(leadId) });
    if (opportunityId) matchFilters.push({ opportunityId: String(opportunityId) });
    if (customerId) matchFilters.push({ customerId: String(customerId) });
    if (email) {
      matchFilters.push({
        recipientEmail: { equals: String(email).trim(), mode: "insensitive" },
      });
    }

    const where = {
      organizationId,
      OR: matchFilters,
      ...(isAdminLike(req.user) ? {} : { sentByUserId: req.user.id }),
    };

    const logs = await prisma.emailLog.findMany({
      where,
      orderBy: { sentAt: "asc" },
      include: {
        tracking: {
          include: {
            openEvents: { orderBy: { openedAt: "asc" } },
            links: {
              orderBy: { createdAt: "asc" },
              include: {
                clickEvents: { orderBy: { clickedAt: "asc" } },
              },
            },
          },
        },
      },
    });

    const events = emailTrackingService.buildTimelineEventsFromLogs(logs);

    return res.json({
      success: true,
      emailCount: logs.length,
      events,
    });
  } catch (err) {
    console.error("Get email timeline error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load email activity timeline",
    });
  }
};

/**
 * Authenticated: POST /api/org/:organizationId/emails/sync-bounces
 */
exports.syncBounces = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      return res.status(400).json({
        success: false,
        message: "Outlook account is not connected.",
      });
    }

    const client = getGraphClient(outlookTokens.accessToken);
    const result = await emailTrackingService.syncConfirmedBouncesFromInbox({
      graphClient: client,
      organizationId: req.organizationId,
    });

    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error("Sync email bounces error:", err);
    return res.status(500).json({
      success: false,
      message: err.message || "Failed to sync bounce reports",
    });
  }
};