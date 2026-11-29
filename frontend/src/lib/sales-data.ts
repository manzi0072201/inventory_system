import type { PaymentMethod } from "@/lib/payments-data";

export type SaleStatus = "Completed" | "Pending" | "Ordered" | "Cancelled";
export type PaymentStatus = "Paid" | "Partial" | "Unpaid";

export type SaleLineItem = {
  productId: string;
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  taxAmount?: number;
};

export type SaleDetailItem = {
  id: string;
  productId: string;
  name: string;
  code: string;
  quantity: number;
  unitPrice: number;
};

export type Sale = {
  id: string;
  date: string;
  createdAt?: string;
  reference: string;
  seller: string;
  customer: string;
  warehouse: string;
  status: SaleStatus;
  currency: string;
  discountAmount?: number;
  taxAmount?: number;
  shippingAmount?: number;
  total: number;
  paid: number;
  paymentMethod: PaymentMethod;
  shippingStatus: string;
  note?: string;
  lineItems?: SaleLineItem[];
  items?: SaleDetailItem[];
};

export const saleCustomers = [
  "Lucas Meyer",
  "Sarah Miller",
  "Youssef Amrani",
  "Nadia Tazi",
  "Omar Khalil",
];

export const saleWarehouses = ["Main Warehouse", "Secondary Warehouse"];

export const saleStatuses: SaleStatus[] = ["Completed", "Pending", "Ordered"];

export const salePaymentStatuses: PaymentStatus[] = [
  "Paid",
  "Partial",
  "Unpaid",
];

export const saleShippingStatuses = ["Delivered", "Shipped", "Packed"];

export function paymentStatusOf(sale: Sale): PaymentStatus {
  if (sale.paid <= 0) return "Unpaid";
  if (sale.paid >= sale.total) return "Paid";
  return "Partial";
}

export function dueOf(sale: Sale): number {
  return Math.max(0, sale.total - sale.paid);
}

const SALE_TIME_OFFSET_HOURS = 2;

export function saleDateTime(sale: Pick<Sale, "date" | "createdAt">): string {
  const date = sale.date || "";
  if (!sale.createdAt) return `${date} 00:00`;
  const parsed = new Date(sale.createdAt);
  if (Number.isNaN(parsed.getTime())) return `${date} 00:00`;
  const hours = String(
    (parsed.getUTCHours() + SALE_TIME_OFFSET_HOURS) % 24,
  ).padStart(2, "0");
  const minutes = String(parsed.getUTCMinutes()).padStart(2, "0");
  return `${date} ${hours}:${minutes}`;
}

export function soldProductNames(sale: Sale): string {
  const grouped = new Map<string, { name: string; quantity: number }>();
  for (const item of sale.items ?? []) {
    const current = grouped.get(item.productId);
    grouped.set(item.productId, {
      name: item.name,
      quantity: (current?.quantity ?? 0) + item.quantity,
    });
  }
  if (grouped.size === 0) return "—";
  return [...grouped.values()]
    .map((item) => `${item.name} (${item.quantity})`)
    .join(", ");
}

export function formatMoney(value: number): string {
  return `RWF ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
