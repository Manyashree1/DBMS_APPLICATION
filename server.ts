import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { initDatabase, DbPool, InitDatabaseOptions } from './src/backend/config/db';
import { authMiddleware } from './src/backend/middleware/authMiddleware';
import { createAuthRouter } from './src/backend/routes/authRoutes';
import { createReportsRouter } from './src/backend/routes/reportsRoutes';
import { createClaimsRouter } from './src/backend/routes/claimsRoutes';
import { createCustodyRouter } from './src/backend/routes/custodyRoutes';
import { createDashboardRouter } from './src/backend/routes/dashboardRoutes';

function isAllowedCorsOrigin(origin: string | undefined): boolean {
  if (!origin) return true; // Non-browser clients, curl, same-origin server calls

  const configured = [process.env.CLIENT_URL, process.env.APP_URL]
    .filter((v): v is string => Boolean(v && v !== 'MY_APP_URL'))
    .map((v) => v.replace(/\/+$/, ''));

  const normalized = origin.replace(/\/+$/, '');
  if (configured.includes(normalized)) return true;

  try {
    const parsed = new URL(normalized);
    if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return true;
    }
    if (
      (parsed.hostname.endsWith('.run.app') || parsed.hostname === 'aistudio.google.com') &&
      parsed.protocol === 'https:'
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function createApp(dbOptions?: InitDatabaseOptions): Promise<{ app: express.Express; pool: DbPool }> {
  const app = express();
  const pool = await initDatabase(dbOptions);

  // Middleware
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isAllowedCorsOrigin(origin)) {
          callback(null, true);
        } else {
          const corsErr: any = new Error('Origin not allowed by CORS policy.');
          corsErr.status = 403;
          callback(corsErr);
        }
      },
      credentials: true,
    })
  );

  // Serve static uploads
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir));

  // Configure Multer for validated item photo uploads
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
      const uniqueName = `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${safeExt}`;
      cb(null, uniqueName);
    },
  });

  const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ['image/jpeg', 'image/png', 'image/webp'];
      if (allowed.includes(file.mimetype)) {
        cb(null, true);
      } else {
        const err: any = new Error('Only JPEG, PNG, and WebP images up to 5MB are allowed.');
        err.status = 400;
        cb(err);
      }
    },
  });

  app.post('/api/uploads', authMiddleware, upload.single('image'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ success: false, error: 'No image file provided.' });
      return;
    }
    res.status(201).json({
      success: true,
      imageUrl: `/uploads/${req.file.filename}`,
      filename: req.file.filename,
    });
  });

  // Health and engine information
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'healthy',
      application: 'FindIT - Campus Lost & Found Management System',
      databaseEngine: pool.getEngineName(),
      timestamp: new Date().toISOString(),
    });
  });

  // Mount API routers
  app.use('/api/auth', createAuthRouter(pool));
  app.use('/api', createReportsRouter(pool));
  app.use('/api', createClaimsRouter(pool));
  app.use('/api', createCustodyRouter(pool));
  app.use('/api', createDashboardRouter(pool));

  // Centralized Error Handler
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({
        success: false,
        error: err.code === 'LIMIT_FILE_SIZE' ? 'Image size must not exceed 5MB.' : err.message,
      });
      return;
    }
    if (!err.status || err.status >= 500) {
      console.error('[FindIT Server Error]:', err);
    }
    res.status(err.status || 500).json({
      success: false,
      error: err.message || 'Internal Server Error',
    });
  });

  return { app, pool };
}

async function startServer() {
  const { app, pool } = await createApp();
  const PORT = parseInt(process.env.PORT || '3000', 10);

  // In development, mount Vite middleware to serve client SPA
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production: serve built static files from dist
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[FindIT] Application running at http://0.0.0.0:${PORT}`);
    console.log(`[FindIT] Active DBMS: ${pool.getEngineName()}`);
  });
}

// If invoked directly via tsx server.ts or node server.js
if (process.argv[1] && (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'))) {
  startServer().catch((err) => {
    console.error('[FindIT Fatal Startup Error]:', err);
    process.exit(1);
  });
}
