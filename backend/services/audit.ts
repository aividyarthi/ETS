import { createHash } from 'crypto';
import type express from 'express';
import { Op, QueryTypes, type WhereOptions } from 'sequelize';
import { sequelize } from '../db.js';
import { AuditEvent } from '../models/index.js';
import { requestInfo, type WriteContext } from './context.js';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId: number | null;
  projectId: number | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

export const SECRET_FIELDS = ['password', 'tokenVersion', 'keyHash'];
export const GENESIS_HASH = '0'.repeat(64);
const CHAIN_LOCK = 727001;

// Plain JSON: dates become ISO strings and undefined keys go, so the hash sees what jsonb gives back.
const plain = (value: unknown) => (value == null ? null : (JSON.parse(JSON.stringify(value)) as Record<string, unknown>));

/** Plain JSON-safe copy of a model or object: dates to ISO strings, SECRET_FIELDS removed. */
export function snapshot(value: object): Record<string, unknown> {
  const data = 'get' in value && typeof value.get === 'function' ? value.get({ plain: true }) : value;
  const copy = plain(data) ?? {};
  for (const key of SECRET_FIELDS) delete copy[key];
  return copy;
}

/** Changed keys only, or null when nothing changed. */
export function changes(
  before: object,
  after: object
): { before: Record<string, unknown>; after: Record<string, unknown> } | null {
  const b = before as Record<string, unknown>;
  const a = after as Record<string, unknown>;
  // updatedAt moves on every save; it is not a change anyone made
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter(
    (k) => k !== 'updatedAt' && canonicalJson(b[k]) !== canonicalJson(a[k])
  );
  if (!keys.length) return null;
  return {
    before: Object.fromEntries(keys.map((k) => [k, b[k] ?? null])),
    after: Object.fromEntries(keys.map((k) => [k, a[k] ?? null])),
  };
}

/** Sorted keys, no whitespace: the same value always gives the same text, whatever jsonb did to key order. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter((k) => o[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`)
    .join(',')}}`;
}

export const eventHash = (fields: Record<string, unknown>, prevHash: string) =>
  createHash('sha256').update(canonicalJson(fields) + prevHash).digest('hex');

/** The hashed fields of an event, in the shape both record and verify build them. */
export function hashedFields(e: {
  occurredAt: Date;
  actorType: string;
  actorId: number | null;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: number | null;
  projectId: number | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  requestId: string | null;
  ip: string | null;
  userAgent: string | null;
}): Record<string, unknown> {
  return { ...e, occurredAt: e.occurredAt.toISOString() };
}

/** Appends one event to the chain inside the caller's transaction: it commits or rolls back with the change. */
export async function record(ctx: WriteContext, entry: AuditEntry): Promise<void> {
  const event = { ...entry, before: plain(entry.before), after: plain(entry.after) };
  if (ctx.pending) ctx.pending.push(event);
  else await append(ctx, [event]);
}

/**
 * Runs a long write and appends its events in one go at the end, so other writes wait for that and not for all of it.
 * `fn` must lock the rows it changes no harder than NO KEY UPDATE: a write that has the chain lock may still insert
 * rows that point to them.
 */
export async function recordTogether<T>(ctx: WriteContext, fn: (ctx: WriteContext) => Promise<T>): Promise<T> {
  const pending: AuditEntry[] = [];
  const result = await fn({ ...ctx, pending });
  if (pending.length > 0) await append(ctx, pending);
  return result;
}

const APPEND_ROWS = 1000;

async function append(ctx: WriteContext, entries: AuditEntry[]): Promise<void> {
  const { transaction } = ctx;
  // shortcut: one global lock serializes every write transaction from here to commit; fine at team scale, revisit if write latency shows up
  await sequelize.query('SELECT pg_advisory_xact_lock(:key)', { replacements: { key: CHAIN_LOCK }, transaction });
  const [last] = await sequelize.query<{ hash: string }>('SELECT hash FROM "auditEvents" ORDER BY id DESC LIMIT 1', {
    type: QueryTypes.SELECT,
    transaction,
  });
  let prevHash = last?.hash ?? GENESIS_HASH;
  const rows = entries.map((entry) => {
    const event = {
      occurredAt: new Date(),
      actorType: ctx.actor.type,
      actorId: ctx.actor.id,
      actorLabel: ctx.actor.label,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      projectId: entry.projectId,
      before: entry.before ?? null,
      after: entry.after ?? null,
      requestId: ctx.request?.requestId ?? null,
      ip: ctx.request?.ip ?? null,
      userAgent: ctx.request?.userAgent ?? null,
    };
    const row = { ...event, prevHash, hash: eventHash(hashedFields(event), prevHash) };
    prevHash = row.hash;
    return row;
  });
  for (let i = 0; i < rows.length; i += APPEND_ROWS) {
    await AuditEvent.bulkCreate(rows.slice(i, i + APPEND_ROWS), { transaction });
  }
}

