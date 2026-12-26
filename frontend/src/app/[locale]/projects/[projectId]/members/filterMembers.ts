import { AUDITOR_ROLE, memberRoles } from '@/config/selection';
import type { MemberType } from '@/types/user';

// an auditor only reads, whatever its project role says
const hasRole = (member: MemberType, role: number) => member.User.role !== AUDITOR_ROLE && member.role === role;

/** Members whose name or email has the text; `role` null keeps every role. */
export function filterMembers(members: MemberType[], text: string, role: number | null) {
  const term = text.trim().toLowerCase();
  return members.filter(
    (member) =>
      (role === null || hasRole(member, role)) &&
      [member.User.username, member.User.email].some((value) => value.toLowerCase().includes(term))
  );
}

/** How many members have each role, in the order of `memberRoles`. */
export const roleCounts = (members: MemberType[]) =>
  memberRoles.map((_, role) => members.filter((member) => hasRole(member, role)).length);
