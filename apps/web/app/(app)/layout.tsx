import { headers } from 'next/headers';
import { auth } from '@healer/api/src/infra/lib/auth';
import { AppShell } from '@/components/layout/app-shell';
import type { AvatarUser } from '@/components/layout/avatar-dropdown';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let initialUser: AvatarUser | null = null;

  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (session?.user) {
      const user = session.user as AvatarUser;
      initialUser = {
        id: user.id,
        name: user.name ?? null,
        email: user.email ?? null,
        image: user.image ?? null,
        role: user.role ?? null,
      };
    }
  } catch {
    initialUser = null;
  }

  return (
    <AppShell initialUser={initialUser}>
      {children}
    </AppShell>
  );
}
