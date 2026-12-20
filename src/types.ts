export type MenuSource = 'id-main' | 'chaat';

export type SpiceLevel = 'mild' | 'medium' | 'spicy';

export interface TimeWindow {
  startHour: number;
  startMin?: number;
  endHour: number;
  endMin?: number;
}

export interface MenuAddon {
  id: string;
  name: string;
  price: number;
}

export interface MenuItem {
  id: string;
  source: MenuSource;
  category: string;
  name: string;
  price: number;
  image: string;
  shortDesc?: string;
  spiceLevel?: SpiceLevel;
  description?: string;
  availabilityLabel?: string;
  timeWindows?: TimeWindow[];
  addons?: MenuAddon[];
  isVeg: boolean;
  isSignature?: boolean;
  isAvailable?: boolean;
}

export interface CartItem {
  key: string;
  item: MenuItem;
  quantity: number;
  selectedAddons: MenuAddon[];
}

export type OrderStatus = 'received' | 'kitchen' | 'delivered';

export interface LoyaltyInfo {
  name?: string;
  phone?: string;
  eligible: boolean;
}

export interface OrderItemSummary {
  itemId: string;
  name: string;
  category: string;
  source: MenuSource;
  image: string;
  quantity: number;
  unitPrice: number;
  addons?: string[];
  lineTotal: number;
}

export interface Order {
  id: string;
  tableNumber: string;
  tableOrderNumber: number;
  displayOrderNo: string;
  guestCount?: number;
  sessionId?: string;
  items: OrderItemSummary[];
  totalAmount: number;
  status: OrderStatus;
  notes?: string;
  loyalty?: LoyaltyInfo;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface TableSession {
  id: string;
  tableNumber: string;
  guestCount: number;
  customerName?: string;
  checkInAt: string;
  checkOutAt?: string;
  status: 'in' | 'out';
  orderIds: string[];
  totalSpent: number;
}

export interface TableInfo {
  number: string;
  label: string;
  token: string;
  zone: string;
  seats: number;
  isActive?: boolean;
}

export type TableShape = 'rect' | 'round' | 'booth';

export type WallId = 'AB' | 'BC' | 'CD' | 'AD';

export interface FloorTable extends TableInfo {
  x: number; // Center X in meters (0..16)
  y: number; // Center Y in meters (0..10)
  width: number; // Width in meters
  depth: number; // Depth in meters
  rotation: number; // Degrees (0 = parallel to A-B, 90 = parallel to A-D/B-C, 10.62 = parallel to C-D)
  shape: TableShape;
  alignedWall?: WallId | null;
  isLocked?: boolean;
}

export interface RestaurantSettings {
  id: string;
  name: string;
  tagline: string;
  taxNote: string;
  openHour: number;
  openMin: number;
  closeHour: number;
  closeMin: number;
  loyaltyMinBill: number;
  loyaltyPointsDivisor: number;
  loyaltyRules: string[];
}

export interface MenuCategoryRecord {
  id: string;
  name: string;
  source: MenuSource;
  coverImage: string;
  displayOrder: number;
  isActive: boolean;
}

export interface LoyaltyMember {
  phone: string;
  name: string;
  points: number;
  visitsCount: number;
  totalSpend: number;
  updatedAt?: string;
}

export type OwnerTimeframe = 'today' | 'yesterday' | 'week';

export interface HourlyPoint {
  hourLabel: string;
  customersIn: number;
  sales: number;
}

export type StaffRole = 'manager' | 'owner';

export interface StaffProfile {
  userId: string;
  email: string;
  fullName: string;
  role: StaffRole;
}
