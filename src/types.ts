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
}
