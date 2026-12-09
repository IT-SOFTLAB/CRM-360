const { PrismaClient } = require("@prisma/client");


const prisma = new PrismaClient();
const { getCache, setCache, deletePatternCache } = require("../config/redisCache")
const {
  validatePhone,
  validateLinkedIn
} = require("../utils/contactValidation");

/*
GET ALL
*/
const invalidateOpportunityCache = async (organizationId) => {
  if (!organizationId) return;
  // Invalidate opportunities caches
  await deletePatternCache(`crm:opportunities:${organizationId}:*`);
  // Invalidate bootstrap caches
  await deletePatternCache(`crm:bootstrap:${organizationId}:*`);
  // Invalidate lead list caches (since opportunity edits sync to leads)
  await deletePatternCache(`crm:leads:${organizationId}:*`);
  // Invalidate dashboard caches (since pipeline value/stages/winRate change)
  await deletePatternCache(`crm:dashboard:${organizationId}:*`);
  // Invalidate customer caches (since 'Won' opportunities create customers)
  await deletePatternCache(`crm:customers:${organizationId}:*`);
};

exports.getAllOpportunities = async (req, res) => {
    try {
        const user = req.user;
        const userRole = (user.role || '').toUpperCase().replace(/[\s_]+/g, '_');
        const organizationId = req.organizationId;
        const userId = user.id;

        const cacheKey = `crm:opportunities:${organizationId}:${userRole}:${userId}`;

        // 1. Check Redis Cache First
        const cachedData = await getCache(cacheKey);
        if (cachedData) {
            console.log(`Opportunities cache HIT: ${cacheKey}`);
            return res.status(200).json(cachedData);
        }

        console.log(`Opportunities cache MISS: ${cacheKey}`);

        let whereClause = { organizationId };
        if (userRole === 'USER') {
            whereClause = {
                organizationId,
                OR: [
                    { assignedSalespersonId: user.id },
                    { assignedSalesperson: user.name }
                ]
            };
        }

        const opportunities = await prisma.opportunity.findMany({
            where: whereClause,
            orderBy: {
                createdAt: "desc"
            }
        });

        // 2. Store in Redis Cache (TTL = 5 minutes / 300 seconds)
        await setCache(cacheKey, opportunities, 300);

        return res.status(200).json(opportunities);

    } catch (err) {
        console.error("getAllOpportunities error:", err);
        res.status(500).json({
            message: "Server Error"
        });
    }
};

/*
GET ONE
*/

exports.getOpportunity = async (req, res) => {

    try {

        const { id } = req.params;

        const opportunity = await prisma.opportunity.findFirst({

            where: {
                id,
                organizationId: req.organizationId
            }

        });

        if (!opportunity) {

            return res.status(404).json({
                message: "Opportunity Not Found"
            });

        }

        res.json(opportunity);

    }

    catch (err) {

        console.log(err);

        res.status(500).json({
            message: "Server Error"
        });

    }

};

