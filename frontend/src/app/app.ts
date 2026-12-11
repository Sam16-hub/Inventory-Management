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
import { Account } from './inventory.models';
import { AuthApiService } from './auth-api.service';

type WorkspaceView = 'inventory' | 'categories' | 'movements';
type ModalView = 'product' | 'category' | 'adjustment' | null;

const PRODUCT_PHOTOS: Record<string, string[]> = {
  Electronics: [
    'photo-1587829741301-dc798b83add3',
    'photo-1496181133206-80ce9b88a853',
    'photo-1527443224154-c4a3942d3acf',
    'photo-1527814050087-3793815479db',
    'photo-1505740420928-5e560c06d30e',
    'photo-1608043152269-423dbba4e7e1',
    'photo-1516035069371-29a1b244cc32',
  ],
  Office: [
    'photo-1544816155-12df9643f363',
    'photo-1517842645767-c639042777db',
    'photo-1583485088034-697b5bc54ccd',
    'photo-1513364776144-60967b0f800f',
  ],
  Furniture: [
    'photo-1497366754035-f200968a6e72',
    'photo-1598300056393-4aac492f4344',
    'photo-1497366216548-37526070297c',
    'photo-1595428774223-ef52624120d2',
  ],
  Supplies: [
    'photo-1586528116311-ad8dd3c8310d',
    'photo-1607082349566-187342175e2f',
    'photo-1616401784845-180882ba9ba8',
    'photo-1544816155-12df9643f363',
  ],
};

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
  private readonly authApi = inject(AuthApiService);
  protected readonly title = signal('Stockroom');
  protected readonly account = signal<Account | null>(null);
  protected readonly authLoading = signal(true);
  protected readonly authMode = signal<'login' | 'register'>('login');
  protected readonly authSaving = signal(false);
  protected readonly authError = signal('');
  protected readonly profileOpen = signal(false);
  protected readonly profileSaving = signal(false);
  protected readonly profileMessage = signal('');
  protected readonly profileError = signal('');

  protected readonly products = signal<Product[]>([]);
  protected readonly categories = signal<Category[]>([]);
  protected readonly summary = signal<DashboardSummary | null>(null);
  protected readonly failedProductImages = signal<Set<string>>(new Set());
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

  protected readonly authForm = new FormGroup({
    name: new FormControl('', { nonNullable: true }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(254)],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(7), Validators.maxLength(128)],
    }),
  });

  protected readonly profileForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(80)],
    }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(254)],
    }),
  });

  protected readonly passwordForm = new FormGroup({
    currentPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    newPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(7), Validators.maxLength(128)],
    }),
  });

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
      validators: [Validators.required, Validators.min(1), Validators.max(1000000)],
    }),
    reason: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3), Validators.maxLength(240)],
    }),
  });
  protected readonly adjustmentMode = signal<'add' | 'remove'>('add');
  protected readonly adjustmentQuantity = signal(1);
  protected readonly projectedStock = computed(() => {
    const product = this.selectedProduct();
    if (!product) return 0;
    const amount = this.adjustmentQuantity();
    return product.stockQuantity + (this.adjustmentMode() === 'add' ? amount : -amount);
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
    void this.initializeSession();
  }

  protected async initializeSession() {
    try {
      const account = await this.authApi.getProfile();
      this.account.set(account);
      this.profileForm.reset({ name: account.name, email: account.email });
      await this.refresh();
    } catch (error) {
      if (!(error instanceof HttpErrorResponse && error.status === 401)) {
        this.setAuthError(error);
      }
    } finally {
      this.authLoading.set(false);
    }
  }

  protected setAuthMode(mode: 'login' | 'register') {
    this.authMode.set(mode);
    const name = this.authForm.controls.name;
    if (mode === 'register') {
      name.setValidators([Validators.required, Validators.minLength(2), Validators.maxLength(80)]);
    } else {
      name.clearValidators();
    }
    name.updateValueAndValidity();
    this.authError.set('');
  }

  protected async submitAuth() {
    if (this.authForm.invalid) {
      this.authForm.markAllAsTouched();
      return;
    }
    const value = this.authForm.getRawValue();
    this.authSaving.set(true);
    this.authError.set('');
    try {
      const account = this.authMode() === 'register'
        ? await this.authApi.register(value.name.trim(), value.email.trim(), value.password)
        : await this.authApi.login(value.email.trim(), value.password);
      this.account.set(account);
      this.profileForm.reset({ name: account.name, email: account.email });
      this.authForm.reset({ name: '', email: '', password: '' });
      await this.refresh();
    } catch (error) {
      this.setAuthError(error);
    } finally {
      this.authSaving.set(false);
    }
  }

  protected openProfile() {
    const account = this.account();
    if (!account) return;
    this.profileForm.reset({ name: account.name, email: account.email });
    this.passwordForm.reset({ currentPassword: '', newPassword: '' });
    this.profileMessage.set('');
    this.profileError.set('');
    this.profileOpen.set(true);
  }

  protected async saveProfile() {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    const value = this.profileForm.getRawValue();
    this.profileSaving.set(true);
    this.profileError.set('');
    try {
      const account = await this.authApi.updateProfile(value.name.trim(), value.email.trim());
      this.account.set(account);
      this.profileMessage.set('Account details updated');
    } catch (error) {
      this.profileError.set(this.errorText(error));
    } finally {
      this.profileSaving.set(false);
    }
  }

  protected async changePassword() {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const value = this.passwordForm.getRawValue();
    this.profileSaving.set(true);
    this.profileError.set('');
    try {
      const result = await this.authApi.changePassword(value.currentPassword, value.newPassword);
      this.passwordForm.reset({ currentPassword: '', newPassword: '' });
      this.profileMessage.set(result.message);
    } catch (error) {
      this.profileError.set(this.errorText(error));
    } finally {
      this.profileSaving.set(false);
    }
  }

  protected async logout() {
    this.profileSaving.set(true);
    try {
      await this.authApi.logout();
    } finally {
      this.setAuthMode('login');
      this.authForm.reset({ name: '', email: '', password: '' });
      this.profileOpen.set(false);
      this.account.set(null);
      this.products.set([]);
      this.categories.set([]);
      this.summary.set(null);
      this.profileSaving.set(false);
    }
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
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.account.set(null);
        this.products.set([]);
        this.categories.set([]);
        this.summary.set(null);
        return;
      }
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
    this.adjustmentMode.set('add');
    this.adjustmentQuantity.set(1);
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
    if (
      this.adjustmentForm.invalid ||
      !this.selectedProduct() ||
      this.projectedStock() < 0
    ) {
      this.adjustmentForm.markAllAsTouched();
      return;
    }
    const value = this.adjustmentForm.getRawValue();
    const product = this.selectedProduct()!;
    this.saving.set(true);
    try {
      const result = await this.api.adjustStock(
        product.id,
        Number(value.quantityChange) * (this.adjustmentMode() === 'add' ? 1 : -1),
        value.reason.trim(),
      );
      this.products.update((products) =>
        products.map((current) =>
          current.id === result.product.id ? result.product : current,
        ),
      );
      this.closeModal();
      this.showSuccess('Stock adjustment recorded');
      void this.refresh();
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

  protected productImage(product: Product) {
    const images = PRODUCT_PHOTOS[product.category.name] ?? PRODUCT_PHOTOS['Electronics'];
    const name = product.name.toLowerCase();
    let photoIndex = 0;

    if (product.category.name === 'Electronics') {
      if (name.includes('keyboard')) photoIndex = 0;
      else if (name.includes('mouse')) photoIndex = 3;
      else if (name.includes('webcam')) photoIndex = 6;
      else if (name.includes('monitor')) photoIndex = 2;
      else if (name.includes('speaker')) photoIndex = 5;
      else if (name.includes('headset') || name.includes('earbud')) photoIndex = 4;
      else photoIndex = 1;
    } else if (product.category.name === 'Office') {
      if (name.includes('paper') || name.includes('notebook') || name.includes('file') || name.includes('label')) photoIndex = 0;
      else if (name.includes('pen') || name.includes('marker')) photoIndex = 3;
      else photoIndex = 2;
    } else if (product.category.name === 'Furniture') {
      if (name.includes('chair') || name.includes('footrest')) photoIndex = 1;
      else if (name.includes('desk') || name.includes('table') || name.includes('lamp')) photoIndex = 0;
      else if (name.includes('cabinet') || name.includes('bookshelf')) photoIndex = 3;
      else photoIndex = 2;
    } else if (product.category.name === 'Supplies') {
      if (name.includes('label')) photoIndex = 3;
      else if (name.includes('box') || name.includes('tape') || name.includes('wrap')) photoIndex = 0;
      else if (name.includes('wipe') || name.includes('sanitizer') || name.includes('glove')) photoIndex = 1;
      else photoIndex = 2;
    }

    const photoId = name.includes('label')
      ? 'photo-1781899710894-f9ecfea088f3'
      : images[photoIndex % images.length];
    return `https://images.unsplash.com/${photoId}?auto=format&fit=crop&crop=entropy&w=120&h=120&q=75`;
  }

  protected productImageFailed(productId: string) {
    this.failedProductImages.update((failed) => new Set(failed).add(productId));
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
    this.errorMessage.set(this.errorText(error));
    this.successMessage.set('');
  }

  private setAuthError(error: unknown) {
    this.authError.set(this.errorText(error));
  }

  private errorText(error: unknown) {
    const response = error instanceof HttpErrorResponse ? error.error : null;
    const message = response?.message;
    return Array.isArray(message)
      ? message.join('. ')
      : typeof message === 'string'
        ? message
        : error instanceof Error
          ? error.message
          : 'The request could not be completed. Please try again.';
  }
}
