import { QueryTypes } from 'sequelize';
import { sequelize } from '../db.js';
import type { User } from '../models/index.js';
import type { ItemKind } from './numbers.js';
import { visibleProjects } from './projects.js';

export interface SearchHit {
  id: number;
  /** The readable ID (HC-TC-7); a project's key. */
  ref: string | null;
  title: string;
  projectId: number;
  projectName: string;
}

export interface CaseHit extends SearchHit {
  /** The address of a case's page needs it. */
  folderId: number;
}

export interface SearchResult {
  projects: SearchHit[];
  cases: CaseHit[];
  plans: SearchHit[];
  runs: SearchHit[];
}

const MIN_LENGTH = 2;
const SHOWN = 5;

/** Items of the projects the user's list shows, by title or exact ID; the item with that ID comes first, then the newest. */
export async function search(user: User, text: string): Promise<SearchResult> {
  const term = text.trim();
  const ids = term.length < MIN_LENGTH ? [] : (await visibleProjects(user)).map((p) => p.id);
  if (ids.length === 0) return { projects: [], cases: [], plans: [], runs: [] };

  // title and ref are fixed SQL, never user text
  const find = <T extends SearchHit>(from: string, title: string, ref: string, more = '') =>
    sequelize.query<T>(
      `SELECT x.id, ${ref} AS ref, ${title} AS title, p.id AS "projectId", p.name AS "projectName"${more}
       FROM ${from}
       WHERE p.id IN (:ids) AND (${title} ILIKE :like OR ${ref} = :ref)
       ORDER BY (${ref} = :ref) DESC, x.id DESC LIMIT ${SHOWN}`,
      {
        replacements: { ids, like: `%${term.replace(/[\\%_]/g, '\\$&')}%`, ref: term.toUpperCase() },
        type: QueryTypes.SELECT,
      }
    );
  const itemRef = (kind: ItemKind) => `p.key || '-${kind}-' || x.number`;
  const inProject = (table: string) => `${table} x JOIN projects p ON p.id = x."projectId" AND x."deletedAt" IS NULL`;
  const [projects, cases, plans, runs] = await Promise.all([
    find('projects x JOIN projects p ON p.id = x.id', 'x.name', 'x.key'),
    find<CaseHit>(
      `cases x JOIN folders f ON f.id = x."folderId" AND f."deletedAt" IS NULL AND x."deletedAt" IS NULL
       JOIN projects p ON p.id = f."projectId"`,
      'x.title',
      itemRef('TC'),
      ', f.id AS "folderId"'
    ),
    find(inProject('plans'), 'x.title', itemRef('TP')),
    find(inProject('runs'), 'x.name', itemRef('TR')),
  ]);
  return { projects, cases, plans, runs };
}
