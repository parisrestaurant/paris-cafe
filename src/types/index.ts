export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'kitchen_staff'
  | 'cafe_staff'
  | 'customer';

export type AccountStatus = 'active' | 'suspended';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  phoneNumber: string | null;
  phoneVerified: boolean;
  role: UserRole;
  status: AccountStatus;
  dismissedNotificationIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CustomizationOption {
  id: string;
  label: string;
  priceDelta: number;
  petpoojaAddonId?: string;
}

export interface CustomizationGroup {
  id: string;
  name: string;
  required: boolean;
  maxSelect: number;
  options: CustomizationOption[];
}

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  isVeg: boolean;
  isAvailable: boolean;
  isSoldOut: boolean;
  isFeatured: boolean;
  isSpecial: boolean;
  offerBadge: string;
  customizations: CustomizationGroup[];
  petpoojaItemId?: string;
  petpoojaVariationId?: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus =
  | 'Received'
  | 'Accepted'
  | 'Preparing'
  | 'Ready'
  | 'Completed'
  | 'Cancelled';

export type OrderType = 'dine_in' | 'takeaway';

export interface SelectedCustomization {
  groupId: string;
  groupName: string;
  optionId: string;
  optionLabel: string;
  priceDelta: number;
}

export interface OrderLineItem {
  menuItemId: string;
  name: string;
  imageUrl: string;
  isVeg: boolean;
  quantity: number;
  unitPrice: number;
  customizationTotal: number;
  lineTotal: number;
  selectedCustomizations: SelectedCustomization[];
  cancelledCustomizations?: SelectedCustomization[];
  cancelled?: boolean;
  cancelReason?: string;
  notes?: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  changedAt: string;
  changedByUid: string;
  changedByName: string;
  reason?: string;
}

export type PosMode = 'native' | 'petpooja';

export interface PetpoojaConfig {
  enabled: boolean;
  environment: 'sandbox' | 'production';
  apiBaseUrl: string;
  restID: string;
  appKey: string;
  appSecret: string;
  accessToken: string;
  webhookSecret: string;
  muteNativeKotRingWhenPetpooja: boolean;
  updatedAt: string;
}

export type OrderSource = 'online' | 'manual_pos';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'other';
export type PaymentStatus = 'unpaid' | 'paid';

export interface CafeOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  orderType: OrderType;
  tableNumber?: string;
  tableVerifiedByQr?: boolean;
  notes?: string;
  items: OrderLineItem[];
  subtotal: number;
  discountAmount?: number;
  discountReason?: string;
  taxPercentage: number;
  taxAmount: number;
  serviceChargePercentage: number;
  serviceChargeAmount: number;
  packagingChargeAmount: number;
  totalAmount: number;
  status: OrderStatus;
  source?: OrderSource;
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  paidAt?: string;
  guestCount?: number;
  tableReleasedAt?: string;
  staffUid?: string;
  staffName?: string;
  kotPrintCount?: number;
  billPrintCount?: number;
  posMode?: PosMode;
  petpoojaOrderId?: string;
  petpoojaSyncStatus?: 'not_applicable' | 'pending' | 'synced' | 'failed';
  petpoojaSyncError?: string;
  petpoojaSyncedAt?: string;
  cancelReason?: string;
  idempotencyKey: string;
  statusHistory: OrderStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface KotTicket {
  id: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  batchNumber?: number;
  source?: OrderSource;
  customerName: string;
  customerPhone: string;
  orderType: OrderType;
  tableNumber?: string;
  tableVerifiedByQr?: boolean;
  notes?: string;
  items: OrderLineItem[];
  status: OrderStatus;
  posMode?: PosMode;
  petpoojaOrderId?: string;
  petpoojaSyncStatus?: 'not_applicable' | 'pending' | 'synced' | 'failed';
  petpoojaSyncError?: string;
  cancelReason?: string;
  assignedStaffId?: string;
  assignedStaffName?: string;
  createdAt: string;
  updatedAt: string;
  acceptedAt?: string;
  preparingAt?: string;
  readyAt?: string;
  completedAt?: string;
}

export interface LoyaltyAccount {
  userId: string;
  customerName: string;
  customerPhone: string | null;
  totalStamps: number;
  currentCycleStamps: number;
  cycleRewardUnlocked?: boolean;
  lifetimeStamps: number;
  lifetimeRedemptions: number;
  qrToken: string;
  qrTokenUpdatedAt: string;
  lastClaimAt: string | null;
  updatedAt: string;
}

export interface StampTransaction {
  id: string;
  userId: string;
  customerName: string;
  delta: number;
  type: 'earn' | 'manual_issue' | 'manual_reverse';
  staffId: string;
  staffName: string;
  reason?: string;
  oneTimeTokenId: string;
  dayKey: string;
  createdAt: string;
}

