import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import notificationRoutes from './routes/notification.routes.js';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { PORT, CLIENT_ORIGIN } from './config/env.js';
import { pool } from './database/pool.js';
import authRoutes from './routes/auth.routes.js';
import ticketRoutes from './routes/ticket.routes.js';
import adminRoutes from './routes/admin.routes.js';
import { errorHandler } from './middlewares/error.js';

const app = express();
app.use(cors({ origin: CLIENT_ORIGIN, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/tickets', ticketRoutes);
app.use('/api/v1', adminRoutes);

const frontendDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../frontend/dist"
);

// Unknown API requests should return JSON.
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found",
  });
});

app.use(express.static(frontendDist));

// Allows refreshing React pages such as /dashboard.
app.get("*", (req, res) => {
  res.sendFile(path.join(frontendDist, "index.html"));
});
app.use(errorHandler);

export default app;
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await pool.query('SELECT 1');
  app.listen(PORT, () => console.log('ResideEase API running on http://localhost:' + PORT));
}
