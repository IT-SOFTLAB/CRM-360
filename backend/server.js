require("dotenv").config();
const { connectRedis } = require("./src/config/redis");
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const cookieParser = require('cookie-parser');
const session = require("express-session");
const fs = require('fs');
const path = require('path');


console.log(process.env.DATABASE_URL);
const app = express();
const PORT = process.env.PORT || 5000;
const { categories, companyBranding, mockEmails } = require("./src/config/staticData");
let activeCategories = [...categories];
let activeServices = ['Service Based', 'Product Based', 'Retainer Based', 'Consulting'];
const leadRoutes = require("./src/routes/leadRoutes.js");
const activityRoutes = require("./src/routes/activityRoutes.js");

const authRoutes = require("./src/routes/authRoutes.js");
const superAdminRoutes = require("./src/routes/superAdminRoutes.js");
console.log(require.resolve("./src/routes/authRoutes.js"));
const emailRoutes = require("./src/routes/emailRoutes.js");
const opportunityRoutes = require("./src/routes/opportunityRoutes.js");
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const customerRoutes = require("./src/routes/customerRoutes.js");
const quotationRoutes = require("./src/routes/quotationRoutes");
const productRoutes = require("./src/routes/productRoutes");
const salesTeamRoutes = require("./src/routes/salesTeamRoutes.js");
const userRoutes = require("./src/routes/userRoutes.js");
const outlookIntegrationRoutes = require(
  "./src/routes/outlookIntegrationRoutes.js"
);
const referralRoutes = require("./src/routes/referral.routes.js");
const pipelineRoutes = require("./src/routes/pipeline.routes.js");
const bootstrapRoutes = require("./src/routes/bootstrapRoutes.js");
const notificationRoutes = require("./src/routes/notificationRoutes.js");
const calendarRoutes = require("./src/routes/calenderRoutes.js");
const savedFilterRoutes = require("./src/routes/savedFilterRoutes.js");
const dashboardRoutes = require("./src/routes/dashboardRoutes.js");
const aiRoutes = require("./src/ai/routes/ai.routes");
const isProduction = process.env.NODE_ENV === "production";
const whatsappRoutes = require("./src/routes/whatsappRoutes.js");
const whatsappWebhookRoutes = require("./src/routes/whatsappWebhookRoutes.js");
const emailTrackingRoutes = require("./src/routes/emailTrackingRoutes.js");
const { getCategories, saveCategories } = require("./src/config/categoryStore");
const { getLeadSources, saveLeadSources } = require("./src/config/leadSourceStore");
const { startDailyWhatsAppReminderJob } = require("./src/jobs/dailyWhatsAppReminderJob");

if (isProduction) {
  app.set("trust proxy", 1);
}

const allowedOrigins = [
  'http://crm360-frontend-lb-979440103.ap-south-1.elb.amazonaws.com',
  process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin) || isProduction) {
      callback(null, true);
    } else {
      callback(null, true);
    }
  },
  credentials: true
}));
app.use(bodyParser.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  }));
app.use((req, res, next) => {
  console.log(req.method, req.originalUrl);
  next();
});
app.use(cookieParser());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "crm360-secret",
    resave: false,
    saveUninitialized: false,

    cookie: {
      maxAge: 7 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? "none" : "lax"
    }
  })
);
const organizationMiddleware = require(
  "./src/middlewares/organizationMiddleware"
);

const orgRouter = express.Router();

// Organization validation middleware
orgRouter.use("/:organizationId", organizationMiddleware);

// CRM routes
orgRouter.use("/:organizationId/leads", leadRoutes);
orgRouter.use("/:organizationId/activities", activityRoutes);
orgRouter.use("/:organizationId/opportunities", opportunityRoutes);
orgRouter.use("/:organizationId/customers", customerRoutes);
orgRouter.use("/:organizationId/salesteam", salesTeamRoutes);
orgRouter.use("/:organizationId/users", userRoutes);
orgRouter.use("/:organizationId/whatsapp", whatsappRoutes);
app.use("/api/email", emailTrackingRoutes);
// Public Meta Webhook endpoint (matches WHATSAPP_WEBHOOK_URL):
app.use("/api/whatsapp", whatsappWebhookRoutes);
// Outlook Integration
orgRouter.use(
  "/:organizationId/outlook-integration",
  (req, res, next) => {
    console.log(
      "🔥 OUTLOOK MOUNT REACHED:",
      req.method,
      req.originalUrl,
      "Organization:",
      req.organizationId
    );

    next();
  },
  outlookIntegrationRoutes
);

