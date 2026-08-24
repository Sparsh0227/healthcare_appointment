import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { ENV } from './config/env';
import routes from './routes';
import { ReminderService } from './services/reminder.service';
import { prisma } from './prisma';

const app = express();

// Middlewares
app.use(cors({
  origin: '*',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health Check
app.get('/health', async (req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.json({
      status: 'HEALTHY',
      service: 'CareSync Healthcare Appointment Backend',
      timestamp: new Date().toISOString(),
      database: 'Connected',
    });
  } catch (err: any) {
    return res.status(500).json({
      status: 'UNHEALTHY',
      error: err.message,
    });
  }
});

// API Routes
app.use('/api', routes);

// Global Error Handler
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error('Unhandled Application Error:', err);
  return res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
    ...(ENV.NODE_ENV === 'development' ? { stack: err.stack } : {}),
  });
});

// Start Server and Schedulers
if (process.env.NODE_ENV !== 'test') {
  app.listen(ENV.PORT, () => {
    console.log(`🚀 CareSync Backend running on http://localhost:${ENV.PORT}`);
    console.log(`🌐 Frontend URL configured: ${ENV.FRONTEND_URL}`);
    
    // Initialize background cron scheduler
    ReminderService.initScheduler();
  });
}

export default app;
