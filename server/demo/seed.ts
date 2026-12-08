import type {
  CampusLocation,
  CartItem,
  DeliveryAssignment,
  DemoIdentity,
  DemoState,
  MenuItem,
  Notification,
  Order,
  OrderEvent,
  OrderStatus,
  Rider,
  UserProfile,
  Vendor,
  VendorMembership,
} from '@/lib/types';
import { SNACKERS_CATEGORIES, SNACKERS_MENU_ITEMS, snackersItemId } from './snackers-menu';

export const SEED_TIMESTAMP = '2026-11-18T00:00:00.000Z';

export const DEMO_IDENTITIES: DemoIdentity[] = [
  { key: 'student', label: 'Student', description: 'Aarav · NIT Jalandhar', userId: 'u_student', icon: 'student' },
  { key: 'snackers', label: 'Snackers manager', description: 'Vendor owner', userId: 'u_snackers_owner', icon: 'vendor' },
  { key: 'nescafe', label: 'Nescafé manager', description: 'Vendor owner', userId: 'u_nescafe_owner', icon: 'vendor' },
  { key: 'dominoz', label: 'Dominoz manager', description: 'Vendor owner', userId: 'u_dominoz_owner', icon: 'vendor' },
  { key: 'rider-snackers', label: 'Rider · Snackers', description: 'Karan', userId: 'u_rider_snackers', icon: 'rider' },
  { key: 'rider-nescafe', label: 'Rider · Nescafé', description: 'Rohit', userId: 'u_rider_nescafe', icon: 'rider' },
  { key: 'rider-dominoz', label: 'Rider · Dominoz', description: 'Manpreet', userId: 'u_rider_dominoz', icon: 'rider' },
  { key: 'admin', label: 'Platform admin', description: 'QueueLess operations', userId: 'u_admin', icon: 'admin' },
];

const IMG = {
  toast: 'https://images.unsplash.com/photo-1525351484163-7529414344d8?w=900&q=80',
  fries: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=900&q=80',
  momos: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=900&q=80',
  chole: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=900&q=80',
  coffee: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=900&q=80',
  cappuccino: 'https://images.unsplash.com/photo-1570968915860-54d5c301fa9f?w=900&q=80',
  sandwich: 'https://images.unsplash.com/photo-1539252554453-80ab65ce3586?w=900&q=80',
  brownie: 'https://images.unsplash.com/photo-1606313564200-e75d5e30476c?w=900&q=80',
  pizza: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=900&q=80',
  garlic: 'https://images.unsplash.com/photo-1573140247632-f8fd74997d5c?w=900&q=80',
  pasta: 'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=900&q=80',
  coldCoffee: 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?w=900&q=80',
};

const daily = (start: string, end: string) => [0, 1, 2, 3, 4, 5, 6].map((day) => ({
  day,
  startMinute: Number(start.slice(0, 2)) * 60,
  endMinute: Number(end.slice(0, 2)) * 60 + Number(end.slice(3)),
}));

