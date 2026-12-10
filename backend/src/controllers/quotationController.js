const { PrismaClient } = require("@prisma/client");
const { getGraphClient, getOutlookTokens } = require("../services/graphService");
const prisma = new PrismaClient();
const fs = require("fs");
const path = require("path");
const { generateQuotationPDF } = require("../services/pdfService");
const { getCache, setCache, deletePatternCache } = require("../config/redisCache");
const emailTrackingService = require("../services/emailTrackingService");

const invalidateQuotationCache = async (organizationId) => {
  if (!organizationId) return;
  await deletePatternCache(`crm:quotations:${organizationId}:*`);
};

exports.createQuotation = async (req, res) => {
  try {
    const {
      quotationNumber,
      opportunityId,
      customerId,
      customerNameSnapshot,
      customerCompanyNameSnapshot,
      customerEmailSnapshot,
      customerPhoneSnapshot,
      salesperson,
      quotationDate,
      expirationDate,
      paymentTerms,
      currency,
      notes,
      subtotal,
      tax,
      total,
      items,
      customerGstinSnapshot,
      billingAddressSnapshot,
      shippingAddressSnapshot,
      discountPercent,
      cgst,
      sgst,
      igst,
      shippingCharge,
      otherCharges,
      roundOff,
      termsConditions,
      internalNotes
    } = req.body;

const quotationItems = await Promise.all(
  (items || []).map(async (item) => {

    const product = await prisma.product.findFirst({
      where: {
        id: item.productId,
        organizationId: req.organizationId,
        status: "Active"
      }
    });

    if (!product) {
      throw new Error("Product not found or inactive");
    }

    return {
      productId: product.id,
      product: product.name,
      description: item.description || "",
      quantity: Number(item.quantity || 1),
      unitPrice: product.price,
      tax: Number(item.tax || 0),
      discount: Number(item.discount || 0),
      subtotal: Number(item.subtotal || 0)
    };
  })
);

   const quotation = await prisma.quotation.create({
  data: {
    quotationNumber,
    opportunityId,
    customerId,
    customerNameSnapshot,
    customerCompanyNameSnapshot,
    customerEmailSnapshot,
    customerPhoneSnapshot,
    salesperson,
    quotationDate: new Date(quotationDate),
    expirationDate: new Date(expirationDate),
    paymentTerms,
    currency,
    notes,

    subtotal: Number(subtotal || 0),
    tax: Number(tax || 0),
    total: Number(total || 0),

    status: "Draft",

    customerGstinSnapshot,
    billingAddressSnapshot,
    shippingAddressSnapshot,

    discountPercent: Number(discountPercent || 0),

    cgst: Number(cgst || 0),
    sgst: Number(sgst || 0),
    igst: Number(igst || 0),

    shippingCharge: Number(shippingCharge || 0),
    otherCharges: Number(otherCharges || 0),
    roundOff: Number(roundOff || 0),

    termsConditions,
    internalNotes,

    organizationId: req.organizationId,

    items: {
      create: quotationItems
    }
  },

  include: {
    items: true
  }
});

    await invalidateQuotationCache(req.organizationId);
    res.status(201).json(quotation);
  } catch (err) {
  console.error("Create Quotation Error:", err);

  res.status(500).json({
    message: "Failed to create quotation",
    error: err.message,
    code: err.code || null,
    meta: err.meta || null
  });
}
};



