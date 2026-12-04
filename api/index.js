import express from 'express';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import auditLogger from '../backend/audit_logger.js';
import { attachUser } from '../backend/middleware/auth.js';
import {
  ALLOWED_ATTACHMENT_EXTS,
  buildCorsOptions,
  getClientIp
} from '../backend/utils/security.js';
import {
  isCloudStorageConfigured,
  getHasSyncedWithCloud,
  syncWithCloudStorage
} from '../backend/services/storage.js';

import adminRoutes from '../backend/routes/admin.js';
import authRoutes from '../backend/routes/auth.js';
import batchesRoutes from '../backend/routes/batches.js';
import chillersRoutes from '../backend/routes/chillers.js';
import agentsRoutes from '../backend/routes/agents.js';
import formsRoutes from '../backend/routes/forms.js';
import ticketsRoutes from '../backend/routes/tickets.js';
import syncRoutes from '../backend/routes/sync.js';
import insightsRoutes from '../backend/routes/insights.js';
import integrationsRoutes from '../backend/routes/integrations.js';
import analyticsRoutes from '../backend/routes/analytics.js';
import datalakeRoutes from '../backend/routes/datalake.js';
import productivityRoutes from '../backend/routes/productivity.js';
import workforceRoutes from '../backend/routes/workforce.js';
import ordersRoutes from '../backend/routes/orders.js';
import workflowsRoutes from '../backend/routes/workflows.js';
import procurementRoutes from '../backend/routes/procurement.js';
import inventoryRoutes from '../backend/routes/inventory.js';
import financeRoutes from '../backend/routes/finance.js';
import promotionsRoutes from '../backend/routes/promotions.js';
import copilotRoutes from '../backend/routes/copilot.js';
import messagingRoutes from '../backend/routes/messaging.js';
import iotRoutes from '../backend/routes/iot.js';
import localizationRoutes from '../backend/routes/localization.js';
import reportsRoutes from '../backend/routes/reports.js';
import enterpriseRoutes from '../backend/routes/enterprise.js';
import adminUsersRoutes from '../backend/routes/adminUsers.js';
import catalogRoutes from '../backend/routes/catalog.js';
import pjpRoutes from '../backend/routes/pjp.js';
import vanSalesRoutes from '../backend/routes/vanSales.js';

const app = express();
app.disable('x-powered-by');

// Security headers middleware
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '25mb' }));

const staticUploadOptions = {
  setHeaders: (res, filePath) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const ext = path.extname(filePath).toLowerCase();
    if (!ALLOWED_ATTACHMENT_EXTS.has(ext)) {
      res.setHeader('Content-Disposition', 'attachment');
    }
  }
};

app.use('/uploads', express.static(path.resolve('public/uploads'), staticUploadOptions));
if (process.env.VERCEL) {
  app.use('/uploads', express.static(path.resolve('/tmp/uploads'), staticUploadOptions));
}

const router = express.Router();

// Middleware to extract user from Authorization header
router.use(attachUser);

// Middleware to ensure database state is synced from persistent cloud storage (Vercel Blob)
router.use(async (req, res, next) => {
  if (isCloudStorageConfigured() && !getHasSyncedWithCloud()) {
    try {
      await syncWithCloudStorage();
    } catch (_) {}
  }
  next();
});

