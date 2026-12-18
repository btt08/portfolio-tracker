import app from './app';
import configService from './services/config.service';
import portfolioService from './services/portfolio/portfolio.service';
import loggerService from './services/logger.service';

const { port } = configService.serverConfig;

const server = app.listen(port, '127.0.0.1', () => {
  loggerService.info(`Server is running on 127.0.0.1:${port}`);
});

const shutdown = () => {
  loggerService.info('Shutting down server...');
  portfolioService.saveOnShutdown();
  server.close(() => {
    loggerService.info('Server closed');
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
