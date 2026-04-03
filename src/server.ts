/**
 * Express 服务器主入口
 * 配置中间件、视图引擎、日志
 */

import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { getConfig } from './config';
import dashboardRouter from './routes/dashboard';
import apiRouter from './routes/api';
import adminRouter from './routes/admin';

/**
 * 创建并配置 Express 应用
 */
export function createApp() {
  const app = express();
  const config = getConfig();

  // ==================== 中间件配置 ====================

  // 解析 JSON 请求体
  app.use(express.json());

  // 解析 URL-encoded 请求体
  app.use(express.urlencoded({ extended: true }));

  // 静态文件服务（public 目录）
  app.use(express.static(path.join(process.cwd(), 'public')));

  // 请求日志中间件
  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      const timestamp = new Date().toISOString();
      console.log(`[${timestamp}] ${req.method} ${req.originalUrl} - ${res.statusCode} (${duration}ms)`);
    });
    next();
  });

  // ==================== 视图引擎配置 ====================

  // 设置 EJS 为视图引擎
  app.set('view engine', 'ejs');
  app.set('views', path.join(process.cwd(), 'templates'));

  // ==================== 路由配置 ====================

  // 仪表盘路由
  app.use('/', dashboardRouter);

  // API 路由
  app.use('/api', apiRouter);

  // 管理后台路由
  app.use('/api/admin', adminRouter);

  // ==================== 错误处理 ====================

  // 404 处理
  app.use((req: Request, res: Response) => {
    res.status(404).render('error', {
      title: '404 - 页面未找到',
      message: `找不到页面: ${req.originalUrl}`,
      error: { status: 404, message: 'Page not found' },
    });
  });

  // 全局错误处理
  app.use((err: Error & { status?: number }, req: Request, res: Response, next: NextFunction) => {
    const status = err.status || 500;
    const message = err.message || '服务器内部错误';

    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err);

    // 如果是 AJAX 请求，返回 JSON 错误
    if (req.xhr || req.headers.accept?.includes('application/json')) {
      res.status(status).json({
        error: true,
        message,
        status,
      });
      return;
    }

    // 否则渲染错误页面
    res.status(status).render('error', {
      title: `${status} - 错误`,
      message,
      error: { status, message },
    });
  });

  return app;
}

/**
 * 启动 Express 服务器
 */
export function startServer() {
  const config = getConfig();
  const app = createApp();

  return new Promise<void>((resolve) => {
    const server = app.listen(config.port, config.host, () => {
      console.log('===========================================');
      console.log('  等级评审检查就绪度系统');
      console.log('  CI Pipeline for Hospital Inspection Readiness');
      console.log('===========================================');
      console.log(`  服务器地址: http://${config.host}:${config.port}`);
      console.log(`  视图引擎: EJS`);
      console.log(`  检查间隔: ${config.checkIntervalMs / 1000 / 60} 分钟`);
      console.log('===========================================');
      resolve();
    });

    // 优雅退出处理
    const shutdown = (signal: string) => {
      console.log(`\n[${signal}] 收到信号，正在关闭服务器...`);
      server.close(() => {
        console.log('[服务器] 已关闭');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  });
}

export default createApp;