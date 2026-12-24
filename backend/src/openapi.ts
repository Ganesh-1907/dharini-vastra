import { OpenApiGeneratorV31 } from '@asteasolutions/zod-to-openapi';
import './routes/index.js';
import { registry } from './lib/route.js';

export const openapiDocument = () => new OpenApiGeneratorV31(registry.definitions).generateDocument({
  openapi: '3.1.0', info: { title: 'Dharini Vastra API', version: '1.0.0' }, servers: [{ url: '/api/v1' }],
});