exports.createOpportunity = async (req, res) => {

    try {

        const {
            leadId,
            customerName,
            company,
            email,
            phone,
            dealValue,
            currency,
            assignedSalesperson,
            expectedClosing,
            linkedinId

        } = req.body;

// Validate phone number if provided
if (phone && !validatePhone(phone)) {
  return res.status(400).json({
    success: false,
    message: "Phone number must be a valid 10-digit Indian mobile number."
  });
}

// Validate LinkedIn profile if provided
if (linkedinId && !validateLinkedIn(linkedinId)) {
  return res.status(400).json({
    success: false,
    message: "Please enter a valid LinkedIn profile URL."
  });
}

        const opportunity = await prisma.opportunity.create({

            data: {

                leadId,

                customerName,

                company,

                email,

                phone,

                linkedinId,

                dealValue: Number(dealValue),

                currency: (currency || "INR").trim() || "INR",

                assignedSalesperson,

                expectedClosing: expectedClosing
                    ? new Date(expectedClosing)
                    : null,

                organizationId: req.organizationId

            }

        });
       await invalidateOpportunityCache(req.organizationId);
        res.status(201).json(opportunity);

    }

    catch (err) {

        console.log(err);
        res.status(500).json({

            message: "Server Error"

        });

    }

};
exports.updateOpportunity = async (req, res) => {
  try {

    const { id } = req.params;
// Validate phone number if included in the update
if (
  req.body.phone !== undefined &&
  req.body.phone !== null &&
  req.body.phone !== "" &&
  !validatePhone(req.body.phone)
) {
  return res.status(400).json({
    success: false,
    message: "Phone number must be a valid 10-digit Indian mobile number."
  });
}

// Validate LinkedIn profile if included in the update
if (
  req.body.linkedinId &&
  !validateLinkedIn(req.body.linkedinId)
) {
  return res.status(400).json({
    success: false,
    message: "Please enter a valid LinkedIn profile URL."
  });
}

    const oppUpdateData = { ...req.body };
    delete oppUpdateData.category;
    delete oppUpdateData.serviceType;

    const existing = await prisma.opportunity.findFirst({ where: { id, organizationId: req.organizationId } });
    if (!existing) return res.status(404).json({ message: "Opportunity Not Found" });

    if (oppUpdateData.stageId) {
      const targetStage = await prisma.pipelineStage.findFirst({
        where: { id: oppUpdateData.stageId, organizationId: req.organizationId }
      });
      if (targetStage) {
        oppUpdateData.stageId = targetStage.id;
        oppUpdateData.stage = targetStage.name;
      }
    }

    const updatedOpportunity = await prisma.opportunity.update({
      where: { id },
      data: oppUpdateData
    });

    const leadId = updatedOpportunity.leadId;

    // Also update associated lead and customer if salesperson changes
    if (req.body.assignedSalesperson !== undefined || req.body.assignedSalespersonId !== undefined) {
      if (leadId) {
        await prisma.lead.updateMany({
          where: { id: leadId, organizationId: req.organizationId },
          data: {
            assignedUser: req.body.assignedSalesperson,
            assignedUserId: req.body.assignedSalespersonId
          }
        });
      }
      await prisma.customer.updateMany({
        where: { opportunityId: id, organizationId: req.organizationId },
        data: {
          assignedSalesperson: req.body.assignedSalesperson,
          assignedSalespersonId: req.body.assignedSalespersonId
        }
      });
    }

    // Also update associated lead's status if stage changes
    if (oppUpdateData.stage !== undefined) {
      if (leadId) {
        await prisma.lead.updateMany({
          where: { id: leadId, organizationId: req.organizationId },
          data: {
            status: updatedOpportunity.stage
          }
        });
      }
    }

    // Also update associated lead details if key fields change
    if (leadId) {
      const leadUpdateData = {};
      if (req.body.customerName !== undefined) leadUpdateData.contactName = req.body.customerName;
      if (req.body.company !== undefined) leadUpdateData.company = req.body.company;
      if (req.body.email !== undefined) leadUpdateData.email = req.body.email;
      if (req.body.phone !== undefined) leadUpdateData.phone = req.body.phone;
      if (req.body.linkedinId !== undefined) leadUpdateData.linkedinId = req.body.linkedinId;
      if (req.body.dealValue !== undefined) leadUpdateData.dealValue = req.body.dealValue ? Number(req.body.dealValue) : 0;
      if (req.body.currency !== undefined) leadUpdateData.currency = (req.body.currency || "INR").trim() || "INR";
      if (req.body.category !== undefined) leadUpdateData.category = req.body.category;
      if (req.body.serviceType !== undefined) leadUpdateData.serviceType = req.body.serviceType;
      
      if (Object.keys(leadUpdateData).length > 0) {
        await prisma.lead.updateMany({
          where: { id: leadId, organizationId: req.organizationId },
          data: leadUpdateData
        }).catch(err => console.log("Associated lead update failed:", err.message));
      }
    }

    // Create customer when moved to Won
    if (updatedOpportunity.stage === "Won") {

      const existingCustomer = await prisma.customer.findFirst({
        where: {
          opportunityId: id,
          organizationId: req.organizationId
        }
      });

      if (!existingCustomer) {

        await prisma.customer.create({
          data: {
            opportunityId: updatedOpportunity.id,
            customerName: updatedOpportunity.customerName,
            company: updatedOpportunity.company,
            email: updatedOpportunity.email,
            phone: updatedOpportunity.phone,
            assignedSalesperson: updatedOpportunity.assignedSalesperson,
            dealValue: updatedOpportunity.dealValue,
            currency: updatedOpportunity.currency || "INR",
            organizationId: req.organizationId
          }
        });

      }
    }


    await invalidateOpportunityCache(req.organizationId);
    res.json(updatedOpportunity);

  } catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Server Error"
    });

  }
};
exports.deleteOpportunity = async (req, res) => {
  try {
    const { id } = req.params;

    const opp = await prisma.opportunity.findFirst({
      where: { id, organizationId: req.organizationId }
    });
    if (!opp) return res.status(404).json({ message: "Not found" });

    if (opp && opp.leadId) {
      await prisma.lead.deleteMany({
        where: { id: opp.leadId, organizationId: req.organizationId }
      }).catch(err => console.warn("Associated lead deletion failed:", err.message));
    }

    await prisma.opportunity.delete({
      where: { id }
    });


await invalidateOpportunityCache(req.organizationId);
    res.json({
      success: true,
      message: "Deleted Successfully"
    });
  } catch (err) {
    console.log(err);
    res.status(500).json({
      message: "Server Error"
    });
  }
};