export interface LoyaltyReward {
  id: string;
  title: string;
  description: string;
  requiredStamps: number;
  rewardItemName: string;
  expiryDays: number;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface RewardRedemption {
  id: string;
  userId: string;
  customerName: string;
  customerPhone: string | null;
  rewardId: string;
  rewardTitle: string;
  rewardItemName: string;
  redemptionCode: string;
  qrPayload: string;
  status: 'unlocked' | 'redeemed' | 'expired';
  unlockedAt: string;
  expiresAt: string;
  redeemedAt?: string;
  redeemedByStaffId?: string;
  redeemedByStaffName?: string;
}

export type PrinterConnectionType =
  | 'browser_iframe'
  | 'local_bridge'
  | 'native_webview'
  | 'qz_tray';

export type PrintDensity = 'light' | 'normal' | 'dark';

export interface PrinterSettings {
  printerName: string;
  connectionType: PrinterConnectionType;
  paperWidthMm: 58 | 80;
  charWidth: number;
  printDensity: PrintDensity;
  autoCut: boolean;
  feedLinesAfter: number;
  logoEnabled: boolean;
  showCustomerPhoneOnKot: boolean;
  bridgeUrl: string;
  defaultKotPrinter: string;
  defaultBillPrinter: string;
  autoPrintKotOnAccept: boolean;
}

export type PrintJobType = 'kot' | 'bill' | 'test';

export type PrintStatus =
  | 'ready'
  | 'connecting'
  | 'printing'
  | 'printed'
  | 'unavailable'
  | 'failed';

export interface PrintJob {
  id: string;
  type: PrintJobType;
  referenceId: string;
  orderNumber: string;
  attempts: number;
  isReprint: boolean;
  status: PrintStatus;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

export interface CafeOffer {
  id: string;
  title: string;
  description: string;
  badge: string;
  isActive: boolean;
}

export interface CafeSettings {
  id: string;
  businessName: string;
  tagline: string;
  address: string;
  landmark: string;
  phone: string;
  instagramHandle: string;
  instagramUrl: string;
  googleMapsUrl: string;
  heroImageUrl: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  welcomeMessage: string;
  footerText: string;

  // Operations & Charges
  orderingEnabled: boolean;
  orderingPausedMessage?: string;
  menuAvailable: boolean;
  operatingHoursText: string;
  openTime: string;
  closeTime: string;
  currency: 'INR';
  timezone: string;
  taxPercentage: number;
  serviceChargePercentage: number;
  packagingChargeFlat: number;

  // KOT & POS Integration Mode
  posMode: PosMode;
  muteNativeKotRingWhenPetpooja?: boolean;
  kotSoundEnabled: boolean;
  kotAutoAccept: boolean;

  // Thermal Printer Settings
  printerSettings?: PrinterSettings;

  // Loyalty Rules
  loyaltyEnabled: boolean;
  maxStampsPerDay: number;
  minClaimIntervalMinutes: number;
  defaultRewardThreshold: number;
  defaultRewardItem: string;
  rewardExpiryDays: number;

  // Google Review Module
  reviewModuleEnabled: boolean;
  googleReviewUrl: string;
  googlePlaceId?: string;
  reviewHeadline: string;
  reviewInvitationText: string;
  reviewPromptTiming: 'after_order' | 'always' | 'manual';

  // Active Offers
  offers: CafeOffer[];
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface CafeTable {
  id: string;
  tableNumber: string;
  label?: string;
  qrCodeToken: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  cartLineId: string;
  menuItem: MenuItem;
  quantity: number;
  selectedCustomizations: SelectedCustomization[];
  notes?: string;
}

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
  fallbackToFirebase: boolean;
  updatedAt?: string;
}

export interface StorageAssetItem {
  key: string;
  url: string;
  size: number;
  lastModified: string;
  folder: 'menu' | 'branding';
  inUse: boolean;
  usedBy: string[];
}

export type AppNotificationType =
  | 'order_ready'
  | 'order_status'
  | 'order_item_cancelled'
  | 'loyalty_stamp'
  | 'reward_unlocked'
  | 'offer'
  | 'kot_new'
  | 'reminder';

export interface AppNotification {
  id: string;
  userId?: string;
  targetRole?: 'kitchen_staff' | 'admin' | 'cafe_staff' | 'customer';
  type: AppNotificationType;
  title: string;
  message: string;
  href?: string;
  orderId?: string;
  readBy: string[];
  clearedBy?: string[];
  createdAt: string;
  isPotential?: boolean;
}
