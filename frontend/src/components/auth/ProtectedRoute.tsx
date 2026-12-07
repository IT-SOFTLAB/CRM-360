'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useCRM } from '@/context/CRMContext';

export default function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, authReady } = useCRM();
  const router = useRouter();
  const loginurl = String(process.env.NEXT_PUBLIC_LOGIN_URL || 'https://crm.itsoftlab360.com/login')

   useEffect(() => {
    if (authReady && !user) {
      window.location.href = loginurl;
    }
  }, [authReady, user, router]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading...
      </div>
    );
  }

  if (!user) return null;

  return <>{children}</>;
}