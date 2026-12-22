import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { Loader2, Lock, LogOut, ShieldAlert } from 'lucide-react';
import {
  getCurrentStaffProfile,
  onStaffAuthStateChange,
  signInStaff,
  signOutStaff,
} from '../../services/authService';
import type { StaffProfile, StaffRole } from '../../types';

// Temporarily pause staff login screen for /manager and /owner.
// Set to false (and remove temp_auth_paused_* RLS policies) to re-enable login.
export const STAFF_AUTH_PAUSED = true;

interface StaffAuthGateProps {
  allowedRoles: StaffRole[];
  portalTitle: string;
  portalSubtitle: string;
  children: (ctx: { staff: StaffProfile; onSignOut: () => Promise<void> }) => ReactNode;
}

export function StaffAuthGate({
  allowedRoles,
  portalTitle,
  portalSubtitle,
  children,
}: StaffAuthGateProps) {
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const refreshProfile = async () => {
    try {
      const profile = await getCurrentStaffProfile();
      setStaff(profile);
    } catch {
      setStaff(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (STAFF_AUTH_PAUSED) return;
    refreshProfile();
    const unsub = onStaffAuthStateChange(() => {
      refreshProfile();
    });
    return () => unsub();
  }, []);

  if (STAFF_AUTH_PAUSED) {
    return (
      <>
        {children({
          staff: {
            userId: 'auth-paused',
            email: '',
            fullName: 'Staff',
            role: allowedRoles.includes('owner') ? 'owner' : 'manager',
          },
          onSignOut: async () => {},
        })}
      </>
    );
  }

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const profile = await signInStaff(email, password);
      setStaff(profile);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please check credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOutStaff();
    setStaff(null);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9F7] px-4">
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-black/[0.06] bg-white px-8 py-10 shadow-sm">
          <Loader2 className="h-7 w-7 animate-spin text-[#2E5D2C]" />
          <p className="text-xs font-semibold text-[#141915]">Verifying staff session...</p>
        </div>
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F9F7] px-4 py-10">
        <div className="animate-fade-in w-full max-w-md overflow-hidden rounded-3xl border border-black/[0.06] bg-white shadow-[0_20px_50px_rgba(20,25,21,0.1)]">
          <div className="bg-gradient-to-br from-[#1B3B1A] to-[#2E5D2C] px-6 py-7 text-center text-white">
            <div className="mx-auto flex h-12 w-16 items-center justify-center rounded-2xl bg-white/15 px-2 ring-1 ring-white/25">
              <img
                src="/images/id-logo-white.png?v=2"
                alt="iD"
                className="h-7 w-auto object-contain"
              />
            </div>
            <h1 className="font-display mt-3 text-2xl font-bold tracking-tight">{portalTitle}</h1>
            <p className="mt-1 text-xs font-medium text-white/80">{portalSubtitle}</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4 p-6">
            <div className="flex items-center gap-2 rounded-xl bg-[#F3F4F2] px-3.5 py-2.5 text-[11px] font-medium text-[#5A655D]">
              <Lock className="h-3.5 w-3.5 shrink-0 text-[#2E5D2C]" />
              <span>Authorized staff login required to access live operations.</span>
            </div>

            <div>
              <label
                htmlFor="staff-email"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#5A655D]"
              >
                Staff Email
              </label>
              <input
                id="staff-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@idvadapalani.com"
                className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F8F9F7] px-3.5 py-2.5 text-sm font-medium text-[#141915] focus:border-[#2E5D2C] focus:bg-white focus:outline-none transition"
              />
            </div>

            <div>
              <label
                htmlFor="staff-password"
                className="block text-[11px] font-bold uppercase tracking-wider text-[#5A655D]"
              >
                Password
              </label>
              <input
                id="staff-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="mt-1.5 w-full rounded-xl border border-black/[0.08] bg-[#F8F9F7] px-3.5 py-2.5 text-sm font-medium text-[#141915] focus:border-[#2E5D2C] focus:bg-white focus:outline-none transition"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2E5D2C] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1B3B1A] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing In...
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  Sign In to Portal
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!allowedRoles.includes(staff.role)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F9F7] px-4 py-10">
        <div className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-7 text-center shadow-xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h2 className="font-display mt-3 text-xl font-bold text-[#141915]">
            Insufficient Permissions
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#5A655D]">
            Signed in as <strong>{staff.email}</strong> (role:{' '}
            <span className="uppercase">{staff.role}</span>). This portal requires{' '}
            <strong>{allowedRoles.join(' / ')}</strong> privileges.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B3B1A] px-4 py-3 text-xs font-extrabold text-white hover:bg-[#2E5D2C] cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return <>{children({ staff, onSignOut: handleSignOut })}</>;
}
