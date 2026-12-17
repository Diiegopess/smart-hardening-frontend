import type { AuthUser } from './auth.types';

export function logSuccessfulLogin(user: Pick<AuthUser, 'id' | 'full_name'>): void {
  console.info('[AUTH_LOGIN_SUCCESS]', {
    user_id: user.id,
    username: user.full_name,
  });
}
