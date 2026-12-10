const {
    getGraphClient,
    getOutlookTokens
} = require("../services/graphService");
const prisma = require("../config/prisma");
const emailTrackingService = require("../services/emailTrackingService");
const { parseRecipientList } = require("../utils/emailTrackingUtils");


const logOutgoingEmail = async (logData) => {
  try {
    // 1. Save to Prisma
    await prisma.emailLog.create({
      data: {
        organizationId: logData.organizationId,
        id: 'elog_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        recipientEmail: logData.recipientEmail,
        subject: logData.subject,
        leadId: logData.leadId || null,
        opportunityId: logData.opportunityId || null,
        sentByUserId: logData.sentByUserId,
        status: logData.status,
        errorMessage: logData.errorMessage || null,
        attachments: logData.attachments || null,
        emailBody: logData.emailBody,
        sentAt: new Date(),
        updatedAt: new Date()
      }
    });
  } catch (err) {
    console.error("Failed to save email log to Prisma:", err);
  }


};

async function getFolderMessages(req, folderName) {
  const outlookTokens = await getOutlookTokens(req);
  if (!outlookTokens?.accessToken) {
    return [];
  }
  const client = getGraphClient(outlookTokens.accessToken);

    const mails = await client
        .api(`/me/mailFolders/${folderName}/messages`)
        .top(30)
        .orderby("receivedDateTime DESC")
        .get();

   const conversations = {};

mails.value.forEach((mail) => {

    const id = mail.conversationId;

    if (
        !conversations[id] ||
        new Date(mail.receivedDateTime) >
        new Date(conversations[id].date)
    ) {

        conversations[id] = {

            id: mail.id,

            conversationId: mail.conversationId,

            sender:
                mail.from?.emailAddress?.address || "",

            recipient: "",

            subject:
                mail.subject || "(No Subject)",

            body:
                mail.bodyPreview || "",

            folder: folderName,

            date:
                mail.receivedDateTime,

            read:
                mail.isRead

        };

    }

});

return Object.values(conversations);
}


