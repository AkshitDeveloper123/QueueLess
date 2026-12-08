import type { DemoState, Order, OrderStatus } from './types';

const COUNTED: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'ON_THE_WAY', 'ARRIVED', 'DELIVERED'];

export function analyticsFor(state: DemoState, vendorId?: string, days = 7) {
  const orders = state.orders.filter((order) => !vendorId || order.vendorId === vendorId);
  const now = new Date();
  const start = new Date(now.getTime() - (days - 1) * 86400000);
  start.setHours(0, 0, 0, 0);
  const recent = orders.filter((order) => new Date(order.createdAt) >= start);
  const revenueOrders = orders.filter((order) => COUNTED.includes(order.status));
  const byDay = Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * 86400000);
    const key = date.toISOString().slice(0, 10);
    const dayOrders = orders.filter((order) => order.createdAt.slice(0, 10) === key);
    return {
      date: date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }),
      orders: dayOrders.length,
      revenue: Math.round(dayOrders.filter((order) => COUNTED.includes(order.status)).reduce((sum, order) => sum + order.pricing.totalPaise, 0) / 100),
    };
  });
  const productCounts = new Map<string, { name: string; count: number; revenue: number }>();
  for (const order of revenueOrders) {
    for (const item of order.items) {
      const entry = productCounts.get(item.menuItemId) ?? { name: item.name, count: 0, revenue: 0 };
      entry.count += item.quantity;
      entry.revenue += item.lineTotalPaise;
      productCounts.set(item.menuItemId, entry);
    }
  }
  const deliveryDurations = orders.flatMap((order) => {
    const pickup = order.events.find((event) => event.to === 'PICKED_UP')?.at;
    const delivered = order.events.find((event) => event.to === 'DELIVERED')?.at;
    return pickup && delivered ? [(new Date(delivered).getTime() - new Date(pickup).getTime()) / 60000] : [];
  });
  const prepDurations = orders.flatMap((order) => {
    const accepted = order.events.find((event) => event.to === 'ACCEPTED')?.at;
    const ready = order.events.find((event) => event.to === 'READY_FOR_PICKUP')?.at;
    return accepted && ready ? [(new Date(ready).getTime() - new Date(accepted).getTime()) / 60000] : [];
  });
  return {
    totalOrders: orders.length,
    recentOrders: recent.length,
    revenuePaise: revenueOrders.reduce((sum, order) => sum + order.pricing.totalPaise, 0),
    averageOrderPaise: revenueOrders.length ? Math.round(revenueOrders.reduce((sum, order) => sum + order.pricing.totalPaise, 0) / revenueOrders.length) : 0,
    pending: orders.filter((order) => order.status === 'PLACED').length,
    preparing: orders.filter((order) => ['ACCEPTED', 'PREPARING'].includes(order.status)).length,
    ready: orders.filter((order) => order.status === 'READY_FOR_PICKUP').length,
    outForDelivery: orders.filter((order) => ['PICKED_UP', 'ON_THE_WAY', 'ARRIVED'].includes(order.status)).length,
    completed: orders.filter((order) => order.status === 'DELIVERED').length,
    cancelled: orders.filter((order) => order.status === 'CANCELLED').length,
    rejected: orders.filter((order) => order.status === 'REJECTED').length,
    byDay,
    popularProducts: [...productCounts.values()].sort((a, b) => b.count - a.count).slice(0, 5),
    averagePrepMinutes: prepDurations.length ? Math.round(prepDurations.reduce((a, b) => a + b, 0) / prepDurations.length) : 0,
    averageDeliveryMinutes: deliveryDurations.length ? Math.round(deliveryDurations.reduce((a, b) => a + b, 0) / deliveryDurations.length) : 0,
  };
}

export function overdueOrders(state: DemoState, vendorId?: string, now = new Date()): Order[] {
  return state.orders.filter((order) => {
    if (vendorId && order.vendorId !== vendorId) return false;
    if (!['ACCEPTED', 'PREPARING'].includes(order.status)) return false;
    const started = order.events.find((event) => event.to === 'ACCEPTED')?.at ?? order.createdAt;
    return now.getTime() - new Date(started).getTime() > order.prepMinutes * 60000;
  });
}