exports.convertLeadToOpportunity = async (req, res) => {
  try {
    const { leadId } = req.params;
    const { dealValue, currency, salesperson } = req.body;

    // Find Lead
    const lead = await prisma.lead.findFirst({
      where: {
        id: leadId,
        organizationId: req.organizationId
      },
    });

    if (!lead) {
      return res.status(404).json({
        message: "Lead not found",
      });
    }

    // Validate existing lead contact details before conversion
if (lead.phone && !validatePhone(lead.phone)) {
  return res.status(400).json({
    success: false,
    message: "Cannot convert lead: phone number must be a valid 10-digit Indian mobile number."
  });
}

if (lead.linkedinId && !validateLinkedIn(lead.linkedinId)) {
  return res.status(400).json({
    success: false,
    message: "Cannot convert lead: please correct the LinkedIn profile URL."
  });
}

    // Check if already converted
    const existing = await prisma.opportunity.findFirst({
      where: {
        leadId,
        organizationId: req.organizationId
      },
    });

    if (existing) {
      return res.status(400).json({
        message: "Lead already converted",
      });
    }

    const opportunity = await prisma.opportunity.create({
      data: {
        leadId: lead.id,
        customerName: lead.contactName,
        company: lead.company,
        email: lead.email,
        phone: lead.phone,
        linkedinId: lead.linkedinId,
        dealValue: Number(dealValue),
        currency: (currency || lead.currency || "INR").trim() || "INR",
        assignedSalesperson:
          salesperson ||
          lead.assignedUser ||
          "Unassigned",
        assignedSalespersonId: lead.assignedUserId || null,
        stage: "New",
        priority: 0,
        tags: [],
        expectedClosing: new Date(
          Date.now() + 30 * 24 * 60 * 60 * 1000
        ),
        organizationId: req.organizationId
      },
    });

    // Update Lead Status
    await prisma.lead.updateMany({
      where: {
        id: lead.id,
        organizationId: req.organizationId
      },
      data: {
        status: "Converted",
      },
    });


  await invalidateOpportunityCache(req.organizationId);
    res.status(201).json({
      message: "Lead converted successfully",
      opportunity,
    });
  } catch (err) {
    console.log(err);

    res.status(500).json({
      message: "Server Error",
    });
  }
};

exports.bulkDeleteOpportunities = async (req, res) => {
  try {
    const { ids } = req.body;

    if (!ids || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No opportunities selected",
      });
    }

    // 1. Find the opportunities first to get their leadIds
    const opps = await prisma.opportunity.findMany({
      where: {
        id: {
          in: ids,
        },
        organizationId: req.organizationId
      },
      select: {
        id: true,
        leadId: true,
      },
    });

    const leadIds = opps.map(o => o.leadId).filter(Boolean);

    // 2. Delete the associated leads in Prisma
    if (leadIds.length > 0) {
      await prisma.lead.deleteMany({
        where: {
          id: {
            in: leadIds,
          },
          organizationId: req.organizationId
        },
      }).catch(err => console.warn("Prisma associated leads bulk delete failed:", err.message));
    }

    // 3. Delete the opportunities in Prisma
    await prisma.opportunity.deleteMany({
      where: {
        id: {
          in: ids,
        },
        organizationId: req.organizationId
      },
    });