exports.getInbox = async (req, res) => {
    try {
       const emails = await getFolderMessages(req, "Inbox");
        res.json(emails);
    } catch (err) {
        console.error(err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

exports.getSent = async (req, res) => {
    try {
      const emails = await getFolderMessages(req, "SentItems");
        res.json(emails);
    } catch (err) {
        console.error(err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

exports.getDrafts = async (req, res) => {
    try {
      const emails = await getFolderMessages(req, "Drafts");
        res.json(emails);
    } catch (err) {
        console.error(err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

exports.getTrash = async (req, res) => {
    try {
      const emails = await getFolderMessages(req, "DeletedItems");
        res.json(emails);
    } catch (err) {
        console.error(err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

exports.getFolders = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    const folders = await client
      .api("/me/mailFolders")
      .get();

    res.json(folders.value);
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};


exports.markRead = async (req, res) => {
    try {
        const outlookTokens = await getOutlookTokens(req);
        if (!outlookTokens?.accessToken) {
            throw new Error("Outlook account is not connected.");
        }
        const client = getGraphClient(outlookTokens.accessToken);

        await client
            .api(`/me/messages/${req.params.id}`)
            .patch({
                isRead: true
            });

        res.json({
            success: true
        });

    } catch (err) {

        console.error(err);

        res.status(500).json({
            success: false,
            message: err.message
        });

    }

};

exports.sendMail = async (req, res) => {
  const uploadedFiles = req.files || [];
  const graphAttachments = uploadedFiles.map((file) => ({
    "@odata.type": "#microsoft.graph.fileAttachment",
    name: file.originalname,
    contentType: file.mimetype,
    contentBytes: file.buffer.toString("base64"),
  }));

  const recipientEmail = String(req.body.to || "").trim();
  const ccList = parseRecipientList(req.body.cc);
  const bccList = parseRecipientList(req.body.bcc);
  const subject = req.body.subject || "(No Subject)";
  const body = req.body.body || "";
  const attachments = JSON.stringify(
    uploadedFiles.map((file) => ({
      name: file.originalname,
      size: file.size,
      type: file.mimetype,
    }))
  );
  const userId = req.user?.id || "System";

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const isValidEmail = emailRegex.test(recipientEmail);

  const leadId = req.body.leadId || null;
  const opportunityId = req.body.opportunityId || null;
  const customerId = req.body.customerId || null;

  if (!isValidEmail) {
    await emailTrackingService.logInvalidEmail({
      organizationId: req.organizationId,
      recipientEmail,
      subject,
      rawBody: body,
      sentByUserId: userId,
      leadId,
      opportunityId,
      customerId,
      attachments,
      errorMessage: "Recipient email address is invalid.",
    });

    return res.status(400).json({
      success: false,
      message: "Recipient email address is invalid.",
    });
  }

  try {
    const prepared = await emailTrackingService.prepareTrackedOutgoingEmail({
      req,
      organizationId: req.organizationId,
      recipientEmail,
      subject,
      rawBody: body,
      sentByUserId: userId,
      leadId,
      opportunityId,
      customerId,
      ccEmails: ccList.length > 0 ? ccList.join(", ") : null,
      bccEmails: bccList.length > 0 ? bccList.join(", ") : null,
      attachments,
      source: "email_client",
    });

    let status = "Sent";
    let errorMessage = null;

    const outlookTokens = await getOutlookTokens(req);
    if (outlookTokens?.accessToken) {
      try {
        const client = getGraphClient(outlookTokens.accessToken);
        await client.api("/me/sendMail").post({
          message: {
            subject,
            body: {
              contentType: "HTML",
              content: prepared.trackedHtmlBody,
            },
            toRecipients: [{ emailAddress: { address: recipientEmail } }],
            ...(ccList.length > 0
              ? { ccRecipients: ccList.map((address) => ({ emailAddress: { address } })) }
              : {}),
            ...(bccList.length > 0
              ? { bccRecipients: bccList.map((address) => ({ emailAddress: { address } })) }
              : {}),
            attachments: graphAttachments,
          },
          saveToSentItems: true,
        });
      } catch (graphErr) {
        console.error("Microsoft Graph send failed, marking as Failed:", graphErr);
        status = "Failed";
        errorMessage = graphErr.message;
        await emailTrackingService.markSendFailed(prepared.emailLog.id, errorMessage);
      }
    } else {
      console.log("Outlook not connected. Simulating email send (mock).");
      status = "Sent";
    }

    if (status === "Failed") {
      return res.status(500).json({
        success: false,
        message: errorMessage,
        emailLogId: prepared.emailLog.id,
      });
    }

    return res.json({
      success: true,
      emailLogId: prepared.emailLog.id,
      trackingToken: prepared.trackingToken,
      trackedLinksCount: prepared.trackedLinksCount,
    });
  } catch (err) {
    console.error("Send Mail Error:", err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};

exports.deleteMail = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    // Move the message to Deleted Items
    await client
      .api(`/me/messages/${req.params.id}/move`)
      .post({
        destinationId: "deleteditems"
      });

    res.json({
      success: true
    });

  } catch (err) {
    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message,
      error: err.response?.body || err
    });
  }
};

exports.markUnread = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    await client
      .api(`/me/messages/${req.params.id}`)
      .patch({
        isRead: false
      });

    res.json({
      success: true
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });

  }
};

exports.restoreMail = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    await client
      .api(`/me/messages/${req.params.id}/move`)
      .post({
        destinationId: "Inbox"
      });

    res.json({
      success: true
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });

  }
};

exports.permanentDelete = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    await client
      .api(`/me/messages/${req.params.id}`)
      .delete();

    res.json({
      success: true
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });

  }
};

exports.getEmailById = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    const mail = await client
      .api(`/me/messages/${req.params.id}`)
      .expand("attachments")
      .get();

    res.json({
      id: mail.id,
      subject: mail.subject,
      sender: mail.from?.emailAddress?.address,
      recipients:
        mail.toRecipients?.map(r => r.emailAddress.address) || [],
      cc:
        mail.ccRecipients?.map(r => r.emailAddress.address) || [],
      bcc:
        mail.bccRecipients?.map(r => r.emailAddress.address) || [],
      body: mail.body?.content,
      bodyType: mail.body?.contentType,
      attachments: mail.attachments || [],
      isRead: mail.isRead,
      receivedDateTime: mail.receivedDateTime,
      conversationId: mail.conversationId
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });

  }
};

exports.replyMail = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    await client
      .api(`/me/messages/${req.params.id}/reply`)
      .post({
        message: {
          body: {
            contentType: "HTML",
            content: req.body.message
          }
        }
      });

    res.json({
      success: true
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });

  }
};

exports.replyAllMail = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    await client
      .api(`/me/messages/${req.params.id}/replyAll`)
      .post({
        message: {
          body: {
            contentType: "HTML",
            content: req.body.message
          }
        }
      });

    res.json({
      success: true
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });

  }
};

