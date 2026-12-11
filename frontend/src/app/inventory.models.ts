export interface Category {
  id: string;
  name: string;
  description: string | null;
  _count?: { products: number };
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  price: string | number;
  stockQuantity: number;
  minStockLevel: number;
  categoryId: string;
  category: Category;
  updatedAt: string;
}

export interface StockAdjustment {
  id: string;
  productId: string;
  quantityChange: number;
  quantityBefore: number;
  quantityAfter: number;
  reason: string;
  createdAt: string;
  product?: Pick<Product, 'id' | 'name' | 'sku'>;
}

export interface DashboardSummary {
  productCount: number;
  categoryCount: number;
  lowStockCount: number;
  inventoryValue: string;
  recentAdjustments: StockAdjustment[];
}

export interface ProductPayload {
  sku: string;
  name: string;
  description?: string;
  price: number;
  stockQuantity?: number;
  minStockLevel: number;
  categoryId: string;
}

export interface CategoryPayload {
  name: string;
  description?: string;
}

export interface Account {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}