export function createSeedState(now = new Date()): DemoState {
  const campuses = [{ id: 'campus_nitj', name: 'NIT Jalandhar', code: 'NITJ', timezone: 'Asia/Kolkata' as const, active: true }];
  const locations: CampusLocation[] = [
    {
      id: 'loc_bh2', campusId: 'campus_nitj', name: 'BH2', kind: 'hostel', active: true,
      travelMinutesFromVendor: 9, extraDeliveryFeePaise: 0,
      handoffPoints: [
        { id: 'hp_bh2_gate', locationId: 'loc_bh2', label: 'BH2 approved handoff point', instructions: 'Hand off at the designated outside gate. Do not enter the hostel.', active: true },
        { id: 'hp_bh2_lawn', locationId: 'loc_bh2', label: 'BH2 lawn side pickup spot', instructions: 'Meet at the lawn-side boundary, outside the hostel premises.', active: true },
      ],
    },
    {
      id: 'loc_bh1', campusId: 'campus_nitj', name: 'BH1', kind: 'hostel', active: true,
      travelMinutesFromVendor: 12, extraDeliveryFeePaise: 1000,
      handoffPoints: [
        { id: 'hp_bh1_gate', locationId: 'loc_bh1', label: 'BH1 approved handoff point', instructions: 'Outside the main gate only. Rider will call on arrival when consented.', active: true },
      ],
    },
    {
      id: 'loc_library', campusId: 'campus_nitj', name: 'Central Library', kind: 'academic', active: true,
      travelMinutesFromVendor: 6, extraDeliveryFeePaise: 0,
      handoffPoints: [
        { id: 'hp_library_foyer', locationId: 'loc_library', label: 'Library foyer handoff', instructions: 'Hand off at the library entrance desk area.', active: true },
      ],
    },
  ];

  const users: UserProfile[] = [
    { id: 'u_student', email: 'aarav@student.nitj.demo', name: 'Aarav Sharma', role: 'student', campusId: 'campus_nitj', contactConsent: true, active: true, demo: true },
    { id: 'u_student2', email: 'meera@student.nitj.demo', name: 'Meera Kumari', role: 'student', campusId: 'campus_nitj', contactConsent: true, active: true, demo: true },
    { id: 'u_snackers_owner', email: 'manager@snackers.demo', name: 'Riya (Snackers)', role: 'vendor_staff', contactConsent: true, active: true, demo: true },
    { id: 'u_nescafe_owner', email: 'manager@nescafe.demo', name: 'Dev (Nescafé)', role: 'vendor_staff', contactConsent: true, active: true, demo: true },
    { id: 'u_dominoz_owner', email: 'manager@dominoz.demo', name: 'Simran (Dominoz)', role: 'vendor_staff', contactConsent: true, active: true, demo: true },
    { id: 'u_rider_snackers', email: 'karan@snackers.demo', name: 'Karan', role: 'rider', phone: '+91 98XXX XX410', contactConsent: true, active: true, demo: true },
    { id: 'u_rider_nescafe', email: 'rohit@nescafe.demo', name: 'Rohit', role: 'rider', phone: '+91 98XXX XX411', contactConsent: true, active: true, demo: true },
    { id: 'u_rider_dominoz', email: 'manpreet@dominoz.demo', name: 'Manpreet', role: 'rider', phone: '+91 98XXX XX412', contactConsent: true, active: true, demo: true },
    { id: 'u_admin', email: 'admin@queueless.demo', name: 'QueueLess Ops', role: 'admin', contactConsent: true, active: true, demo: true },
  ];

  const memberships: VendorMembership[] = [
    { id: 'm_1', userId: 'u_snackers_owner', vendorId: 'v_snackers', role: 'owner', active: true },
    { id: 'm_2', userId: 'u_nescafe_owner', vendorId: 'v_nescafe', role: 'owner', active: true },
    { id: 'm_3', userId: 'u_dominoz_owner', vendorId: 'v_dominoz', role: 'owner', active: true },
  ];

  const riders: Rider[] = [
    { id: 'r_snackers', userId: 'u_rider_snackers', vendorId: 'v_snackers', name: 'Karan', phone: '+91 98XXX XX410', active: true, available: true, approvalStatus: 'APPROVED', demo: true },
    { id: 'r_nescafe', userId: 'u_rider_nescafe', vendorId: 'v_nescafe', name: 'Rohit', phone: '+91 98XXX XX411', active: true, available: true, approvalStatus: 'APPROVED', demo: true },
    { id: 'r_dominoz', userId: 'u_rider_dominoz', vendorId: 'v_dominoz', name: 'Manpreet', phone: '+91 98XXX XX412', active: true, available: true, approvalStatus: 'APPROVED', demo: true },
  ];

  const vendors: Vendor[] = [
    {
      id: 'v_snackers', slug: 'snackers', name: 'Snackers', tagline: 'User-supplied sample menu',
      description: 'Demo listing using the user-supplied Snackers menu. Hours, menu and prices are supplied sample data, not verified merchant information.',
      cuisine: 'Snacks · North Indian', image: IMG.momos, accent: '#E65B3D', pickupPoint: 'Snackers counter, campus market lane',
      approvalStatus: 'APPROVED', acceptingOrders: true, paused: false, deliveryEnabled: true,
      minOrderPaise: 8000, deliveryFeePaise: 2000, prepTimeMinutes: 15, capacity: 25,
      paymentMethods: ['cash', 'upi'],
      // Demo schedules are deliberately always-open so the walkthrough works at any hour.
      // These are sample configuration values, not verified merchant hours.
      schedule: { intervals: daily('00:00', '23:59'), exceptions: [] },
      deliveryWindows: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, startMinute: 0, endMinute: 1439 })),
      serviceLocationIds: ['loc_bh1', 'loc_bh2', 'loc_library'],
      categories: SNACKERS_CATEGORIES.map((category) => ({ ...category })),
      demo: true,
    },
    {
      id: 'v_nescafe', slug: 'nescafe', name: 'Nescafé', tagline: 'Coffee, sandwiches and small breaks',
      description: 'Sample listing — an illustrative campus café. Hours, menu and prices are demonstration data, not verified merchant information.',
      cuisine: 'Café · Beverages', image: IMG.coffee, accent: '#8B5E3C', pickupPoint: 'Nescafé counter, student centre',
      approvalStatus: 'APPROVED', acceptingOrders: true, paused: false, deliveryEnabled: true,
      minOrderPaise: 10000, deliveryFeePaise: 2500, prepTimeMinutes: 10, capacity: 20,
      paymentMethods: ['cash', 'upi'],
      schedule: { intervals: daily('00:00', '23:59'), exceptions: [] },
      deliveryWindows: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, startMinute: 0, endMinute: 1439 })),
      serviceLocationIds: ['loc_bh1', 'loc_bh2', 'loc_library'],
      categories: [
        { id: 'c_cafe_drinks', vendorId: 'v_nescafe', name: 'Drinks', sortOrder: 0 },
        { id: 'c_cafe_bites', vendorId: 'v_nescafe', name: 'Bites', sortOrder: 1 },
      ],
      demo: true,
    },
    {
      id: 'v_dominoz', slug: 'dominoz', name: 'Dominoz', tagline: 'Pizzas and pasta for the group',
      description: 'Sample listing — an illustrative campus pizza kitchen. It is not affiliated with any existing brand. Hours, menu and prices are demonstration data.',
      cuisine: 'Pizza · Italian', image: IMG.pizza, accent: '#2F6B4F', pickupPoint: 'Dominoz sample counter, campus market',
      approvalStatus: 'APPROVED', acceptingOrders: true, paused: false, deliveryEnabled: true,
      minOrderPaise: 15000, deliveryFeePaise: 3000, prepTimeMinutes: 22, capacity: 12,
      paymentMethods: ['cash'],
      schedule: { intervals: daily('00:00', '23:59'), exceptions: [] },
      deliveryWindows: [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, startMinute: 0, endMinute: 1439 })),
      serviceLocationIds: ['loc_bh1', 'loc_bh2', 'loc_library'],
      categories: [
        { id: 'c_pizza', vendorId: 'v_dominoz', name: 'Pizzas', sortOrder: 0 },
        { id: 'c_sides', vendorId: 'v_dominoz', name: 'Sides & pasta', sortOrder: 1 },
      ],
      demo: true,
    },
  ];

  const menuItems: MenuItem[] = [
    ...SNACKERS_MENU_ITEMS.map((entry) => ({ ...entry })),

    item('i_coldcoffee', 'v_nescafe', 'c_cafe_drinks', 'Signature cold coffee', 'Blended coffee with milk, served chilled.', 12000, IMG.coldCoffee, true, 8, true, [{ id: 'g_cc_size', name: 'Size', type: 'single', required: true, min: 1, max: 1, options: [{ id: 'o_cc_reg', label: 'Regular', pricePaise: 0, available: true }, { id: 'o_cc_large', label: 'Large', pricePaise: 3000, available: true }] }]),
    item('i_cap', 'v_nescafe', 'c_cafe_drinks', 'Cappuccino', 'Espresso with steamed milk foam.', 11000, IMG.cappuccino, true, 7, true, []),
    item('i_mocha', 'v_nescafe', 'c_cafe_drinks', 'Café mocha', 'Coffee with cocoa and milk.', 14000, IMG.coffee, true, 8, false, []),
    item('i_sandwich', 'v_nescafe', 'c_cafe_bites', 'Grilled sandwich', 'Toasted sandwich with sample filling.', 16000, IMG.sandwich, true, 12, true, []),
    item('i_brownie', 'v_nescafe', 'c_cafe_bites', 'Chocolate brownie', 'Rich baked brownie.', 9000, IMG.brownie, true, 5, false, []),

    item('i_margherita', 'v_dominoz', 'c_pizza', 'Margherita pizza', 'Classic tomato, mozzarella and basil.', 24900, IMG.pizza, true, 20, true, [{ id: 'g_pizza_size', name: 'Size', type: 'single', required: true, min: 1, max: 1, options: [{ id: 'o_pizza_medium', label: 'Medium', pricePaise: 0, available: true }, { id: 'o_pizza_large', label: 'Large', pricePaise: 8000, available: true }] }]),
    item('i_farmhouse', 'v_dominoz', 'c_pizza', 'Farmhouse pizza', 'Pizza with peppers, onion and mushroom.', 32900, IMG.pizza, true, 22, false, [{ id: 'g_farm_size', name: 'Size', type: 'single', required: true, min: 1, max: 1, options: [{ id: 'o_farm_medium', label: 'Medium', pricePaise: 0, available: true }, { id: 'o_farm_large', label: 'Large', pricePaise: 8000, available: true }] }]),
    item('i_garlic', 'v_dominoz', 'c_sides', 'Garlic bread sticks', 'Baked sticks with garlic butter.', 12900, IMG.garlic, true, 12, true, []),
    item('i_pasta', 'v_dominoz', 'c_sides', 'Creamy pasta', 'Pasta in a creamy sauce.', 19900, IMG.pasta, true, 16, false, []),
  ];

  const orders: Order[] = [];
  const assignments: DeliveryAssignment[] = [];
  const notifications: Notification[] = [];

  const seedOrder = (
    index: number,
    vendorId: string,
    studentId: string,
    itemIds: string[],
    status: OrderStatus,
    minutesAgo: number,
    riderId?: string,
  ) => {
    const vendor = vendors.find((entry) => entry.id === vendorId)!;
    const createdAt = new Date(now.getTime() - minutesAgo * 60000).toISOString();
    const resolved = itemIds.map((id, itemIndex) => {
      const menuItem = menuItems.find((entry) => entry.id === id)!;
      const required = menuItem.optionGroups.flatMap((group) =>
        group.required ? group.options.slice(0, 1).map((option) => ({ groupName: group.name, optionLabel: option.label, pricePaise: option.pricePaise })) : [],
      );
      const unit = menuItem.pricePaise + required.reduce((sum, option) => sum + option.pricePaise, 0);
      return {
        id: `oi_${index}_${itemIndex}`,
        menuItemId: menuItem.id,
        name: menuItem.name,
        quantity: 1,
        unitPricePaise: unit,
        options: required,
        image: menuItem.image,
        lineTotalPaise: unit,
      };
    });
    const subtotal = resolved.reduce((sum, entry) => sum + entry.lineTotalPaise, 0);
    const sequence: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'DELIVERED'];
    const endIndex = sequence.indexOf(status);
    const events: OrderEvent[] = sequence.slice(0, endIndex + 1).map((to, eventIndex) => ({
      id: `oe_${index}_${eventIndex}`,
      orderId: `o_${index}`,
      from: eventIndex ? sequence[eventIndex - 1] : null,
      to,
      actorId: eventIndex === 0 ? studentId : eventIndex < 4 ? `u_${vendor.slug}_owner` : riderId ?? `u_rider_${vendor.slug}`,
      actorLabel: eventIndex === 0 ? 'Customer' : eventIndex < 4 ? `${vendor.name} kitchen` : 'Delivery partner',
      at: new Date(new Date(createdAt).getTime() + eventIndex * 4 * 60000).toISOString(),
    }));
    const order: Order = {
      id: `o_${index}`,
      code: `${410000 + index * 37}`,
      studentId,
      vendorId,
      status,
      items: resolved,
      pricing: { subtotalPaise: subtotal, deliveryFeePaise: vendor.deliveryFeePaise, discountPaise: 0, totalPaise: subtotal + vendor.deliveryFeePaise },
      locationId: 'loc_bh2',
      handoffPointId: 'hp_bh2_gate',
      deliveryInstructions: index % 2 ? 'Call on arrival.' : '',
      paymentMethod: vendor.paymentMethods[0],
      payment: { id: `pay_${index}`, orderId: `o_${index}`, method: vendor.paymentMethods[0], status: 'PENDING_VERIFICATION', note: 'Cash at handoff · verify with vendor; UPI is paid directly to the vendor.' },
      prepMinutes: vendor.prepTimeMinutes,
      eta: {
        earliest: new Date(now.getTime() + 8 * 60000).toISOString(),
        latest: new Date(now.getTime() + 22 * 60000).toISOString(),
        updatedAt: new Date(now.getTime() - 3 * 60000).toISOString(),
        basis: ['Vendor prep estimate', 'Campus travel estimate'],
        estimateMinutes: 15,
      },
      otp: { code: `${700000 + index * 97}`.slice(-6), attempts: 0, maxAttempts: 5, used: false },
      assignmentId: riderId ? `da_${index}` : undefined,
      createdAt,
      updatedAt: events.at(-1)?.at ?? createdAt,
      events,
      demo: true,
    };
    orders.push(order);
    if (riderId) {
      assignments.push({
        id: `da_${index}`, orderId: order.id, vendorId, riderId,
        status: status === 'DELIVERED' ? 'COMPLETED' : 'ACCEPTED',
        createdAt: new Date(new Date(createdAt).getTime() + 10 * 60000).toISOString(),
        acceptedAt: new Date(new Date(createdAt).getTime() + 11 * 60000).toISOString(),
        pickedUpAt: status === 'PLACED' || status === 'ACCEPTED' || status === 'PREPARING' || status === 'READY_FOR_PICKUP' ? undefined : new Date(new Date(createdAt).getTime() + 20 * 60000).toISOString(),
        completedAt: status === 'DELIVERED' ? new Date(new Date(createdAt).getTime() + 35 * 60000).toISOString() : undefined,
      });
    }
    notifications.push({
      id: `n_${index}`, userId: studentId, title: `Order ${order.code} updated`,
      body: `Your order from ${vendor.name} is ${status.toLowerCase().replaceAll('_', ' ')}.`,
      orderId: order.id, read: index > 104, createdAt: order.updatedAt,
    });
  };

  // Recent history gives the operational dashboards genuine, labelled demonstration data.
  seedOrder(101, 'v_snackers', 'u_student', [snackersItemId('Steam Momos (8 pcs)'), snackersItemId('Peri Peri Fries')], 'DELIVERED', 60 * 24 * 2, 'r_snackers');
  seedOrder(102, 'v_snackers', 'u_student2', [snackersItemId('Normal Thali')], 'DELIVERED', 60 * 24 * 4, 'r_snackers');
  seedOrder(103, 'v_nescafe', 'u_student', ['i_coldcoffee', 'i_brownie'], 'DELIVERED', 60 * 24, 'r_nescafe');
  seedOrder(104, 'v_dominoz', 'u_student2', ['i_margherita', 'i_garlic'], 'DELIVERED', 60 * 24 * 5, 'r_dominoz');
  seedOrder(105, 'v_snackers', 'u_student2', [snackersItemId('Masala Dosa')], 'DELIVERED', 60 * 24 * 6, 'r_snackers');
  seedOrder(106, 'v_nescafe', 'u_student', ['i_cap', 'i_sandwich'], 'DELIVERED', 60 * 24 * 3, 'r_nescafe');
  seedOrder(107, 'v_dominoz', 'u_student', ['i_farmhouse'], 'DELIVERED', 60 * 24 * 7, 'r_dominoz');
  // A live incoming order in each console so role walkthroughs have something to act on.
  seedOrder(201, 'v_snackers', 'u_student2', [snackersItemId('Peri Peri Fries'), snackersItemId('Steam Momos (8 pcs)')], 'PLACED', 6);
  seedOrder(202, 'v_nescafe', 'u_student2', ['i_coldcoffee'], 'PLACED', 9);
  seedOrder(203, 'v_dominoz', 'u_student2', ['i_margherita'], 'PLACED', 12);

  const carts: Record<string, CartItem[]> = {};
  const favourites: DemoState['favourites'] = {};
  for (const user of users.filter((entry) => entry.role === 'student')) {
    carts[user.id] = [];
    favourites[user.id] = { vendorIds: [], itemIds: [] };
  }

  return {
    version: 1,
    seededAt: now.toISOString(),
    campuses,
    locations,
    users,
    memberships,
    riders,
    vendors,
    menuItems,
    carts,
    favourites,
    orders,
    assignments,
    notifications,
    auditLogs: [{
      id: 'al_seed', actorId: 'system', actorLabel: 'Demo seeding', action: 'DEMO_STATE_CREATED',
      entity: 'system', entityId: 'demo', at: now.toISOString(), metadata: { version: 1 },
    }],
    disputes: [],
    idempotencyKeys: {},
    settings: {
      campusName: 'NIT Jalandhar',
      campusSelectorLabel: 'NIT Jalandhar (demo campus)',
      demoNotice: 'Demonstration environment — sample vendors, sample menus and sample orders. No real business is connected.',
      supportEmail: 'support@queueless.example',
      orderIdempotencyTtlMinutes: 30,
    },
  };
}

function item(
  id: string, vendorId: string, categoryId: string, name: string, description: string,
  pricePaise: number, image: string, veg: boolean, prepMinutes: number, popular: boolean,
  optionGroups: MenuItem['optionGroups'],
): MenuItem {
  return {
    id, vendorId, categoryId, name, description, pricePaise, image, veg, available: true,
    prepMinutes, popular, tags: [], optionGroups,
    subcategory: '', portionLabel: '', sortOrder: 0,
    availableFromMinute: null, availableToMinute: null,
    createdAt: SEED_TIMESTAMP, updatedAt: SEED_TIMESTAMP,
  };
}