orgRouter.use("/:organizationId/referrals", referralRoutes);
orgRouter.use("/:organizationId/emails", emailRoutes);
orgRouter.use("/:organizationId/quotations", quotationRoutes);
orgRouter.use("/:organizationId/products", productRoutes);
orgRouter.use("/:organizationId/referral-pipeline", pipelineRoutes);
orgRouter.use("/:organizationId/notifications", notificationRoutes);
orgRouter.use("/:organizationId/calendar", calendarRoutes);
orgRouter.use("/:organizationId/filters", savedFilterRoutes);
orgRouter.use("/:organizationId/dashboard", dashboardRoutes);

app.use("/api/org", orgRouter);
app.use("/api/auth", authRoutes);
app.use("/auth", authRoutes);
app.use("/api/integration", superAdminRoutes);
app.use("/api/bootstrap", bootstrapRoutes);

app.use(
  "/uploads",
  express.static(path.join(__dirname, "src", "uploads"))
);
app.use("/api/ai", aiRoutes);

// Health check and root endpoints
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});
app.get('/', (req, res) => {
  res.status(200).json({ name: 'CRM 360 Backend API', status: 'OK', timestamp: new Date().toISOString() });
});

// Project Categories Management (Multi-tenant & Global)
const handleGetCategories = (req, res) => {
  const orgId = req.organizationId || req.params.organizationId || 'orgA';
  res.json(getCategories(orgId));
};

const handleAddCategory = async (req, res) => {
  const orgId = req.organizationId || req.params.organizationId || 'orgA';
  const { category } = req.body;
  if (!category || !category.trim()) {
    return res.status(400).json({ message: 'Category name required' });
  }
  const cleanCategory = category.trim();
  const current = getCategories(orgId);
  if (current.includes(cleanCategory)) {
    return res.status(400).json({ message: 'Category already exists' });
  }
  current.push(cleanCategory);
  saveCategories(current, orgId);

  await logActivity(null, null, 'CREATE_CATEGORY', 'Settings', `Created project category: ${cleanCategory}`, orgId);
  res.json(current);
};

const handleDeleteCategory = async (req, res) => {
  const orgId = req.organizationId || req.params.organizationId || 'orgA';
  const name = decodeURIComponent(req.params.name);
  const current = getCategories(orgId);
  const index = current.indexOf(name);
  if (index !== -1) {
    current.splice(index, 1);
    saveCategories(current, orgId);

    await logActivity(null, null, 'DELETE_CATEGORY', 'Settings', `Deleted project category: ${name}`, orgId);
    return res.json(current);
  }
  res.status(404).json({ message: 'Category not found' });
};

// Mount on orgRouter (for /api/org/:organizationId/categories)
orgRouter.get('/:organizationId/categories', handleGetCategories);
orgRouter.post('/:organizationId/categories', handleAddCategory);
orgRouter.delete('/:organizationId/categories/:name', handleDeleteCategory);

// Fallback on app (for /api/categories)
app.get('/api/categories', handleGetCategories);
app.post('/api/categories', handleAddCategory);
app.delete('/api/categories/:name', handleDeleteCategory);

// Lead Sources Management (Multi-tenant & Global)
const handleGetLeadSources = (req, res) => {
  const orgId = req.organizationId || req.params.organizationId || 'orgA';
  res.json(getLeadSources(orgId));
};

const handleAddLeadSource = async (req, res) => {
  const orgId = req.organizationId || req.params.organizationId || 'orgA';
  const { source } = req.body;
  if (!source || !source.trim()) {
    return res.status(400).json({ message: 'Lead source name required' });
  }
  const cleanSource = source.trim();
  const current = getLeadSources(orgId);
  if (current.some(s => s.toLowerCase() === cleanSource.toLowerCase())) {
    return res.status(400).json({ message: 'Lead source already exists' });
  }
  current.push(cleanSource);
  saveLeadSources(current, orgId);

  await logActivity(null, null, 'CREATE_LEAD_SOURCE', 'Settings', `Created lead source: ${cleanSource}`, orgId);
  res.json(current);
};

