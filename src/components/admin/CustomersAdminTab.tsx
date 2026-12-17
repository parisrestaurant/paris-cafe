'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, RefreshCw, Search, Shield, UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/Toast';
import { TableSkeletonRows } from '@/components/PageSkeletons';
import { LoyaltyAccount, UserProfile, UserRole } from '@/types';
import { formatDateTimeIST } from '@/lib/timezone';

interface UserRow extends UserProfile {
  loyalty: LoyaltyAccount | null;
}

export function CustomersAdminTab() {
  const { profile, getToken } = useAuth();
  const { showToast } = useToast();

  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingUid, setUpdatingUid] = useState<string | null>(null);
  const [assigningStaff, setAssigningStaff] = useState(false);

  const [staffEmail, setStaffEmail] = useState('');
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState<
    'admin' | 'kitchen_staff' | 'cafe_staff' | 'super_admin'
  >('kitchen_staff');

  const loadUsers = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      if (active) setLoading(false);
    }, 8000);

    (async () => {
      try {
        const token = await getToken();
        if (!token || !active) return;
        const res = await fetch('/api/admin/users', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (res.ok && active) {
          const data = await res.json();
          setUsers(data.users || []);
        }
      } catch {
        // ignore abort/network error
      } finally {
        clearTimeout(timer);
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [getToken]);

  const handleUpdateUser = async (
    user: UserRow,
    patch: { role?: UserRole; status?: 'active' | 'suspended' }
  ) => {
    if (
      patch.status === 'suspended' &&
      !window.confirm(`Suspend ${user.displayName}'s account?`)
    ) {
      return;
    }
    setUpdatingUid(user.uid);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ uid: user.uid, ...patch }),
      });
      const data = await res.json();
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
    setAssigningStaff(true);
    try {
      const token = await getToken();
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'preregister_staff',
          email: staffEmail.trim(),
          displayName: staffName.trim(),
          role: staffRole,
        }),
      });
      const data = await res.json();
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (!q) return true;
      return `${u.displayName} ${u.email} ${u.phoneNumber || ''} ${u.role}`
        .toLowerCase()
        .includes(q);
    });
  }, [users, search]);

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-[#45030D]" />
          <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
            Assign Staff / Kitchen Role by Email
          </h2>
        </div>
        <form onSubmit={handlePreRegisterStaff} className="grid gap-3 sm:grid-cols-4">
          <input
            type="email"
            required
            value={staffEmail}
            onChange={(e) => setStaffEmail(e.target.value)}
            placeholder="staff@pariscafecoorg.in"
            className="rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm"
          />
          <input
            type="text"
            required
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            placeholder="Staff Name"
            className="rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm"
          />
          <select
            value={staffRole}
            onChange={(e) =>
              setStaffRole(
                e.target.value as 'admin' | 'kitchen_staff' | 'cafe_staff' | 'super_admin'
              )
            }
            className="rounded-xl border border-[#8C5214]/25 bg-[#F5DFC2]/50 px-3.5 py-2.5 text-sm"
          >
            <option value="kitchen_staff">Kitchen Staff (KOT)</option>
            <option value="cafe_staff">Cafe Staff (Loyalty Desk)</option>
            <option value="admin">Admin</option>
            {profile?.role === 'super_admin' && (
              <option value="super_admin">Super Admin</option>
            )}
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
      </section>

      <section className="rounded-3xl border border-[#8C5214]/20 bg-[#FCF5EB] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-2xl font-semibold text-[#2B0E12]">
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
          <div className="relative">
            <Search className="w-4 h-4 text-[#6A4B42] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email..."
              className="rounded-full border border-[#8C5214]/25 bg-[#F5DFC2]/50 pl-9 pr-4 py-2 text-xs"
            />
          </div>
        </div>

        {loading ? (
          <TableSkeletonRows rows={5} cols={5} />
        ) : filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#6A4B42]">
            No matching users found.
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
                    <td className="py-3 pr-4 font-mono">
                      {u.phoneNumber ? (
                        <span className="text-[#45030D] font-semibold">
                          {u.phoneNumber}
                        </span>
                      ) : (
                        <span className="text-[#6A4B42]">Not provided</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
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
                    <td className="py-3 pr-4">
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
                        {profile?.role === 'super_admin' && (
                          <option value="super_admin">Super Admin</option>
                        )}
                      </select>
                    </td>
                    <td className="py-3">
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
