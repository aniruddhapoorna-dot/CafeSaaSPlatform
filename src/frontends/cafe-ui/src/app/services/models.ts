export type OrderStatus = 'New' | 'Preparing' | 'Ready' | 'Served' | 'Cancelled';

export interface MenuItem {
  id: number;
  name: string;
  description: string;
  category: string;
  price: number;
  isAvailable: boolean;
}

export interface MenuItemRequest {
  name: string;
  description?: string;
  category: string;
  price: number;
  isAvailable: boolean;
}

export interface OrderLine {
  menuItemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
}

export interface Order {
  id: number;
  publicId: string;
  tableNumber: number;
  status: OrderStatus;
  notes: string | null;
  total: number;
  createdAt: string;
  updatedAt: string;
  items: OrderLine[];
}

export interface CreateOrderRequest {
  tableNumber: number;
  notes?: string;
  items: { menuItemId: number; quantity: number }[];
}

export interface TenantInfo {
  id: string;
  name: string;
}

export interface CafeTable {
  id: number;
  number: number;
}
