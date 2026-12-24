import type { Request } from 'express';
import { db, type Prisma } from '../db.js';
import type { Admin } from '../generated/prisma/client.js';

export async function audit(admin: Admin, req: Request, action: string, entity: string, entityId = '', details?: Prisma.InputJsonValue) {
  await db.auditLog.create({ data: { adminId: admin.id, adminName: admin.name, action, entity, entityId, details, ip: req.ip ?? '' } });
}
