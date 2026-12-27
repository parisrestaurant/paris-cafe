'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Lock, RefreshCw, Search, Shield, UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { useDialog } from '@/components/ConfirmDialog';
import { TableSkeletonRows } from '@/components/PageSkeletons';
import { LoyaltyAccount, UserProfile, UserRole } from '@/types';
import { formatDateTimeIST } from '@/lib/timezone';

interface UserRow extends UserProfile {
  loyalty: LoyaltyAccount | null;
}

const ROLE_LABELS: Record<'all' | UserRole, string> = {
  all: 'All',
  super_admin: 'Super Admin',
  admin: 'Admin',
  kitchen_staff: 'Kitchen',
  cafe_staff: 'Staff',
  customer: 'Customer',
};

const ROLE_FILTERS: Array<'all' | UserRole> = [
  'all',
  'super_admin',
  'admin',
  'kitchen_staff',
  'cafe_staff',
  'customer',
];

export function CustomersAdminTab() {
  const { profile, authFetch } = useAuth();
  const { showToast } = useToast();
  const { confirm } = useDialog();

  const isSuperAdmin = profile?.role === 'super_admin';

  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [assigningStaff, setAssigningStaff] = useState(false);

  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<
    'admin' | 'kitchen_staff' | 'cafe_staff' | 'super_admin'
  >('kitchen_staff');

  const loadUsers = useCallback(async () => {
    setErrorMsg(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await authFetch('/api/admin/users', {
        cache: 'no-store',
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.error || `Failed to load directory (${res.status})`;
        setErrorMsg(msg);
        return;
      }
      setUsers(Array.isArray(data.users) ? data.users : []);
    } catch (err) {
      setErrorMsg(
        (err as { name?: string })?.name === 'AbortError'
          ? 'Loading directory timed out. Please tap Retry.'
          : 'Could not reach the user directory service.'
      );
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadUsers();
    }, 0);
    return () => clearTimeout(t);
  }, [loadUsers]);

  const handleUpdateUser = async (
    user: UserRow,
    patch: { role?: UserRole; status?: 'active' | 'suspended' }
  ) => {
    if (patch.role && !isSuperAdmin) {
      showToast('Only a Super Admin can assign or change roles.', 'error');
      return;
    }

    if (patch.status === 'suspended') {
      const ok = await confirm({
        title: 'Suspend Account?',
        message: `Suspend ${user.displayName}'s account? They will not be able to place orders or collect stamps until reactivated.`,
        confirmLabel: 'Suspend',
        tone: 'danger',
      });
      if (!ok) return;
    }

    setUpdatingUid(user.uid);
    try {
      const res = await authFetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid: user.uid, ...patch }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Update failed', 'error');
        return;
      }
      showToast(`Updated ${user.displayName}`, 'success');
      await loadUsers();
    } catch {
      showToast('Failed to update user', 'error');
    } finally {
      setUpdatingUid(null);
    }
  };

  const handlePreRegisterStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || assigningStaff) return;
    setAssigningStaff(true);
    try {
      const res = await authFetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'preregister_staff',
          email: staffEmail.trim(),
          displayName: staffName.trim(),
          role: staffRole,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || 'Failed to assign staff role', 'error');
        return;
      }
      setStaffEmail('');
      setStaffName('');
      showToast('Staff role assigned', 'success');
      await loadUsers();
    } catch {
      showToast('Failed to assign staff role', 'error');
    } finally {
      setAssigningStaff(false);
    }
  };

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { all: users.length };
    for (const u of users) {
      counts[u.role] = (counts[u.role] || 0) + 1;
    }
    return counts;
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return `${u.displayName} ${u.email} ${u.phoneNumber || ''} ${u.role}`
        .toLowerCase()
        .includes(q);
    });
  }, [users, search, roleFilter]);

  return (
    <div className="space-y-6">
      {/* Role Assignment Section — Super Admin Only */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#45030D] shrink-0" />
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12]">
              Assign Staff / Kitchen Role by Email
            </h2>
          </div>
          {!isSuperAdmin && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EAD0AE] px-3 py-1 text-[11px] font-semibold text-[#6A4B42]">
              <Lock className="w-3 h-3" />
              Super Admin Only
            </span>
          )}
        </div>

        {isSuperAdmin ? (
          <form onSubmit={handlePreRegisterStaff} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="email"
              required
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              placeholder="staff@pariscafecoorg.in"
              className="min-w-0 rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm"
            />
            <input
              type="text"
              required
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Staff Name"
              className="min-w-0 rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm"
            />
            <select
              value={staffRole}
              onChange={(e) =>
                setStaffRole(
                  e.target.value as 'admin' | 'kitchen_staff' | 'cafe_staff' | 'super_admin'
                )
              }
              className="min-w-0 rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm"
            >
              <option value="kitchen_staff">Kitchen Staff (KOT)</option>
              <option value="cafe_staff">Cafe Staff (Loyalty Desk)</option>
              <option value="admin">Admin</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <button
              type="submit"
              disabled={assigningStaff}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#45030D] px-5 py-2.5 text-xs font-semibold text-[#FCF5EB] disabled:opacity-60"
            >
              {assigningStaff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {assigningStaff ? 'Assigning...' : 'Assign Role'}
            </button>
          </form>
        ) : (
          <p className="rounded-2xl border border-[#8C5214]/15 bg-[#F5DFC2]/45 px-4 py-3 text-xs text-[#6A4B42]">
            Role assignment and role changes are restricted to <strong>Super Admin</strong> accounts. You can still view the directory and manage customer account status.
          </p>
        )}
      </section>

      {/* Directory */}
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#2B0E12]">
              Customers &amp; Team Directory ({users.length})
            </h2>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setLoading(true);
                loadUsers();
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/60 px-2.5 py-1 text-[11px] font-semibold text-[#45030D] hover:bg-[#F5DFC2] disabled:opacity-50"
              title="Refresh & sync Firebase users"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>

          <div className="relative w-full sm:w-auto">
            <Search className="w-4 h-4 text-[#6A4B42] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email..."
              className="w-full sm:w-60 rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/50 pl-9 pr-4 py-2 text-xs"
            />
          </div>
        </div>

        {/* Role Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {ROLE_FILTERS.map((role) => {
            const active = roleFilter === role;
            const count = roleCounts[role] || 0;
            return (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`shrink-0 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#45030D] text-[#FCF5EB]'
                    : 'border border-[#8C5214]/20 bg-[#F5DFC2]/50 text-[#2B0E12] hover:border-[#45030D]'
                }`}
              >
                <span>{ROLE_LABELS[role]}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none ${
                    active ? 'bg-[#FCF5EB]/20 text-[#FCF5EB]' : 'bg-[#FCF5EB] text-[#8C5214]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {errorMsg}
            </span>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                loadUsers();
              }}
              className="rounded-full bg-red-700 px-3 py-1 text-[11px] font-semibold text-white"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <TableSkeletonRows rows={5} cols={5} />
        ) : filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#6A4B42]">
            {errorMsg ? 'Unable to load directory right now.' : 'No matching users found.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#8C5214]/15 text-[#8C5214] uppercase">
                <tr>
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Mobile Number</th>
                  <th className="py-2.5 pr-4">Loyalty</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5">Account Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#8C5214]/10">
                {filtered.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 pr-4">
                      <span className="font-semibold text-[#2B0E12] block">
                        {u.displayName}
                      </span>
                      <span className="text-[#6A4B42]">{u.email}</span>
                      <span className="block text-[10px] text-[#6A4B42]">
                        Joined {formatDateTimeIST(u.createdAt)}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono whitespace-nowrap">
                      {u.phoneNumber ? (
                        <span className="text-[#45030D] font-semibold">
                          {u.phoneNumber}
                        </span>
                      ) : (
                        <span className="text-[#6A4B42]">Not provided</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {u.loyalty ? (
                        <span>
                          {u.loyalty.currentCycleStamps} active ·{' '}
                          {u.loyalty.lifetimeStamps} total ·{' '}
                          {u.loyalty.lifetimeRedemptions} redeemed
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {isSuperAdmin ? (
                        <select
                          value={u.role}
                          disabled={u.uid === profile?.uid || updatingUid === u.uid}
                          onChange={(e) =>
                            handleUpdateUser(u, { role: e.target.value as UserRole })
                          }
                          className="rounded-lg border border-[#8C5214]/25 bg-[#F5DFC2] px-2.5 py-1 text-xs font-semibold disabled:opacity-50"
                        >
                          <option value="customer">Customer</option>
                          <option value="cafe_staff">Cafe Staff</option>
                          <option value="kitchen_staff">Kitchen Staff</option>
                          <option value="admin">Admin</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EAD0AE]/70 px-2.5 py-1 text-[11px] font-semibold text-[#2B0E12]">
                          {ROLE_LABELS[u.role]}
                        </span>
                      )}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={u.uid === profile?.uid || updatingUid === u.uid}
                        onClick={() =>
                          handleUpdateUser(u, {
                            status: u.status === 'active' ? 'suspended' : 'active',
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold disabled:opacity-40 ${
                          u.status === 'active'
                            ? 'bg-[#B16A10]/20 text-[#45030D]'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {updatingUid === u.uid ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Shield className="w-3 h-3" />
                        )}
                        {u.status === 'active' ? 'Active' : 'Suspended'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
