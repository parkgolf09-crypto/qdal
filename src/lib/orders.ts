export interface SajuInput {
  year: number;
  month: number;
  day: number;
  hour: number | null;
  gender: "남" | "여";
}

export interface Order {
  id: string;
  productId: string;
  method: "paddle" | "paypal" | "wise" | "komoju";
  price: number; // JPY
  status: "pending" | "paid" | "failed";
  sajuInput?: SajuInput;
  createdAt: string;
  paidAt?: string;
}

const orders = (
  globalThis as unknown as { __sajujpOrders?: Map<string, Order> }
).__sajujpOrders ?? new Map<string, Order>();
(globalThis as unknown as { __sajujpOrders?: Map<string, Order> }).__sajujpOrders = orders;

export function createOrder(o: Omit<Order, "createdAt" | "status">): Order {
  const order: Order = { ...o, status: "pending", createdAt: new Date().toISOString() };
  orders.set(o.id, order);
  return order;
}

export function getOrder(id: string): Order | undefined {
  return orders.get(id);
}

export function markPaid(id: string, paidAt?: string): boolean {
  const o = orders.get(id);
  if (!o) return false;
  o.status = "paid";
  o.paidAt = paidAt ?? new Date().toISOString();
  return true;
}

export function generateOrderId(): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rnd = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `SJ-${ymd}-${rnd}`;
}
