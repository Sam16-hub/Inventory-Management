import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  Category,
  CategoryPayload,
  DashboardSummary,
  Product,
  ProductPayload,
  StockAdjustment,
} from './inventory.models';

@Injectable({ providedIn: 'root' })
export class InventoryApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api';

  getProducts(search?: string, categoryId?: string) {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    if (categoryId) params = params.set('categoryId', categoryId);
    return firstValueFrom(
      this.http.get<Product[]>(`${this.baseUrl}/products`, { params }),
    );
  }

  getCategories() {
    return firstValueFrom(
      this.http.get<Category[]>(`${this.baseUrl}/categories`),
    );
  }

  getDashboard() {
    return firstValueFrom(
      this.http.get<DashboardSummary>(`${this.baseUrl}/dashboard`),
    );
  }

  getAdjustments(productId: string) {
    return firstValueFrom(
      this.http.get<StockAdjustment[]>(
        `${this.baseUrl}/products/${productId}/adjustments`,
      ),
    );
  }

  createProduct(payload: ProductPayload) {
    return firstValueFrom(
      this.http.post<Product>(`${this.baseUrl}/products`, payload),
    );
  }

  updateProduct(id: string, payload: Partial<ProductPayload>) {
    return firstValueFrom(
      this.http.patch<Product>(`${this.baseUrl}/products/${id}`, payload),
    );
  }

  deleteProduct(id: string) {
    return firstValueFrom(
      this.http.delete<void>(`${this.baseUrl}/products/${id}`),
    );
  }

  adjustStock(productId: string, quantityChange: number, reason: string) {
    return firstValueFrom(
      this.http.post<{ product: Product; adjustment: StockAdjustment }>(
        `${this.baseUrl}/products/${productId}/adjustments`,
        { quantityChange, reason },
      ),
    );
  }

  createCategory(payload: CategoryPayload) {
    return firstValueFrom(
      this.http.post<Category>(`${this.baseUrl}/categories`, payload),
    );
  }

  updateCategory(id: string, payload: CategoryPayload) {
    return firstValueFrom(
      this.http.patch<Category>(`${this.baseUrl}/categories/${id}`, payload),
    );
  }

  deleteCategory(id: string) {
    return firstValueFrom(
      this.http.delete<void>(`${this.baseUrl}/categories/${id}`),
    );
  }
}