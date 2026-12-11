import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StockAdjustment } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdjustStockDto } from './dto/adjust-stock.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(search?: string, categoryId?: string) {
    return this.prisma.product.findMany({
      where: {
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { sku: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
        ...(categoryId ? { categoryId } : {}),
      },
      include: { category: true },
      orderBy: [{ updatedAt: 'desc' }, { name: 'asc' }],
    });
  }

  findOne(id: string) {
    return this.prisma.product.findUniqueOrThrow({
      where: { id },
      include: { category: true },
    });
  }

  create(data: CreateProductDto) {
    return this.prisma.product.create({
      data: {
        ...data,
        price: new Prisma.Decimal(data.price),
      },
      include: { category: true },
    });
  }

  update(id: string, data: UpdateProductDto) {
    const { price, ...rest } = data;
    return this.prisma.product.update({
      where: { id },
      data: {
        ...rest,
        ...(price !== undefined ? { price: new Prisma.Decimal(price) } : {}),
      },
      include: { category: true },
    });
  }

  remove(id: string) {
    return this.prisma.product.delete({ where: { id } });
  }

  async adjustStock(productId: string, data: AdjustStockDto) {
    return this.prisma.$transaction(
      async (transaction) => {
        const product = await transaction.product.findUnique({
          where: { id: productId },
        });
        if (!product) throw new NotFoundException('Product not found');

        const quantityAfter = product.stockQuantity + data.quantityChange;
        if (quantityAfter < 0) {
          throw new BadRequestException('Stock cannot be adjusted below zero');
        }

        const [updatedProduct, adjustment] = await Promise.all([
          transaction.product.update({
            where: { id: productId },
            data: { stockQuantity: quantityAfter },
            include: { category: true },
          }),
          transaction.stockAdjustment.create({
            data: {
              productId,
              quantityChange: data.quantityChange,
              quantityBefore: product.stockQuantity,
              quantityAfter,
              reason: data.reason,
            },
          }),
        ]);

        return { product: updatedProduct, adjustment };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  findAdjustments(productId: string): Promise<StockAdjustment[]> {
    return this.prisma.stockAdjustment.findMany({
      where: { productId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
}