// Audit logging interceptor middleware
router.use((req, res, next) => {
  const startTime = Date.now();
  const clientIp = getClientIp(req);

  req.auditEvent = {
    category: 'system',
    action: `${req.method} ${req.path}`,
    details: null,
    metadata: {}
  };

  res.on('finish', () => {
    // Avoid noisy polling / static file logs unless failed
    if (req.path === '/health' && res.statusCode < 400) return;
    if (req.path.startsWith('/uploads') && res.statusCode < 400) return;

    const duration = Date.now() - startTime;
    let level = 'INFO';
    if (res.statusCode >= 500) level = 'ERROR';
    else if (res.statusCode >= 400) level = 'WARN';

    let category = req.auditEvent.category;
    if (category === 'system') {
      if (req.path.includes('/auth') || req.path.includes('/login')) category = 'auth';
      else if (req.path.includes('/excel') || req.path.includes('/batches') || req.path.includes('/chillers')) category = 'upload';
      else if (req.path.includes('/assignments')) category = 'assignment';
      else if (req.path.includes('/agents')) category = 'agents';
      else if (req.path.includes('/forms') || req.path.includes('/form-responses')) category = 'forms';
      else if (req.path.includes('/tickets')) category = 'tickets';
      else if (req.path.includes('/inventory')) category = 'inventory';
      else if (req.path.includes('/finance')) category = 'finance';
      else if (req.path.includes('/promotions')) category = 'promotions';
      else if (req.path.includes('/reports')) category = 'reports';
      else if (req.path.includes('/enterprise')) category = 'enterprise';
      else if (req.path.includes('/admin/users') || req.path.includes('/admin/permissions')) category = 'user_admin';
      else if (req.path.includes('/pjp')) category = 'pjp';
      else if (req.path.includes('/van-sales')) category = 'van_sales';
    }

    const defaultDetails = req.auditEvent.details || `${req.method} ${req.originalUrl || req.url} responded with status ${res.statusCode}`;

    auditLogger.log({
      level,
      category,
      action: req.auditEvent.action,
      actor: {
        id: req.user?.id,
        email: req.user?.email || 'anonymous',
        username: req.user?.username || 'anonymous',
        role: req.user?.role || 'guest',
        ip: clientIp
      },
      method: req.method,
      endpoint: req.originalUrl || req.url,
      statusCode: res.statusCode,
      durationMs: duration,
      details: defaultDetails,
      metadata: req.auditEvent.metadata
    });
  });

  next();
});

// Mount domain routers
router.use(adminRoutes);
router.use(authRoutes);
router.use(batchesRoutes);
router.use(chillersRoutes);
router.use(agentsRoutes);
router.use(formsRoutes);
router.use(ticketsRoutes);
router.use('/sync', syncRoutes);
router.use(insightsRoutes);
router.use('/integrations', integrationsRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/datalake', datalakeRoutes);
router.use('/productivity', productivityRoutes);
router.use('/workforce', workforceRoutes);
router.use('/orders', ordersRoutes);
router.use('/workflows', workflowsRoutes);
router.use('/procurement', procurementRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/finance', financeRoutes);
router.use('/promotions', promotionsRoutes);
router.use('/copilot', copilotRoutes);
router.use('/messaging', messagingRoutes);
router.use('/iot', iotRoutes);
router.use('/localization', localizationRoutes);
router.use('/reports', reportsRoutes);
router.use('/enterprise', enterpriseRoutes);
router.use('/admin', adminUsersRoutes);
router.use('/catalog', catalogRoutes);
router.use('/pjp', pjpRoutes);
router.use('/van-sales', vanSalesRoutes);

app.get(['/', '/index.html'], (req, res) => {
  const publicIndex = path.resolve('public/index.html');
  if (fs.existsSync(publicIndex)) {
    return res.sendFile(publicIndex);
  }
  res.setHeader('Content-Type', 'text/html');
  res.send('<!DOCTYPE html><html><head><title>Bassem Sales Platform</title><base href="/"><meta charset="UTF-8"><meta content="IE=Edge" http-equiv="X-UA-Compatible"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head><body><script src="flutter_bootstrap.js" async></script></body></html>');
});

app.use('/api', router);
app.use('/', router);

app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ success: false, error: `API endpoint '${req.url}' not found` });
  }
  next();
});

// Auto-start listener if executed directly with node api/index.js
const isMain = process.argv[1]?.endsWith('api/index.js') || process.argv[1]?.endsWith('api\\index.js');
if (isMain) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`🚀 API Server listening at http://localhost:${PORT}`);
  });
}

export { app };
export default (req, res) => {
  return app(req, res);
};
