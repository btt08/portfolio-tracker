import express from 'express';
import cors from 'cors';
import portfolioRoutes from './routes/portfolio.route';
import currencyRoutes from './routes/currency.route';
import { errorHandler } from './middlewares/errorHandler';
import { localApiSecurity } from './middlewares/local-api-security';
import configService from './services/config.service';

const app = express();

app.use(localApiSecurity(configService.serverConfig.port));
// Origin has already been checked above. This does not authenticate non-browser clients.
app.use(cors({ origin: true, allowedHeaders: ['Content-Type', 'X-Portfolio-Client'] }));
app.use(express.json({ limit: '1mb' }));

app.use('/api/portfolio', portfolioRoutes);
app.use('/api/currency', currencyRoutes);
app.use(errorHandler);

export default app;