await invalidateOpportunityCache(req.organizationId);
    res.json({
      success: true,
      message: "Deleted successfully",
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
};


exports.bulkAssignOpportunities = async (req, res) => {
  try {
    const { ids, assignedSalesperson, assignedSalespersonId } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No opportunities selected",
      });
    }

    const organizationId = req.organizationId;
    const adminName = req.user?.name || "Admin";

    // 1. Verify the assigned employee
    let employee = null;

    if (assignedSalespersonId) {
      employee = await prisma.user.findFirst({
        where: {
          id: assignedSalespersonId,
          organizationId,
        },
        select: {
          id: true,
          name: true,
        },
      });
    } else if (assignedSalesperson) {
      employee = await prisma.user.findFirst({
        where: {
          name: {
            equals: assignedSalesperson,
            mode: "insensitive",
          },
          organizationId,
        },
        select: {
          id: true,
          name: true,
        },
      });
    }

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Assigned employee not found in this organization.",
      });
    }

    const finalAssignedUserId = employee.id;
    const finalAssignedUser = employee.name;

    // 2. Get selected opportunities before updating
    const opps = await prisma.opportunity.findMany({
      where: {
        id: { in: ids },
        organizationId,
      },
      select: {
        id: true,
        leadId: true,
        assignedSalespersonId: true,
      },
    });

    const leadIds = [
      ...new Set(opps.map(o => o.leadId).filter(Boolean))
    ];

    // 3. Identify leads newly assigned to this employee
  // Get actual lead assignment details before updating
const existingLeads = leadIds.length > 0
  ? await prisma.lead.findMany({
      where: {
        id: { in: leadIds },
        organizationId
      },
      select: {
        id: true,
        assignedUserId: true
      }
    })
  : [];

const newlyAssignedLeadIds = existingLeads
  .filter(lead => lead.assignedUserId !== finalAssignedUserId)
  .map(lead => lead.id);

console.log("Newly assigned lead count:", newlyAssignedLeadIds.length);
console.log("Target employee:", finalAssignedUser);
console.log("Admin:", adminName);

    // 4. Update opportunities
    const updated = await prisma.opportunity.updateMany({
      where: {
        id: { in: ids },
        organizationId,
      },
      data: {
        assignedSalesperson: finalAssignedUser,
        assignedSalespersonId: finalAssignedUserId,
      },
    });

    // 5. Update associated leads
    if (leadIds.length > 0) {
      await prisma.lead.updateMany({
        where: {
          id: { in: leadIds },
          organizationId,
        },
        data: {
          assignedUser: finalAssignedUser,
          assignedUserId: finalAssignedUserId,
        },
      });
    }

    // 6. Update associated customers
    await prisma.customer.updateMany({
      where: {
        opportunityId: { in: ids },
        organizationId,
      },
      data: {
        assignedSalesperson: finalAssignedUser,
        assignedSalespersonId: finalAssignedUserId,
      },
    });

// 7. Create notification for assigned employee
if (
  finalAssignedUserId !== req.user.id &&
  newlyAssignedLeadIds.length > 0
) {
  console.log("Creating lead assignment notification...");

  try {
    const notification = await prisma.notification.create({
      data: {
        userId: finalAssignedUserId,
        title: "New Leads Assigned",
        message: `You have been assigned ${newlyAssignedLeadIds.length} new leads by Admin ${adminName}.`,
        read: false
      }
    });

    console.log("NOTIFICATION CREATED SUCCESSFULLY:", notification);

  } catch (notificationError) {
    console.error("NOTIFICATION CREATION FAILED:", notificationError);
  }
} else {
  console.log("Notification skipped:", {
    sameUser: finalAssignedUserId === req.user.id,
    newlyAssignedCount: newlyAssignedLeadIds.length
  });
}

    // 8. Invalidate caches
    await invalidateOpportunityCache(organizationId);

    res.status(200).json({
      success: true,
      message: `Successfully assigned ${ids.length} opportunities`,
      updatedCount: updated.count,
      notificationCount: newlyAssignedLeadIds.length,
    });

  } catch (error) {
    console.error("Bulk assign opportunities error:", error);

    res.status(500).json({
      success: false,
      message: "Server Error",
    });
  }
};
