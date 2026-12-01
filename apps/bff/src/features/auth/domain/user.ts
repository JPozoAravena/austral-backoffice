export const ROLES = ['ANALYST', 'OPERATOR', 'SUPERVISOR', 'AUDITOR'] as const;

export type Role = (typeof ROLES)[number];

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  passwordHash: string;
}

export type PublicUser = Pick<User, 'id' | 'email' | 'name' | 'role'>;

export function toPublicUser(user: User): PublicUser {
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}