/** Records an update with only the changed keys; nothing when nothing changed. */
export async function recordChanges(
  ctx: WriteContext,
  entry: Omit<AuditEntry, 'before' | 'after'>,
  before: object,
  after: object
): Promise<void> {
  const diff = changes(before, after);
  if (diff) await record(ctx, { ...entry, ...diff });
}

/** Own short transaction, for events with no data change (sign-in). */
export async function recordStandalone(
  req: express.Request | undefined,
  actor: WriteContext['actor'],
  entry: AuditEntry
): Promise<void> {
  await sequelize.transaction((transaction) => record({ actor, transaction, request: requestInfo(req) }, entry));
}

/**
 * A sign-in event (auth.sign_in / auth.sign_in_failed) in its own transaction. A failure to write it is logged,
 * never turned into a different answer to the sign-in. Nobody has proved who they are when a sign-in fails, so its
 * actor is Unknown: the account it names is the entity, and the typed email goes in the details.
 */
export async function recordSignIn(
  req: express.Request,
  action: 'auth.sign_in' | 'auth.sign_in_failed',
  user: { id: number } | null,
  email: string,
  after: { method: 'password' | 'sso'; reason?: string }
): Promise<void> {
  try {
    const id = user?.id ?? null;
    const failed = action === 'auth.sign_in_failed';
    await recordStandalone(
      req,
      failed ? { type: 'user', id: null, label: 'Unknown' } : { type: 'user', id, label: email },
      { action, entityType: 'user', entityId: id, projectId: null, after: failed ? { ...after, email } : after }
    );
  } catch (err) {
    console.error('[audit] sign-in event not recorded', err);
  }
}

/** Attributes without the actor's ip and user agent, which only administrators see. */
export const NO_CLIENT = { exclude: ['ip', 'userAgent'] };

export interface AuditFilters {
  from?: Date;
  to?: Date;
  projectId?: number | number[];
  actorId?: number;
  /** A prefix such as `case.`; % and _ are matched literally. */
  action?: string;
}

function auditWhere(f: AuditFilters): WhereOptions<AuditEvent> {
  const occurredAt = { ...(f.from && { [Op.gte]: f.from }), ...(f.to && { [Op.lte]: f.to }) };
  return {
    ...((f.from || f.to) && { occurredAt }),
    ...(f.projectId !== undefined && { projectId: f.projectId }),
    ...(f.actorId !== undefined && { actorId: f.actorId }),
    ...(f.action && { action: { [Op.like]: `${f.action.replace(/[\\%_]/g, '\\$&')}%` } }),
  };
}

/** One record's events, newest first, at most 500; without ip and userAgent, which only the admin log shows. */
export const findHistory = (entityType: string, entityId: number) =>
  AuditEvent.findAll({
    where: { entityType, entityId },
    attributes: NO_CLIENT,
    order: [['id', 'DESC']],
    limit: 500,
  });

export const AUDIT_PAGE_SIZE = 50;

export const findAuditPage = (f: AuditFilters, page: number, attributes?: typeof NO_CLIENT) =>
  AuditEvent.findAndCountAll({
    where: auditWhere(f),
    attributes,
    order: [['id', 'DESC']],
    limit: AUDIT_PAGE_SIZE,
    offset: (page - 1) * AUDIT_PAGE_SIZE,
  });

// shortcut: loads every matching event into memory; stream in pages if the log grows past a few hundred thousand rows
export const findAuditAll = (f: AuditFilters) => AuditEvent.findAll({ where: auditWhere(f), order: [['id', 'DESC']] });
