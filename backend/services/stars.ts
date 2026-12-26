import { QueryTypes } from 'sequelize';
import { sequelize } from '../db.js';
import type { User } from '../models/index.js';
import { visibleProjects } from './projects.js';

// A star is a person's own bookmark: it changes nothing of the project, so nothing is written to the audit trail.

/** The projects of the user's list they starred. */
export async function starredProjects(user: User): Promise<number[]> {
  const [stars, projects] = await Promise.all([
    sequelize.query<{ projectId: number }>('SELECT "projectId" FROM "projectStars" WHERE "userId" = :userId', {
      replacements: { userId: user.id },
      type: QueryTypes.SELECT,
    }),
    visibleProjects(user),
  ]);
  const visible = new Set(projects.map((p) => p.id));
  return stars.map((s) => s.projectId).filter((id) => visible.has(id));
}

export async function setStar(userId: number, projectId: number, on: boolean): Promise<void> {
  await sequelize.query(
    on
      ? 'INSERT INTO "projectStars" ("userId", "projectId") VALUES (:userId, :projectId) ON CONFLICT DO NOTHING'
      : 'DELETE FROM "projectStars" WHERE "userId" = :userId AND "projectId" = :projectId',
    { replacements: { userId, projectId } }
  );
}