const handleDeleteLeadSource = async (req, res) => {
  const orgId = req.organizationId || req.params.organizationId || 'orgA';
  const name = decodeURIComponent(req.params.name);
  const current = getLeadSources(orgId);
  const index = current.indexOf(name);
  if (index !== -1) {
    current.splice(index, 1);
    saveLeadSources(current, orgId);

    await logActivity(null, null, 'DELETE_LEAD_SOURCE', 'Settings', `Deleted lead source: ${name}`, orgId);
    return res.json(current);
  }
  res.status(404).json({ message: 'Lead source not found' });
};

orgRouter.get('/:organizationId/lead-sources', handleGetLeadSources);
orgRouter.post('/:organizationId/lead-sources', handleAddLeadSource);
orgRouter.delete('/:organizationId/lead-sources/:name', handleDeleteLeadSource);

app.get('/api/lead-sources', handleGetLeadSources);
app.post('/api/lead-sources', handleAddLeadSource);
app.delete('/api/lead-sources/:name', handleDeleteLeadSource);

// Service Types Management
app.get('/api/services', (req, res) => {
  res.json(activeServices);
});

// Log actions (Audit log)
async function logActivity(db, user, action, module, details, organizationId = 'orgA') {
  try {
    await prisma.auditLog.create({
      data: {
        userId: user ? user.id : null,
        userEmail: user ? user.email : 'System',
        action,
        module,
        details
      }
    });
  } catch (err) {
    console.error("Failed to log activity to PostgreSQL:", err);
  }
}



