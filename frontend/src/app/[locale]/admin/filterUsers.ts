import type { UserType } from '@/types/user';

/** Users whose name or email has the text; `role` null keeps every role. */
export function filterUsers(users: UserType[], text: string, role: number | null) {
  const term = text.trim().toLowerCase();
  return users.filter(
    (user) =>
      (role === null || user.role === role) &&
      [user.username, user.email].some((value) => value.toLowerCase().includes(term))
  );
}
