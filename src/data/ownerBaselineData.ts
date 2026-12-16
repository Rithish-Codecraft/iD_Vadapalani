export type OwnerTimeframe = 'today' | 'yesterday' | 'week';

export interface HourlyPoint {
  hourLabel: string;
  customersIn: number;
  sales: number;
}

export interface CategoryStat {
  category: string;
  source: 'id-main' | 'chaat';
  itemsSold: number;
  revenue: number;
}

export interface TopDishStat {
  itemId: string;
  name: string;
  category: string;
  image: string;
  units: number;
  revenue: number;
}

export interface HistoricalSession {
  id: string;
  tableNumber: string;
  guestCount: number;
  customerName?: string;
  checkInLabel: string;
  checkOutLabel: string;
  durationMins: number;
  orderCount: number;
  totalSpent: number;
}

export interface OwnerBaselineSnapshot {
  customersOut: number;
  avgDurationMins: number;
  baseOrders: number;
  baseRevenue: number;
  loyaltyBills: number;
  hourly: HourlyPoint[];
  categories: CategoryStat[];
  topDishes: TopDishStat[];
  recentOutSessions: HistoricalSession[];
}

export const OWNER_BASELINES: Record<OwnerTimeframe, OwnerBaselineSnapshot> = {
  today: {
    customersOut: 142,
    avgDurationMins: 38,
    baseOrders: 54,
    baseRevenue: 24890,
    loyaltyBills: 46,
    hourly: [
      { hourLabel: '10 AM', customersIn: 18, sales: 2650 },
      { hourLabel: '11 AM', customersIn: 24, sales: 3420 },
      { hourLabel: '12 PM', customersIn: 31, sales: 5180 },
      { hourLabel: '1 PM', customersIn: 36, sales: 6490 },
      { hourLabel: '2 PM', customersIn: 22, sales: 3810 },
      { hourLabel: '3 PM', customersIn: 11, sales: 1640 },
      { hourLabel: '4 PM', customersIn: 14, sales: 1700 },
    ],
    categories: [
      { category: 'Crisp Dosas', source: 'id-main', itemsSold: 42, revenue: 7940 },
      { category: 'Combos & Lunch', source: 'id-main', itemsSold: 29, revenue: 6410 },
      { category: 'Soft Idlis', source: 'id-main', itemsSold: 38, revenue: 4460 },
      { category: 'Chaat', source: 'chaat', itemsSold: 26, revenue: 3120 },
      { category: 'Beverages', source: 'id-main', itemsSold: 34, revenue: 2960 },
    ],
    topDishes: [
      {
        itemId: 'ID-012',
        name: 'Ghee Podi Dosa',
        category: 'Crisp Dosas',
        image: '/images/dishes/masala-podi-dosa.webp',
        units: 19,
        revenue: 4180,
      },
      {
        itemId: 'ID-031',
        name: 'Mini Meals',
        category: 'Combos & Lunch',
        image: '/images/dishes/mini-meals.webp',
        units: 15,
        revenue: 3975,
      },
      {
        itemId: 'ID-002',
        name: 'Mini Sambar Idli (15 Pcs)',
        category: 'Soft Idlis',
        image: '/images/dishes/mini-sambar-idli.webp',
        units: 21,
        revenue: 3045,
      },
      {
        itemId: 'CHT-007',
        name: 'Bombay Spl. Pav Bhaji',
        category: 'Chaat',
        image: '/images/dishes/pav-bhaji.webp',
        units: 14,
        revenue: 2240,
      },
      {
        itemId: 'ID-038',
        name: 'Traditional Filter Coffee',
        category: 'Beverages',
        image: '/images/dishes/filter-coffee.webp',
        units: 27,
        revenue: 2025,
      },
    ],
    recentOutSessions: [
      {
        id: 'HIS-901',
        tableNumber: '03',
        guestCount: 2,
        customerName: 'Ananya R.',
        checkInLabel: '11:40 AM',
        checkOutLabel: '12:18 PM',
        durationMins: 38,
        orderCount: 2,
        totalSpent: 495,
      },
      {
        id: 'HIS-902',
        tableNumber: '07',
        guestCount: 5,
        customerName: 'Suresh K.',
        checkInLabel: '12:05 PM',
        checkOutLabel: '12:52 PM',
        durationMins: 47,
        orderCount: 2,
        totalSpent: 1280,
      },
      {
        id: 'HIS-903',
        tableNumber: '01',
        guestCount: 4,
        customerName: 'Divya M.',
        checkInLabel: '12:30 PM',
        checkOutLabel: '1:09 PM',
        durationMins: 39,
        orderCount: 1,
        totalSpent: 845,
      },
      {
        id: 'HIS-904',
        tableNumber: '11',
        guestCount: 3,
        checkInLabel: '1:10 PM',
        checkOutLabel: '1:45 PM',
        durationMins: 35,
        orderCount: 2,
        totalSpent: 640,
      },
    ],
  },
  yesterday: {
    customersOut: 286,
    avgDurationMins: 41,
    baseOrders: 112,
    baseRevenue: 52460,
    loyaltyBills: 94,
    hourly: [
      { hourLabel: '10 AM', customersIn: 21, sales: 3200 },
      { hourLabel: '12 PM', customersIn: 44, sales: 8140 },
      { hourLabel: '2 PM', customersIn: 35, sales: 6420 },
      { hourLabel: '4 PM', customersIn: 28, sales: 4950 },
      { hourLabel: '6 PM', customersIn: 52, sales: 9840 },
      { hourLabel: '8 PM', customersIn: 68, sales: 12890 },
      { hourLabel: '10 PM', customersIn: 38, sales: 7020 },
    ],
    categories: [
      { category: 'Crisp Dosas', source: 'id-main', itemsSold: 84, revenue: 16210 },
      { category: 'Combos & Lunch', source: 'id-main', itemsSold: 54, revenue: 12180 },
      { category: 'Chaat', source: 'chaat', itemsSold: 62, revenue: 7740 },
      { category: 'Tasty Tiffins & Parottas', source: 'id-main', itemsSold: 41, revenue: 7310 },
      { category: 'Chaat Beverages & Mojitos', source: 'chaat', itemsSold: 49, revenue: 5480 },
      { category: 'Beverages', source: 'id-main', itemsSold: 43, revenue: 3540 },
    ],
    topDishes: [
      {
        itemId: 'ID-012',
        name: 'Ghee Podi Dosa',
        category: 'Crisp Dosas',
        image: '/images/dishes/masala-podi-dosa.webp',
        units: 38,
        revenue: 8360,
      },
      {
        itemId: 'ID-024',
        name: 'Veg Kothu Parotta',
        category: 'Tasty Tiffins & Parottas',
        image: '/images/dishes/kothu-parotta.webp',
        units: 26,
        revenue: 5460,
      },
      {
        itemId: 'CHT-015',
        name: 'iD Chaat Combo',
        category: 'Chaat Combos & Desserts',
        image: '/images/dishes/pav-bhaji.webp',
        units: 17,
        revenue: 5015,
      },
      {
        itemId: 'ID-010',
        name: 'Ghee Roast Dosa',
        category: 'Crisp Dosas',
        image: '/images/dishes/ghee-roast-dosa.webp',
        units: 25,
        revenue: 4875,
      },
    ],
    recentOutSessions: [
      {
        id: 'Y-801',
        tableNumber: '08',
        guestCount: 6,
        customerName: 'Vikram S.',
        checkInLabel: '8:15 PM',
        checkOutLabel: '9:04 PM',
        durationMins: 49,
        orderCount: 3,
        totalSpent: 1680,
      },
      {
        id: 'Y-802',
        tableNumber: '04',
        guestCount: 4,
        customerName: 'Meenakshi P.',
        checkInLabel: '7:30 PM',
        checkOutLabel: '8:12 PM',
        durationMins: 42,
        orderCount: 2,
        totalSpent: 985,
      },
    ],
  },
  week: {
    customersOut: 1940,
    avgDurationMins: 40,
    baseOrders: 764,
    baseRevenue: 364820,
    loyaltyBills: 642,
    hourly: [
      { hourLabel: 'Mon', customersIn: 215, sales: 39400 },
      { hourLabel: 'Tue', customersIn: 228, sales: 41800 },
      { hourLabel: 'Wed', customersIn: 240, sales: 44120 },
      { hourLabel: 'Thu', customersIn: 254, sales: 47600 },
      { hourLabel: 'Fri', customersIn: 295, sales: 56200 },
      { hourLabel: 'Sat', customersIn: 372, sales: 71400 },
      { hourLabel: 'Sun', customersIn: 336, sales: 64300 },
    ],
    categories: [
      { category: 'Crisp Dosas', source: 'id-main', itemsSold: 542, revenue: 104680 },
      { category: 'Combos & Lunch', source: 'id-main', itemsSold: 380, revenue: 85120 },
      { category: 'Chaat', source: 'chaat', itemsSold: 438, revenue: 54900 },
      { category: 'Tasty Tiffins & Parottas', source: 'id-main', itemsSold: 292, revenue: 51800 },
      { category: 'Soft Idlis', source: 'id-main', itemsSold: 310, revenue: 37420 },
      { category: 'Chaat Beverages & Mojitos', source: 'chaat', itemsSold: 274, revenue: 30900 },
    ],
    topDishes: [
      {
        itemId: 'ID-012',
        name: 'Ghee Podi Dosa',
        category: 'Crisp Dosas',
        image: '/images/dishes/masala-podi-dosa.webp',
        units: 245,
        revenue: 53900,
      },
      {
        itemId: 'ID-031',
        name: 'Mini Meals',
        category: 'Combos & Lunch',
        image: '/images/dishes/mini-meals.webp',
        units: 184,
        revenue: 48760,
      },
      {
        itemId: 'CHT-007',
        name: 'Bombay Spl. Pav Bhaji',
        category: 'Chaat',
        image: '/images/dishes/pav-bhaji.webp',
        units: 210,
        revenue: 33600,
      },
      {
        itemId: 'ID-024',
        name: 'Veg Kothu Parotta',
        category: 'Tasty Tiffins & Parottas',
        image: '/images/dishes/kothu-parotta.webp',
        units: 152,
        revenue: 31920,
      },
    ],
    recentOutSessions: [
      {
        id: 'W-701',
        tableNumber: '10',
        guestCount: 7,
        customerName: 'Raghavan Family',
        checkInLabel: 'Sun 8:00 PM',
        checkOutLabel: 'Sun 8:55 PM',
        durationMins: 55,
        orderCount: 3,
        totalSpent: 2340,
      },
      {
        id: 'W-702',
        tableNumber: '06',
        guestCount: 4,
        customerName: 'Nithya V.',
        checkInLabel: 'Sat 1:15 PM',
        checkOutLabel: 'Sat 1:58 PM',
        durationMins: 43,
        orderCount: 2,
        totalSpent: 1090,
      },
    ],
  },
};