orgRouter.get('/:organizationId/pipelines', async (req, res) => {
  try {
    let stages = await prisma.pipelineStage.findMany({
      where: { organizationId: req.organizationId },
      orderBy: { order: 'asc' }
    });

    // Auto-seed 3 default stages if none exist for this organization
    if (stages.length === 0) {
      const defaultStages = [
        { name: 'New', order: 1, organizationId: req.organizationId },
        { name: 'Won', order: 2, organizationId: req.organizationId },
        { name: 'Lost', order: 3, organizationId: req.organizationId }
      ];
      await prisma.pipelineStage.createMany({ data: defaultStages });
      stages = await prisma.pipelineStage.findMany({
        where: { organizationId: req.organizationId },
        orderBy: { order: 'asc' }
      });
    }

    res.json(stages);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


orgRouter.post('/:organizationId/pipelines', async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const { name } = req.body;

    if (!organizationId) {
      return res.status(400).json({
        message: "Organization ID is missing"
      });
    }

    if (!name || !name.trim()) {
      return res.status(400).json({
        message: "Pipeline stage name required"
      });
    }

    const existing = await prisma.pipelineStage.findFirst({
      where: {
        organizationId,
        name: {
          equals: name.trim(),
          mode: "insensitive"
        }
      }
    });

    if (existing) {
      return res.status(400).json({
        message: "Pipeline stage already exists"
      });
    }

    const stages = await prisma.pipelineStage.findMany({
      where: { organizationId }
    });

    const maxOrder = stages.reduce(
      (max, stage) => Math.max(max, stage.order),
      0
    );

    const newStage = await prisma.pipelineStage.create({
      data: {
        name: name.trim(),
        order: maxOrder + 1,
        organizationId
      }
    });

    await logActivity(
      null,
      null,
      'CREATE_PIPELINE',
      'Settings',
      `Created sales pipeline stage: ${name}`,
      organizationId
    );

    return res.status(201).json(newStage);

  } catch (err) {
    console.error("CREATE PIPELINE ERROR:", err);
    return res.status(500).json({
      message: err.message
    });
  }
});


orgRouter.put('/:organizationId/pipelines/:id', async (req, res) => {
  const { id } = req.params;
  const { name, order } = req.body;
  try {
    const updateData = {};
    if (name) updateData.name = name;
    if (order !== undefined) updateData.order = Number(order);

    const updatedStage = await prisma.pipelineStage.update({
      where: { id },
      data: updateData
    });
    logActivity(null, null, 'UPDATE_PIPELINE', 'Settings', `Updated pipeline stage ID: ${id}`, req.organizationId);
    res.json(updatedStage);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

orgRouter.post('/:organizationId/pipelines/reorder', async (req, res) => {
  const { stages } = req.body; // Expect array of { id, order }
  if (!stages || !Array.isArray(stages)) return res.status(400).json({ message: 'Stages array required' });
  try {
    await prisma.$transaction(
      stages.map(st =>
        prisma.pipelineStage.update({
          where: { id: st.id },
          data: { order: Number(st.order) }
        })
      )
    );
    logActivity(null, null, 'REORDER_PIPELINE', 'Settings', `Reordered pipeline stages`);
    const allStages = await prisma.pipelineStage.findMany({
      orderBy: { order: 'asc' }
    });
    res.json(allStages);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});


orgRouter.delete('/:organizationId/pipelines/:id', async (req, res) => {
  try {
    const organizationId = req.organizationId;
    const { id } = req.params;

    if (!organizationId) {
      return res.status(400).json({
        message: "Organization ID is missing"
      });
    }

    const stage = await prisma.pipelineStage.findFirst({
      where: {
        id,
        organizationId
      }
    });

    if (!stage) {
      return res.status(404).json({
        message: "Pipeline stage not found"
      });
    }

    const mandatory = ['new', 'won', 'lost'];

    if (mandatory.includes(stage.name.trim().toLowerCase())) {
      return res.status(400).json({
        message: `System stage "${stage.name}" is mandatory and cannot be deleted.`
      });
    }

    const count = await prisma.pipelineStage.count({
      where: { organizationId }
    });

    if (count <= 1) {
      return res.status(400).json({
        message: "At least one pipeline stage is required."
      });
    }

    const allStages = await prisma.pipelineStage.findMany({
      where: { organizationId },
      orderBy: { order: 'asc' }
    });

    const fallbackStage = allStages.find(
      item => item.id !== id
    );

    await prisma.$transaction([
      prisma.opportunity.updateMany({
        where: {
          organizationId,
          stageId: id
        },
        data: {
          stageId: fallbackStage.id,
          stage: fallbackStage.name
        }
      }),

      prisma.pipelineStage.delete({
        where: { id }
      })
    ]);

    await logActivity(
      null,
      null,
      'DELETE_PIPELINE',
      'Settings',
      `Deleted pipeline stage: ${stage.name}`,
      organizationId
    );

    return res.json({
      message: "Stage deleted successfully",
      fallbackStageId: fallbackStage.id
    });

  } catch (err) {
    console.error("DELETE PIPELINE ERROR:", err);

    return res.status(500).json({
      message: err.message
    });
  }
});


// Referral Pipelines Config (CRUD)
app.get('/api/referral-pipelines', async (req, res) => {
  try {
    const stages = await prisma.referralPipeline.findMany({
      orderBy: { sequence: 'asc' }
    });
    res.json(stages.map(s => ({ id: s.id, name: s.name, order: s.sequence, color: s.color })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

orgRouter.post('/referral-pipelines', async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ message: 'Referral stage name required' });
  try {
    const stages = await prisma.referralPipeline.findMany({ where: { organizationId: req.organizationId } });
    const maxSequence = stages.reduce((max, p) => p.sequence > max ? p.sequence : max, 0);
    const newStage = await prisma.referralPipeline.create({
      data: {
        name,
        sequence: maxSequence + 1,
        color: '#3B82F6',
        isFinal: false
      }
    });
    await logActivity(null, null, 'CREATE_REFERRAL_PIPELINE', 'Settings', `Created referral stage: ${name}`, req.organizationId);
    res.status(201).json({ id: newStage.id, name: newStage.name, order: newStage.sequence, color: newStage.color });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

orgRouter.delete('/referral-pipelines/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.referralPipeline.delete({
      where: { id }
    });
    res.json({ message: 'Referral stage deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Company Branding & Settings
app.get('/api/settings/branding', async (req, res) => {
  try {
    let settings = await prisma.companySettings.findUnique({
      where: { id: 'global_settings' }
    });
    if (!settings) {
      settings = await prisma.companySettings.create({
        data: {
          id: 'global_settings',
          companyName: 'Global CRM Cloud'
        }
      });
    }
    res.json({
      name: settings.companyName,
      logoText: settings.logoText || 'CRM 360',
      primaryColor: settings.primaryColor || '#2563EB',
      secondaryColor: settings.secondaryColor || '#0F172A'
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

orgRouter.put('/settings/branding', async (req, res) => {
  try {
    const { name, logoText, primaryColor, secondaryColor } = req.body;
    const settings = await prisma.companySettings.upsert({
      where: { id: 'global_settings' },
      create: {
        id: 'global_settings',
        companyName: name || 'Global CRM Cloud',
        logoText: logoText || 'CRM 360',
        primaryColor: primaryColor || '#2563EB',
        secondaryColor: secondaryColor || '#0F172A'
      },
      update: {
        companyName: name,
        logoText,
        primaryColor,
        secondaryColor
      }
    });

    await logActivity(null, null, 'UPDATE_BRANDING', 'Settings', `Updated company branding details.`, req.organizationId);

    res.json({
      name: settings.companyName,
      logoText: settings.logoText,
      primaryColor: settings.primaryColor,
      secondaryColor: settings.secondaryColor
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/settings/logs', async (req, res) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200
    });
    const formattedLogs = logs.map(l => ({
      id: l.id,
      timestamp: l.createdAt.toISOString(),
      user: l.userEmail || 'System',
      role: 'System',
      action: l.action,
      module: l.module,
      details: l.details
    }));
    res.json(formattedLogs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Aggregated Dashboard & Analytics endpoints
app.get('/api/reports/analytics', async (req, res) => {
  try {
    const opportunities = await prisma.opportunity.findMany();
    const leads = await prisma.lead.findMany();
    const referrals = await prisma.referral.findMany({
      include: { currentStage: true }
    });
    const emailLogs = await prisma.emailLog.findMany();

    // Calculate revenue by pipeline stage
    const revenueByStage = opportunities.reduce((acc, opp) => {
      acc[opp.stageId] = (acc[opp.stageId] || 0) + (opp.dealValue || 0);
      return acc;
    }, {});

    // Calculate leads by source
    const leadSources = leads.reduce((acc, l) => {
      const source = l.source || 'Direct';
      acc[source] = (acc[source] || 0) + 1;
      return acc;
    }, {});

    // Pipeline stage counts
    const pipelineDistribution = opportunities.reduce((acc, opp) => {
      acc[opp.stageId] = (acc[opp.stageId] || 0) + 1;
      return acc;
    }, {});

    // Referral KPIs
    const conversions = referrals.filter(r => r.currentStage?.isFinal).length;
    const referralKPIs = {
      totalReferrers: new Set(referrals.map(r => r.referrerName).filter(Boolean)).size,
      referralRevenue: referrals.filter(r => r.currentStage?.isFinal).reduce((sum, r) => sum + (r.dealValue || 0), 0),
      conversions: conversions,
      rewardValue: referrals.filter(r => r.rewardStatus === 'Approved').length * 1000
    };

    // Email Stats
    const emailKPIs = {
      sent: emailLogs.filter(e => e.status === 'Sent' || e.status === 'SUCCESS').length,
      received: mockEmails.filter(e => e.folder === 'Inbox').length,
      replied: mockEmails.filter(e => e.replied).length,
      bounced: emailLogs.filter(e => e.status === 'Failed' || e.status === 'FAILED').length,
      openRate: 84,
      responseRate: 62
    };

    // Win/Loss ratio
    const wonDeals = opportunities.filter(o => o.stage?.toLowerCase() === 'won').length;
    const lostDeals = opportunities.filter(o => o.stage?.toLowerCase() === 'lost').length;

    res.json({
      revenueByStage,
      leadSources,
      pipelineDistribution,
      referralKPIs,
      emailKPIs,
      winLoss: { won: wonDeals, lost: lostDeals },
      categories: getCategories(req.organizationId || "orgA"),
      serviceTypes: activeServices
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

const startServer = async () => {
  await connectRedis();
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    startDailyWhatsAppReminderJob();
  });
};
startServer();