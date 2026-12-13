import serverless from 'serverless-http';
import { createApiApp } from '../../serverApp.ts';

const app = createApiApp();

export const handler = serverless(app);
