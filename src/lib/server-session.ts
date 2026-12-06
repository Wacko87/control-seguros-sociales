import { cookies } from 'next/headers';
import { AUTH_COOKIE_NAME, verifyTokenToUser } from './auth';
import type { AppUser } from './types';

export async function getServerSessionUser(): Promise<AppUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    return await verifyTokenToUser(token);
  } catch {
    return null;
  }
}
