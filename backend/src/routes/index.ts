import { Router } from 'express';
import { account } from './account.js';
import { adminAuth } from './admin-auth.js';
import { adminContent } from './admin-content.js';
import { adminOrders } from './admin-orders.js';
import { adminProducts } from './admin-products.js';
import { catalogue } from './catalogue.js';
import { shopping } from './shopping.js';

export const api = Router();
api.use(catalogue, account, shopping, adminAuth, adminProducts, adminOrders, adminContent);