exports.forwardMail = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    await client
      .api(`/me/messages/${req.params.id}/forward`)
      .post({
        comment: req.body.comment,

        toRecipients: [
          {
            emailAddress: {
              address: req.body.to
            }
          }
        ]
      });

    res.json({
      success: true
    });

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });

  }
};

exports.searchEmails = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    const keyword = req.query.q;

    const mails = await client
      .api("/me/messages")
      .search(`"${keyword}"`)
      .top(30)
      .get();

    const emails = mails.value.map(mail => ({
      id: mail.id,
      sender: mail.from?.emailAddress?.address || "",
      recipient: "",
      subject: mail.subject || "(No Subject)",
      body: mail.bodyPreview || "",
      folder: "Search",
      date: mail.receivedDateTime,
      read: mail.isRead,
      replied: false,
      bounced: false,
      threadId: mail.conversationId,
      history: []
    }));

    res.json(emails);

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success:false,
      message:err.message
    });

  }
};

exports.getAttachments = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    const attachments = await client
      .api(`/me/messages/${req.params.id}/attachments`)
      .get();

    res.json(attachments.value);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

exports.downloadAttachment = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    const attachment = await client
      .api(`/me/messages/${req.params.messageId}/attachments/${req.params.attachmentId}`)
      .get();

    res.json(attachment);
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

exports.getConversation = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    const result = await client
      .api("/me/messages")
      .top(100)
      .select("id,subject,bodyPreview,conversationId,receivedDateTime,from,toRecipients,isRead")
      .get();

    const conversation = result.value.filter(
      mail => mail.conversationId === req.params.id
    );

res.json(

conversation.map(mail => ({

id: mail.id,

sender:
mail.from?.emailAddress?.address,

recipients:
mail.toRecipients?.map(
r => r.emailAddress.address
) || [],

subject: mail.subject,

body:
mail.body?.content ||
mail.bodyPreview,

receivedDateTime:
mail.receivedDateTime,

isRead:
mail.isRead

}))

);

  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });

  }
};

exports.getProfile = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    const profile = await client.api("/me").get();
    res.json(profile);
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

exports.getConnectionStatus = async (req, res) => {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
        return res.json({
            connected: false
        });
    }

    res.json({
        connected: true,
        email: outlookTokens.email
    });
};

exports.createDraft = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    const draft = await client
      .api("/me/messages")
      .post({
        subject: req.body.subject,
        body: {
          contentType: "HTML",
          content: req.body.body
        },
        toRecipients: req.body.to
          ? [{
              emailAddress: {
                address: req.body.to
              }
            }]
          : [],
        ccRecipients: req.body.cc
          ? [{
              emailAddress: {
                address: req.body.cc
              }
            }]
          : [],
        bccRecipients: req.body.bcc
          ? [{
              emailAddress: {
                address: req.body.bcc
              }
            }]
          : []
      });

    res.json(draft);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

exports.updateDraft = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    const draft = await client
      .api(`/me/messages/${req.params.id}`)
      .patch({
        subject: req.body.subject,
        body: {
          contentType: "HTML",
          content: req.body.body
        }
      });

    res.json(draft);
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

