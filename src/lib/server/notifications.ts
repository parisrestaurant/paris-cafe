import { Transaction } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase/admin';
import { AppNotification, AppNotificationType, OrderStatus } from '@/types';

export interface CreateNotificationInput {
  userId?: string;
  targetRole?: 'kitchen_staff' | 'admin' | 'cafe_staff' | 'customer';
  type: AppNotificationType;
  title: string;
  message: string;
  href?: string;
  orderId?: string;
  createdAt?: string;
}

export function buildNotificationDoc(input: CreateNotificationInput): AppNotification {
  const db = getAdminDb();
  const ref = db.collection('notifications').doc();
  return {
    id: ref.id,
    ...(input.userId ? { userId: input.userId } : {}),
    ...(input.targetRole ? { targetRole: input.targetRole } : {}),
    type: input.type,
    title: input.title,
    message: input.message,
    ...(input.href ? { href: input.href } : {}),
    ...(input.orderId ? { orderId: input.orderId } : {}),
    readBy: [],
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

export function addNotificationInTx(tx: Transaction, input: CreateNotificationInput): void {
  const db = getAdminDb();
  const doc = buildNotificationDoc(input);
  tx.set(db.collection('notifications').doc(doc.id), doc);
}

export async function createNotification(input: CreateNotificationInput): Promise<AppNotification> {
  const db = getAdminDb();
  const doc = buildNotificationDoc(input);
  await db.collection('notifications').doc(doc.id).set(doc);
  return doc;
}

export function buildOrderStatusNotificationCopy(
  orderNumber: string,
  status: OrderStatus,
  reason?: string
): { type: AppNotificationType; title: string; message: string } {
  if (status === 'Ready') {
    return {
      type: 'order_ready',
      title: `Order ${orderNumber} Is Ready!`,
      message: 'Freshly prepared and ready at the pass / table service.',
    };
  }
  if (status === 'Accepted') {
    return {
      type: 'order_status',
      title: `Order ${orderNumber} Accepted`,
      message: 'Paris Cafe kitchen confirmed your order.',
    };
  }
  if (status === 'Preparing') {
    return {
      type: 'order_status',
      title: `Preparing ${orderNumber}`,
      message: 'Our kitchen & espresso bar are crafting your order now.',
    };
  }
  if (status === 'Completed') {
    return {
      type: 'order_status',
      title: `Order ${orderNumber} Completed`,
      message: 'Thank you for dining with Paris Cafe, Madikeri!',
    };
  }
  if (status === 'Cancelled') {
    return {
      type: 'order_status',
      title: `Order ${orderNumber} Cancelled`,
      message: reason ? `Reason: ${reason}` : 'This order was cancelled by the kitchen.',
    };
  }
  return {
    type: 'order_status',
    title: `Order ${orderNumber} Sent to Kitchen`,
    message: 'Waiting for kitchen confirmation.',
  };
}
