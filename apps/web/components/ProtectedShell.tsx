'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Sidebar, MobileSidebar } from '../components/sidebar';
import { Topbar } from '../components/topbar';
import { api } from '../lib/api';

export function ProtectedShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const token = api.loadToken();
    if (!token && pathname !== '/login') {
      router.replace('/login');
    }
  }, [pathname, router]);

  // Close the mobile drawer when the route changes (e.g. after navigating).
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  if (pathname === '/login') return <>{children}</>;
  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <MobileSidebar open={mobileNavOpen} onClose={() => setMobileNavOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenNav={() => setMobileNavOpen(true)} />
        <main className="flex-1 overflow-x-hidden p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
