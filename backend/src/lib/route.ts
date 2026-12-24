import { OpenAPIRegistry, extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import type { Request, RequestHandler, Response, Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import type { Admin, User } from '../generated/prisma/client.js';
import { adminById } from '../services/admins.js';
import { AppError, forbidden, unauthorised } from './errors.js';
import { verifyToken } from './tokens.js';

extendZodWithOpenApi(z);
export { z };
export const registry = new OpenAPIRegistry();
registry.registerComponent('securitySchemes', 'userToken', { type: 'http', scheme: 'bearer' });
registry.registerComponent('securitySchemes', 'adminToken', { type: 'http', scheme: 'bearer' });

export const ErrorBody = z
  .object({ error: z.object({ code: z.string(), message: z.string(), fields: z.record(z.string(), z.string()).optional() }) })
  .openapi('Error');

type AuthMode = 'public' | 'optional' | 'user' | 'staff' | 'owner';
type Shape = z.ZodType;
type Out<T extends Shape | undefined> = T extends Shape ? z.output<T> : undefined;

interface Definition<A extends AuthMode, P extends Shape | undefined, Q extends Shape | undefined, B extends Shape | undefined, R extends Shape> {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  tag: string;
  summary: string;
  auth: A;
  params?: P;
  query?: Q;
  body?: B;
  response: R;
  before?: RequestHandler[];
  /** Body is multipart form data parsed by a handler in `before`. */
  multipart?: boolean;
}
interface Context<A extends AuthMode, P, Q, B> {
  params: P;
  query: Q;
  body: B;
  user: A extends 'user' ? User : User | null;
  admin: A extends 'staff' | 'owner' ? Admin : null;
  req: Request;
  res: Response;
}

const bearer = (req: Request) => {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7) : undefined;
};

async function currentUser(req: Request): Promise<User | null> {
  const token = bearer(req);
  if (!token) return null;
  const user = await db.user.findUnique({ where: { id: await verifyToken(token, 'user', 'user') } });
  if (!user || user.deletedAt) throw unauthorised();
  if (user.blocked) throw new AppError(403, 'blocked', 'This account is blocked. Please contact the store.');
  return user;
}

async function currentAdmin(req: Request, ownerOnly: boolean): Promise<Admin> {
  const token = bearer(req);
  if (!token) throw unauthorised();
  const admin = await adminById(await verifyToken(token, 'admin', 'admin'));
  if (!admin) throw unauthorised();
  if (ownerOnly && admin.role !== 'OWNER') throw forbidden('Only the owner can do this.');
  return admin;
}

function check<T extends Shape>(schema: T, value: unknown): z.output<T> {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const i of r.error.issues) fields[i.path.join('.') || '_'] ??= i.message;
  throw new AppError(422, 'invalid', Object.values(fields)[0] ?? 'Please check the form.', fields);
}

const openapiPath = (p: string) => p.replace(/:(\w+)/g, '{$1}');

/** Declares one endpoint: validation, authorisation, OpenAPI entry and a response stripped to its schema. */
export function route<
  A extends AuthMode, R extends Shape,
  P extends Shape | undefined = undefined, Q extends Shape | undefined = undefined, B extends Shape | undefined = undefined,
>(router: Router, def: Definition<A, P, Q, B, R>, handler: (c: Context<A, Out<P>, Out<Q>, Out<B>>) => Promise<z.input<R>>) {
  const isAdmin = def.auth === 'staff' || def.auth === 'owner';
  registry.registerPath({
    method: def.method,
    path: openapiPath(def.path),
    tags: [def.tag],
    summary: def.summary,
    security: isAdmin ? [{ adminToken: [] }] : def.auth === 'user' ? [{ userToken: [] }] : [],
    request: {
      ...(def.params && { params: def.params as unknown as z.ZodObject }),
      ...(def.query && { query: def.query as unknown as z.ZodObject }),
      ...(def.body && { body: { required: true, content: { [def.multipart ? 'multipart/form-data' : 'application/json']: { schema: def.body } } } }),
    },
    responses: {
      200: { description: 'OK', content: { 'application/json': { schema: def.response } } },
      default: { description: 'Error', content: { 'application/json': { schema: ErrorBody } } },
    },
  });
  router[def.method](def.path, ...(def.before ?? []), async (req: Request, res: Response) => {
    const admin = isAdmin ? await currentAdmin(req, def.auth === 'owner') : null;
    const user = def.auth === 'user' || def.auth === 'optional' ? await currentUser(req) : null;
    if (def.auth === 'user' && !user) throw unauthorised();
    const result = await handler({
      params: def.params ? check(def.params, req.params) : undefined,
      query: def.query ? check(def.query, req.query) : undefined,
      body: def.body ? check(def.body, req.body) : undefined,
      user, admin, req, res,
    } as Context<A, Out<P>, Out<Q>, Out<B>>);
    res.json(def.response.parse(result));
  });
}

/** Endpoints that send a file instead of JSON. */
export function fileRoute<A extends AuthMode, P extends Shape | undefined = undefined, Q extends Shape | undefined = undefined>(
  router: Router,
  def: { path: string; tag: string; summary: string; auth: A; contentType: string; params?: P; query?: Q },
  handler: (c: Context<A, Out<P>, Out<Q>, undefined>) => Promise<{ filename: string; data: Buffer | string }>,
) {
  const isAdmin = def.auth === 'staff' || def.auth === 'owner';
  registry.registerPath({
    method: 'get', path: openapiPath(def.path), tags: [def.tag], summary: def.summary,
    security: isAdmin ? [{ adminToken: [] }] : def.auth === 'user' ? [{ userToken: [] }] : [],
    request: {
      ...(def.params && { params: def.params as unknown as z.ZodObject }),
      ...(def.query && { query: def.query as unknown as z.ZodObject }),
    },
    responses: { 200: { description: 'File', content: { [def.contentType]: { schema: z.string().openapi({ format: 'binary' }) } } } },
  });
  router.get(def.path, async (req, res) => {
    const admin = isAdmin ? await currentAdmin(req, def.auth === 'owner') : null;
    const user = def.auth === 'user' ? await currentUser(req) : null;
    if (def.auth === 'user' && !user) throw unauthorised();
    const file = await handler({
      params: def.params ? check(def.params, req.params) : undefined,
      query: def.query ? check(def.query, req.query) : undefined,
      body: undefined, user, admin, req, res,
    } as Context<A, Out<P>, Out<Q>, undefined>);
    res.type(def.contentType).attachment(file.filename).send(file.data);
  });
}
