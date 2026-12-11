import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary() {
    const [productCount, categoryCount, lowStockCount, valuation, recentAdjustments] =
      await Promise.all([
        this.prisma.product.count(),
        this.prisma.category.count(),
        this.prisma.product.count({
          where: { stockQuantity: { lte: this.prisma.product.fields.minStockLevel } },
        }),
        this.prisma.$queryRaw<{ totalValue: Prisma.Decimal | null }[]>`
          SELECT COALESCE(SUM("price" * "stockQuantity"), 0) AS "totalValue"
          FROM "Product"
        `,
        this.prisma.stockAdjustment.findMany({
          include: { product: { select: { id: true, name: true, sku: true } } },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
      ]);

    return {
      productCount,
      categoryCount,
      lowStockCount,
      inventoryValue: valuation[0]?.totalValue?.toString() ?? '0.00',
      recentAdjustments,
    };
  }
}