exports.getAllQuotations = async (req, res) => {
  try {
    const user = req.user;
    const userRole = (user.role || '').toUpperCase().replace(/[\s_]+/g, '_');
    const organizationId = req.organizationId;
    const userId = user.id;

    const cacheKey = `crm:quotations:${organizationId}:${userRole}:${userId}`;

    // 1. Check Redis Cache First
    const cachedData = await getCache(cacheKey);
    if (cachedData) {
      console.log(`Quotations cache HIT: ${cacheKey}`);
      return res.status(200).json(cachedData);
    }

    console.log(`Quotations cache MISS: ${cacheKey}`);

    let whereClause = { organizationId };
    if (userRole === 'USER') {
      whereClause = { organizationId, salesperson: user.name };
    }

    const quotations = await prisma.quotation.findMany({
      where: whereClause,
      include: {
        items: true
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    // 2. Store in Redis Cache (TTL = 5 minutes / 300 seconds)
    await setCache(cacheKey, quotations, 300);

    return res.status(200).json(quotations);

  } catch (err) {
    console.error("getAllQuotations error:", err);
    res.status(500).json({
      message: "Error"
    });
  }
};


exports.getQuotation = async (req, res) => {

  try {

    const quotation = await prisma.quotation.findFirst({

      where: {

        id: req.params.id,
        organizationId: req.organizationId

      },

      include: {

        items: true

      }

    });

    if (!quotation) {
      return res.status(404).json({ message: "Quotation not found" });
    }

    res.json(quotation);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message: "Error"

    });

  }

};


exports.updateQuotation = async (req, res) => {
  try {
    const existing = await prisma.quotation.findFirst({ where: { id: req.params.id, organizationId: req.organizationId } });
    if (!existing) return res.status(404).json({ message: "Quotation not found" });

    const {
      customerNameSnapshot,
      customerCompanyNameSnapshot,
      opportunityId,
      customerEmailSnapshot,
      customerPhoneSnapshot,
      salesperson,
      quotationDate,
      expirationDate,
      paymentTerms,
      currency,
      subtotal,
      tax,
      total,
      notes,
      items,
      customerGstinSnapshot,
      billingAddressSnapshot,
      shippingAddressSnapshot,
      discountPercent,
      cgst,
      sgst,
      igst,
      shippingCharge,
      otherCharges,
      roundOff,
      termsConditions,
      internalNotes
    } = req.body;

    const updatedQuotation = await prisma.quotation.update({
      where: {
        id: req.params.id
      },
      data: {
        customerNameSnapshot,
        customerCompanyNameSnapshot,
        opportunityId,
        customerEmailSnapshot,
        customerPhoneSnapshot,
        salesperson,
        quotationDate: new Date(quotationDate),
        expirationDate: new Date(expirationDate),
        paymentTerms,
        currency,
        subtotal: Number(subtotal || 0),
        tax: Number(tax || 0),
        total: Number(total || 0),
        notes,
        customerGstinSnapshot,
        billingAddressSnapshot,
        shippingAddressSnapshot,
        discountPercent: Number(discountPercent || 0),
        cgst: Number(cgst || 0),
        sgst: Number(sgst || 0),
        igst: Number(igst || 0),
        shippingCharge: Number(shippingCharge || 0),
        otherCharges: Number(otherCharges || 0),
        roundOff: Number(roundOff || 0),
        termsConditions,
        internalNotes
      }
    });

    // Update quotation items
    if (items) {
      await prisma.quotationItem.deleteMany({
        where: {
          quotationId: req.params.id,
        },
      });

      await prisma.quotationItem.createMany({
        data: items.map((item) => ({
          quotationId: req.params.id,
          product: item.product || "",
          description: item.description || "",
          quantity: Number(item.quantity || item.qty || 1),
          unitPrice: Number(item.unitPrice || item.price || 0),
          tax: Number(item.tax || 0),
          discount: Number(item.discount || 0),
          subtotal: Number(item.subtotal || 0)
        })),
      });
    }

    const quotation = await prisma.quotation.findUnique({
      where: {
        id: req.params.id,
      },
      include: {
        items: true,
      },
    });
   
    await invalidateQuotationCache(req.organizationId);
    res.json(quotation);
  } catch (err) {
    console.error("Update Quotation Error:", err);
    res.status(500).json({
      message: "Update Failed",
      error: err.message
    });
  }
};

exports.deleteQuotation = async (req, res) => {

  try {

    const existing = await prisma.quotation.findFirst({ where: { id: req.params.id, organizationId: req.organizationId } });
    if (!existing) return res.status(404).json({ message: "Quotation not found" });

    await prisma.quotation.delete({

      where: {

        id: req.params.id

      }

    });

    await invalidateQuotationCache(req.organizationId);
    res.json({

      message: "Deleted"

    });

  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message: "Delete Failed"

    });

  }

};



