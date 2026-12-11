import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from './products.service';

describe('ProductsService stock adjustments', () => {
  const product = {
    id: 'product-1',
    sku: 'OFF-101',
    name: 'Notebook',
    stockQuantity: 8,
  };
  let transaction: {
    product: {
      findUnique: jest.Mock;
      update: jest.Mock;
    };
    stockAdjustment: {
      create: jest.Mock;
    };
  };
  let prisma: PrismaService;
  let service: ProductsService;

  beforeEach(() => {
    transaction = {
      product: {
        findUnique: jest.fn().mockResolvedValue(product),
        update: jest.fn().mockResolvedValue({ ...product, stockQuantity: 11 }),
      },
      stockAdjustment: {
        create: jest.fn().mockResolvedValue({ id: 'adjustment-1' }),
      },
    };
    prisma = {
      $transaction: jest.fn((work: (tx: typeof transaction) => Promise<unknown>) =>
        work(transaction),
      ),
    } as unknown as PrismaService;
    service = new ProductsService(prisma);
  });

  it('updates the quantity and writes the audit record together', async () => {
    const result = await service.adjustStock('product-1', {
      quantityChange: 3,
      reason: 'Purchase order received',
    });

    expect(result.product.stockQuantity).toBe(11);
    expect(transaction.product.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { stockQuantity: 11 } }),
    );
    expect(transaction.stockAdjustment.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        quantityBefore: 8,
        quantityAfter: 11,
        quantityChange: 3,
      }),
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: 'Serializable' }),
    );
  });

  it('rejects a change that would make stock negative without writing', async () => {
    await expect(
      service.adjustStock('product-1', {
        quantityChange: -9,
        reason: 'Damaged goods',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction.product.update).not.toHaveBeenCalled();
    expect(transaction.stockAdjustment.create).not.toHaveBeenCalled();
  });

  it('returns not found when the product does not exist', async () => {
    transaction.product.findUnique.mockResolvedValue(null);

    await expect(
      service.adjustStock('missing', {
        quantityChange: 1,
        reason: 'Opening stock',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});