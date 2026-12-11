import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import {
  LucideActivity,
  LucideArrowDown,
  LucideArrowUp,
  LucideBoxes,
  LucideChartNoAxesCombined,
  LucideLayoutDashboard,
  LucidePackage,
  LucidePencil,
  LucidePlus,
  LucideSearch,
  LucideTag,
  LucideTrash2,
  LucideTriangleAlert,
  LucideX,
} from '@lucide/angular';
import { Category, DashboardSummary, Product, StockAdjustment } from './inventory.models';
import { InventoryApiService } from './inventory-api.service';

type WorkspaceView = 'inventory' | 'categories' | 'movements';
type ModalView = 'product' | 'category' | 'adjustment' | null;

@Component({
  imports: [
    ReactiveFormsModule,
    DatePipe,
    LucideActivity,
    LucideArrowDown,
    LucideArrowUp,
    LucideBoxes,
    LucideChartNoAxesCombined,
    LucideLayoutDashboard,
    LucidePackage,
    LucidePencil,
    LucidePlus,
    LucideSearch,
    LucideTag,
    LucideTrash2,
    LucideTriangleAlert,
    LucideX,
  ],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly api = inject(InventoryApiService);
  protected readonly title = signal('Stockroom');

  protected readonly products = signal<Product[]>([]);
  protected readonly categories = signal<Category[]>([]);
  protected readonly summary = signal<DashboardSummary | null>(null);
  protected readonly view = signal<WorkspaceView>('inventory');
  protected readonly modal = signal<ModalView>(null);
  protected readonly editingProduct = signal<Product | null>(null);
  protected readonly editingCategory = signal<Category | null>(null);
  protected readonly selectedProduct = signal<Product | null>(null);
  protected readonly search = signal('');
  protected readonly categoryFilter = signal('all');
  protected readonly stockFilter = signal<'all' | 'low' | 'out'>('all');
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly now = new Date();

  protected readonly productForm = new FormGroup({
    sku: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(40)],
    }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(120)],
    }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
    price: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    stockQuantity: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    minStockLevel: new FormControl(5, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),
    categoryId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  protected readonly categoryForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(60)],
    }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(240)] }),
  });

  protected readonly adjustmentForm = new FormGroup({
    quantityChange: new FormControl(1, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(-1000000), Validators.max(1000000)],
    }),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3), Validators.maxLength(240)],
    }),
  });

  protected readonly filteredProducts = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.products().filter((product) => {
      const matchesSearch =
        !query ||
        product.name.toLowerCase().includes(query) ||
        product.sku.toLowerCase().includes(query);
      const matchesCategory =
        this.categoryFilter() === 'all' ||
        product.categoryId === this.categoryFilter();
      const matchesStock =
        this.stockFilter() === 'all' ||
        (this.stockFilter() === 'out'
          ? product.stockQuantity === 0
          : product.stockQuantity > 0 &&
            product.stockQuantity <= product.minStockLevel);
      return matchesSearch && matchesCategory && matchesStock;
    });
  });

  constructor() {
    void this.refresh();
  }

  protected async refresh() {
    this.loading.set(true);
    this.errorMessage.set('');
    try {
      const [products, categories, summary] = await Promise.all([
        this.api.getProducts(),
        this.api.getCategories(),
        this.api.getDashboard(),
      ]);
      this.products.set(products);
      this.categories.set(categories);
      this.summary.set(summary);
    } catch (error) {
      this.showError(error);
    } finally {
      this.loading.set(false);
    }
  }

  protected setView(view: WorkspaceView) {
    this.view.set(view);
    this.clearMessages();
  }

  protected viewCategoryProducts(category: Category) {
    this.search.set('');
    this.categoryFilter.set(category.id);
    this.stockFilter.set('all');
    this.setView('inventory');
  }

  protected openProduct(product?: Product) {
    this.editingProduct.set(product ?? null);
    this.productForm.reset({
      sku: product?.sku ?? '',
      name: product?.name ?? '',
      description: product?.description ?? '',
      price: Number(product?.price ?? 0),
      stockQuantity: product?.stockQuantity ?? 0,
      minStockLevel: product?.minStockLevel ?? 5,
      categoryId: product?.categoryId ?? this.categories()[0]?.id ?? '',
    });
    this.clearMessages();
    this.modal.set('product');
  }

  protected openCategory(category?: Category) {
    this.editingCategory.set(category ?? null);
    this.categoryForm.reset({
      name: category?.name ?? '',
      description: category?.description ?? '',
    });
    this.clearMessages();
    this.modal.set('category');
  }

  protected openAdjustment(product: Product) {
    this.selectedProduct.set(product);
    this.adjustmentForm.reset({ quantityChange: 1, reason: '' });
    this.clearMessages();
    this.modal.set('adjustment');
  }

  protected closeModal() {
    this.modal.set(null);
    this.editingProduct.set(null);
    this.editingCategory.set(null);
    this.selectedProduct.set(null);
  }

  protected async saveProduct() {
    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      return;
    }
    const value = this.productForm.getRawValue();
    const { stockQuantity, ...details } = value;
    const payload = {
      ...details,
      description: details.description || undefined,
      price: Number(details.price),
      ...(this.editingProduct() ? {} : { stockQuantity: Number(stockQuantity) }),
    };

    this.saving.set(true);
    try {
      const editing = this.editingProduct();
      if (editing) await this.api.updateProduct(editing.id, payload);
      else await this.api.createProduct(payload);
      this.closeModal();
      this.showSuccess(editing ? 'Product details updated' : 'Product added to inventory');
      await this.refresh();
    } catch (error) {
      this.showError(error);
    } finally {
      this.saving.set(false);
    }
  }

  protected async saveCategory() {
    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      return;
    }
    const value = this.categoryForm.getRawValue();
    const payload = {
      name: value.name.trim(),
      description: value.description.trim() || undefined,
    };

    this.saving.set(true);
    try {
      const editing = this.editingCategory();
      if (editing) await this.api.updateCategory(editing.id, payload);
      else await this.api.createCategory(payload);
      this.closeModal();
      this.showSuccess(editing ? 'Category updated' : 'Category created');
      await this.refresh();
    } catch (error) {
      this.showError(error);
    } finally {
      this.saving.set(false);
    }
  }

  protected async saveAdjustment() {
    if (this.adjustmentForm.invalid || !this.selectedProduct()) {
      this.adjustmentForm.markAllAsTouched();
      return;
    }
    const value = this.adjustmentForm.getRawValue();
    const product = this.selectedProduct()!;
    this.saving.set(true);
    try {
      await this.api.adjustStock(
        product.id,
        Number(value.quantityChange),
        value.reason.trim(),
      );
      this.closeModal();
      this.showSuccess('Stock adjustment recorded');
      await this.refresh();
    } catch (error) {
      this.showError(error);
    } finally {
      this.saving.set(false);
    }
  }

  protected async deleteProduct(product: Product) {
    if (!window.confirm(`Delete ${product.name} (${product.sku})?`)) return;
    try {
      await this.api.deleteProduct(product.id);
      this.showSuccess('Product deleted');
      await this.refresh();
    } catch (error) {
      this.showError(error);
    }
  }

  protected async deleteCategory(category: Category) {
    if (!window.confirm(`Delete the ${category.name} category?`)) return;
    try {
      await this.api.deleteCategory(category.id);
      this.showSuccess('Category deleted');
      await this.refresh();
    } catch (error) {
      this.showError(error);
    }
  }

  protected stockStatus(product: Product) {
    if (product.stockQuantity === 0) return 'Out of stock';
    if (product.stockQuantity <= product.minStockLevel) return 'Low stock';
    return 'In stock';
  }

  protected adjustmentProduct(adjustment: StockAdjustment) {
    return adjustment.product ?? this.products().find((item) => item.id === adjustment.productId);
  }

  protected currency(value: string | number | undefined) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    }).format(Number(value ?? 0));
  }

  private clearMessages() {
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  private showSuccess(message: string) {
    this.errorMessage.set('');
    this.successMessage.set(message);
  }

  private showError(error: unknown) {
    const response = error instanceof HttpErrorResponse ? error.error : null;
    const message = response?.message;
    this.errorMessage.set(
      Array.isArray(message)
        ? message.join('. ')
        : typeof message === 'string'
          ? message
          : error instanceof Error
            ? error.message
            : 'The request could not be completed. Check the API connection and try again.',
    );
    this.successMessage.set('');
  }
}