exports.changeQuotationStatus = async (req, res) => {

  try {

    const existing = await prisma.quotation.findFirst({ where: { id: req.params.id, organizationId: req.organizationId } });
    if (!existing) return res.status(404).json({ message: "Quotation not found" });

    const quotation = await prisma.quotation.update({

      where: {

        id: req.params.id

      },

      data: {

        status: req.body.status

      }

    });

    await invalidateQuotationCache(req.organizationId);
    res.json(quotation);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message: "Status Update Failed"

    });

  }

};

// ============================
// Get Opportunity Quotations
// ============================

exports.getOpportunityQuotations = async (req, res) => {

  try {

    const quotations = await prisma.quotation.findMany({

      where: {

        opportunityId: req.params.id,
        organizationId: req.organizationId

      },

      include: {

        items: true

      }

    });

    res.json(quotations);

  }

  catch (err) {

    console.log(err);

    res.status(500).json({

      message: "Error"

    });

  }

};



exports.sendQuotationByOutlook = async (req, res) => {
  try {
    const outlookTokens = await getOutlookTokens(req);

    if (!outlookTokens?.accessToken) {
      return res.status(401).json({
        success: false,
        message: "Outlook is not connected."
      });
    }

    const quotation = await prisma.quotation.findFirst({
      where: {
        id: req.params.id,
        organizationId: req.organizationId
      },
      include: {
        items: true
      }
    });

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: "Quotation not found"
      });
    }

    const client = getGraphClient(outlookTokens.accessToken);

const attachments = [];
const pdfPath = await generateQuotationPDF(quotation);

const file = fs.readFileSync(pdfPath);

attachments.push({
  "@odata.type": "#microsoft.graph.fileAttachment",
  name: `Quotation-${quotation.quotationNumber}.pdf`,
  contentBytes: file.toString("base64"),
});
const html = `
<div style="font-family:Arial,sans-serif;font-size:15px;color:#333">

<h2 style="color:#2563eb">
Quotation ${quotation.quotationNumber}
</h2>

<p>Dear ${quotation.customerNameSnapshot},</p>

<p>
Thank you for your interest in our services.
Please find the quotation attached with this email.
</p>

<table cellpadding="8" cellspacing="0" border="1" style="border-collapse:collapse">

<tr>
<td><b>Quotation Number</b></td>
<td>${quotation.quotationNumber}</td>
</tr>

<tr>
<td><b>Total Amount</b></td>
<td>${quotation.currency} ${quotation.total}</td>
</tr>

<tr>
<td><b>Valid Till</b></td>
<td>${quotation.expirationDate.toDateString()}</td>
</tr>

</table>

<br>

<p>
If you have any questions, simply reply to this email.
</p>

<br>

<p>
Regards,<br>
CRM 360 Team
</p>

</div>
`;

     const subject = `Quotation ${quotation.quotationNumber}`;
    const prepared = await emailTrackingService.prepareTrackedOutgoingEmail({
      req,
      organizationId: req.organizationId,
      recipientEmail: quotation.customerEmailSnapshot,
      recipientName: quotation.customerNameSnapshot,
      subject,
      rawBody: html,
      sentByUserId: req.user?.id || "System",
      opportunityId: quotation.opportunityId || null,
      customerId: quotation.customerId || null,
      attachments: JSON.stringify([{ name: `Quotation-${quotation.quotationNumber}.pdf` }]),
      source: "quotation",
    });

    try {
      await client.api("/me/sendMail").post({
        message: {
          subject,
          body: {
            contentType: "HTML",
            content: prepared.trackedHtmlBody,
          },
          toRecipients: [
            {
              emailAddress: {
                address: quotation.customerEmailSnapshot,
              },
            },
          ],
          attachments,
        },
        saveToSentItems: true,
      });
    } catch (graphErr) {
      await emailTrackingService.markSendFailed(prepared.emailLog.id, graphErr.message);
      throw graphErr;
    }

    if (fs.existsSync(pdfPath)) {
      fs.unlinkSync(pdfPath);
    }

    await prisma.quotation.update({
      where: {
        id: quotation.id,
      },
      data: {
        status: "Sent",
      },
    });

    res.json({
      success: true,
      emailLogId: prepared.emailLog.id,
      message: "Quotation sent successfully.",
    });
  } catch (err) {

    console.error(err);

    res.status(500).json({
      success: false,
      message: err.message
    });

  }
};