exports.sendDraft = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      throw new Error("Outlook account is not connected.");
    }
    const client = getGraphClient(outlookTokens.accessToken);

    await client
      .api(`/me/messages/${req.params.id}/send`)
      .post({});

    res.json({
      success: true
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
};

exports.getEmailLogs = async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const role = String(req.user?.role || "").toUpperCase().replace(/[\s_]+/g, "_");
    const isAdminLike = role === "ADMIN" || role === "SUPER_ADMIN";

    const where = {
      organizationId,
      ...(isAdminLike ? {} : { sentByUserId: req.user.id }),
    };

    const logs = await prisma.emailLog.findMany({
      where,
      orderBy: { sentAt: "desc" },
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

    const senderIds = [
      ...new Set(logs.map((l) => l.sentByUserId).filter((id) => id && id !== "System")),
    ];
    const users =
      senderIds.length > 0
        ? await prisma.user.findMany({
            where: { id: { in: senderIds } },
            select: { id: true, name: true, email: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    const formattedLogs = logs.map((log) => {
      const sender = userMap.get(log.sentByUserId) || null;
      const details = emailTrackingService.formatTrackingDetails(log, sender);
      return {
        ...log,
        status: details.status,
        statusCode: details.statusCode,
        sentByName: details.sentByName,
        openCount: details.openTracking.openCount,
        firstOpenedAt: details.openTracking.firstOpenedAt,
        lastOpenedAt: details.openTracking.lastOpenedAt,
        totalClickCount: details.clickTracking.totalClickCount,
        totalClickedLinks: details.clickTracking.totalClickedLinks,
        firstClickedAt: details.clickTracking.firstClickedAt,
        lastClickedAt: details.clickTracking.lastClickedAt,
        trackingDetails: details,
      };
    });

    return res.json(formattedLogs);
  } catch (err) {
    console.error("Prisma logs fetch failed:", err);
    return res.status(500).json({ message: "Failed to load email logs" });
  }
};

exports.sendBulkMail = async (req, res) => {
  const uploadedFiles = req.files || [];
  const { opportunityIds, cc, bcc, subject, body } = req.body;
  const userId = req.user?.id || "System";
  const ccList = parseRecipientList(cc);
  const bccList = parseRecipientList(bcc);

  let parsedOpportunityIds = [];
  if (Array.isArray(opportunityIds)) {
    parsedOpportunityIds = opportunityIds;
  } else if (typeof opportunityIds === "string") {
    const trimmed = opportunityIds.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) parsedOpportunityIds = parsed;
      } catch {
        parsedOpportunityIds = [];
      }
    } else if (trimmed) {
      parsedOpportunityIds = [trimmed];
    }
  }
  parsedOpportunityIds = parsedOpportunityIds
    .map((id) => String(id || "").trim())
    .filter(Boolean);

  if (parsedOpportunityIds.length === 0) {
    return res.status(400).json({
      success: false,
      message: "No opportunities selected.",
    });
  }

  if (!subject || !body) {
    return res.status(400).json({
      success: false,
      message: "Subject and body are required.",
    });
  }

  try {
    const opportunities = await prisma.opportunity.findMany({
      where: {
        id: { in: parsedOpportunityIds },
        organizationId: req.organizationId,
      },
      select: {
        id: true,
        leadId: true,
        email: true,
        customerName: true,
      },
    });
    const validOpportunities = opportunities.filter((o) => o.email);
    if (validOpportunities.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid email addresses found.",
      });
    }

    const outlookTokens = await getOutlookTokens(req);
    if (!outlookTokens?.accessToken) {
      return res.status(400).json({
        success: false,
        message: "Outlook account is not connected.",
      });
    }

    const client = getGraphClient(outlookTokens.accessToken);
    const graphAttachments = uploadedFiles.map((file) => ({
      "@odata.type": "#microsoft.graph.fileAttachment",
      name: file.originalname,
      contentType: file.mimetype,
      contentBytes: file.buffer.toString("base64"),
    }));
    const attachmentsMeta = JSON.stringify(
      uploadedFiles.map((f) => ({
        name: f.originalname,
        size: f.size,
        type: f.mimetype,
      }))
    );

    let sentCount = 0;
    let failedCount = 0;

    // Send individually so every recipient receives a unique tracking pixel & unique link tokens
    for (const opp of validOpportunities) {
      const prepared = await emailTrackingService.prepareTrackedOutgoingEmail({
        req,
        organizationId: req.organizationId,
        recipientEmail: opp.email,
        recipientName: opp.customerName,
        subject,
        rawBody: body,
        sentByUserId: userId,
        leadId: opp.leadId || null,
        opportunityId: opp.id,
        ccEmails: ccList.length > 0 ? ccList.join(", ") : null,
        bccEmails: bccList.length > 0 ? bccList.join(", ") : null,
        attachments: attachmentsMeta,
        source: "bulk_email",
      });

      try {
        await client.api("/me/sendMail").post({
          message: {
            subject,
            body: {
              contentType: "HTML",
              content: prepared.trackedHtmlBody,
            },
            toRecipients: [{ emailAddress: { address: opp.email } }],
            ...(ccList.length > 0
              ? { ccRecipients: ccList.map((address) => ({ emailAddress: { address } })) }
              : {}),
            ...(bccList.length > 0
              ? { bccRecipients: bccList.map((address) => ({ emailAddress: { address } })) }
              : {}),
            attachments: graphAttachments,
          },
          saveToSentItems: true,
        });
        sentCount += 1;
      } catch (graphErr) {
        failedCount += 1;
        await emailTrackingService.markSendFailed(prepared.emailLog.id, graphErr.message);
      }
    }

    return res.json({
      success: sentCount > 0,
      totalSent: sentCount,
      failedCount,
      message: `Email sent to ${sentCount} recipient(s)${failedCount ? `, ${failedCount} failed` : ""}.`,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: err.message,
    });
  }
};