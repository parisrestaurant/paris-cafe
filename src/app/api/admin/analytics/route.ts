import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { handleApiError, requireRole } from '@/lib/server/auth';
import {
  AuditLogEntry,
  CafeOrder,
  RewardRedemption,
  StampTransaction,
  UserProfile,
} from '@/types';
import { getDayKey } from '@/lib/utils';

export async function GET(request: NextRequest) {
  try {
    await requireRole(request, ['super_admin', 'admin']);
    const daysParam = Number(request.nextUrl.searchParams.get('days') || '7');
    const days = [1, 7, 30, 90].includes(daysParam) ? daysParam : 7;

    const db = getAdminDb();
    const [ordersSnap, usersSnap, stampsSnap, redemptionsSnap, auditSnap] =
      await Promise.all([
        db.collection('orders').orderBy('createdAt', 'desc').limit(500).get(),
        db.collection('users').get(),
        db.collection('stamp_transactions').orderBy('createdAt', 'desc').limit(400).get(),
        db.collection('reward_redemptions').orderBy('unlockedAt', 'desc').limit(200).get(),
        db.collection('audit_logs').orderBy('createdAt', 'desc').limit(80).get(),
      ]);

    const orders = ordersSnap.docs.map((d) => d.data() as CafeOrder);
    const users = usersSnap.docs.map((d) => d.data() as UserProfile);
    const stampTransactions = stampsSnap.docs.map((d) => d.data() as StampTransaction);
    const redemptions = redemptionsSnap.docs.map((d) => d.data() as RewardRedemption);
    const auditLogs = auditSnap.docs.map((d) => d.data() as AuditLogEntry);

    const todayKey = getDayKey(new Date(), 'Asia/Kolkata');
    const cutoffDate = new Date(Date.now() - days * 86_400_000);

    const filteredOrders = orders.filter((o) => new Date(o.createdAt) >= cutoffDate);
    const todaysOrders = orders.filter(
      (o) => getDayKey(new Date(o.createdAt), 'Asia/Kolkata') === todayKey
    );

    const activeStatuses = ['Received', 'Accepted', 'Preparing', 'Ready'];
    const activeOrders = orders.filter((o) => activeStatuses.includes(o.status));
    const completedOrders = filteredOrders.filter((o) => o.status === 'Completed');

    const revenue = filteredOrders
      .filter((o) => o.status !== 'Cancelled')
      .reduce((sum, o) => sum + (o.totalAmount || 0), 0);

    const newCustomers = users.filter(
      (u) => u.role === 'customer' && new Date(u.createdAt) >= cutoffDate
    );

    const stampsIssued = stampTransactions
      .filter((t) => t.delta > 0 && new Date(t.createdAt) >= cutoffDate)
      .reduce((sum, t) => sum + t.delta, 0);

    const rewardsRedeemed = redemptions.filter(
      (r) =>
        r.status === 'redeemed' &&
        r.redeemedAt &&
        new Date(r.redeemedAt) >= cutoffDate
    ).length;

    // Popular menu items aggregation
    const itemMap = new Map<string, { name: string; count: number; revenue: number }>();
    for (const order of filteredOrders) {
      if (order.status === 'Cancelled') continue;
      for (const item of order.items || []) {
        const prev = itemMap.get(item.menuItemId) || {
          name: item.name,
          count: 0,
          revenue: 0,
        };
        prev.count += item.quantity;
        prev.revenue += item.lineTotal;
        itemMap.set(item.menuItemId, prev);
      }
    }
    const popularItems = Array.from(itemMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Daily trend series for chart
    const dailySeries: Array<{ date: string; orders: number; revenue: number }> = [];
    for (let i = Math.min(days, 14) - 1; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86_400_000);
      const dk = getDayKey(d, 'Asia/Kolkata');
      const dayOrders = orders.filter(
        (o) =>
          o.status !== 'Cancelled' &&
          getDayKey(new Date(o.createdAt), 'Asia/Kolkata') === dk
      );
      dailySeries.push({
        date: dk.slice(5),
        orders: dayOrders.length,
        revenue: Math.round(dayOrders.reduce((s, o) => s + o.totalAmount, 0)),
      });
    }

    // Suspicious loyalty activity flags: manual adjustments or high daily velocity
    const suspiciousActivity = stampTransactions
      .filter((t) => t.type !== 'earn' || Math.abs(t.delta) > 1)
      .slice(0, 15);

    return NextResponse.json({
      kpis: {
        totalOrders: filteredOrders.length,
        todaysOrders: todaysOrders.length,
        activeOrders: activeOrders.length,
        completedOrders: completedOrders.length,
        totalCustomers: users.filter((u) => u.role === 'customer').length,
        newCustomers: newCustomers.length,
        loyaltyStampsIssued: stampsIssued,
        rewardsRedeemed,
        revenue: Math.round(revenue * 100) / 100,
      },
      popularItems,
      dailySeries,
      stampTransactions: stampTransactions.slice(0, 40),
      suspiciousActivity,
      auditLogs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
