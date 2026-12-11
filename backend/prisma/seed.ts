import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const categoryRows = [
    { name: 'Electronics', description: 'Devices and accessories' },
    { name: 'Office', description: 'Workspace essentials' },
    { name: 'Furniture', description: 'Fixtures and seating' },
    { name: 'Supplies', description: 'Everyday operating supplies' },
  ];

  const categories = await Promise.all(
    categoryRows.map((category) =>
      prisma.category.upsert({
        where: { name: category.name },
        update: {},
        create: category,
      }),
    ),
  );

  const products = [
    { sku: 'ELE-1042', name: 'Wireless keyboard', category: categories[0], price: '89.00', stockQuantity: 24, minStockLevel: 8 },
    { sku: 'ELE-1088', name: 'USB-C hub, 7-port', category: categories[0], price: '64.50', stockQuantity: 6, minStockLevel: 10 },
    { sku: 'ELE-1125', name: 'Bluetooth earbuds', category: categories[0], price: '49.99', stockQuantity: 18, minStockLevel: 7 },
    { sku: 'ELE-1140', name: '4K webcam', category: categories[0], price: '129.00', stockQuantity: 7, minStockLevel: 5 },
    { sku: 'ELE-1164', name: 'Noise-cancelling headset', category: categories[0], price: '179.00', stockQuantity: 4, minStockLevel: 6 },
    { sku: 'ELE-1181', name: 'Portable SSD, 1 TB', category: categories[0], price: '119.00', stockQuantity: 12, minStockLevel: 4 },
    { sku: 'ELE-1206', name: 'USB-C monitor, 27-inch', category: categories[0], price: '349.00', stockQuantity: 5, minStockLevel: 3 },
    { sku: 'ELE-1233', name: 'Wireless mouse, ergonomic', category: categories[0], price: '39.50', stockQuantity: 21, minStockLevel: 8 },
    { sku: 'OFF-2014', name: 'A4 copy paper, 5 reams', category: categories[1], price: '32.00', stockQuantity: 42, minStockLevel: 12 },
    { sku: 'OFF-2031', name: 'Desk organizer', category: categories[1], price: '18.75', stockQuantity: 3, minStockLevel: 6 },
    { sku: 'FUR-3010', name: 'Task chair, graphite', category: categories[2], price: '289.00', stockQuantity: 11, minStockLevel: 4 },
    { sku: 'SUP-4002', name: 'Shipping labels, 500 pack', category: categories[3], price: '14.25', stockQuantity: 0, minStockLevel: 10 },
  ];

  for (const product of products) {
    await prisma.product.upsert({
      where: { sku: product.sku },
      update: {},
      create: {
        sku: product.sku,
        name: product.name,
        price: product.price,
        stockQuantity: product.stockQuantity,
        minStockLevel: product.minStockLevel,
        categoryId: product.category.id,
      },
    });
  }

  const bulkCatalogs = [
    {
      category: categories[0],
      skuPrefix: 'ELE',
      basePrice: 18.99,
      priceRange: 480,
      names: [
        'Wireless mouse',
        'USB-C charger',
        '4K monitor',
        'Bluetooth speaker',
        'Wireless headset',
        'HD webcam',
        'Portable SSD',
        'Mechanical keyboard',
        'Wi-Fi router',
        'USB microphone',
      ],
    },
    {
      category: categories[1],
      skuPrefix: 'OFF',
      basePrice: 2.49,
      priceRange: 48,
      names: [
        'A4 copy paper',
        'Ballpoint pens',
        'Sticky notes',
        'Lever arch file',
        'Desktop stapler',
        'Spiral notebook',
        'Desk organizer',
        'Whiteboard markers',
        'Shipping labels',
        'Tape dispenser',
      ],
    },
    {
      category: categories[2],
      skuPrefix: 'FUR',
      basePrice: 39.99,
      priceRange: 760,
      names: [
        'Ergonomic chair',
        'Sit-stand desk',
        'Monitor arm',
        'Storage cabinet',
        'Bookshelf',
        'Meeting table',
        'Guest chair',
        'Filing cabinet',
        'Desk lamp',
        'Footrest',
      ],
    },
    {
      category: categories[3],
      skuPrefix: 'SUP',
      basePrice: 1.99,
      priceRange: 92,
      names: [
        'Shipping box',
        'Packing tape',
        'Bubble wrap',
        'Cleaning wipes',
        'Hand sanitizer',
        'Trash liners',
        'AA batteries',
        'Nitrile gloves',
        'Label roll',
        'Cable ties',
      ],
    },
  ];

  const bulkProducts = bulkCatalogs.flatMap((catalog, categoryIndex) =>
    Array.from({ length: 50 }, (_, index) => ({
      sku: `${catalog.skuPrefix}-BULK-${String(index + 1).padStart(3, '0')}`,
      name: `${catalog.names[index % catalog.names.length]} - Series ${String(Math.floor(index / catalog.names.length) + 1).padStart(2, '0')}`,
      price: (
        catalog.basePrice +
        ((index * 17 + categoryIndex * 23) % catalog.priceRange)
      ).toFixed(2),
      stockQuantity: ((index * 7 + categoryIndex * 3) % 46) + 2,
      minStockLevel: (index % 8) + 4,
      categoryId: catalog.category.id,
    })),
  );

  await prisma.product.createMany({ data: bulkProducts, skipDuplicates: true });

  const seededProducts = await prisma.product.findMany({
    where: { sku: { in: bulkProducts.map(({ sku }) => sku) } },
    select: { id: true, sku: true, stockQuantity: true },
  });
  const initialStockBySku = new Map(
    bulkProducts.map(({ sku, stockQuantity }) => [sku, stockQuantity] as const),
  );

  await prisma.stockAdjustment.createMany({
    data: seededProducts.map((product) => {
      const initialStock = initialStockBySku.get(product.sku) ?? product.stockQuantity;
      return {
        id: `seed-opening-${product.sku.toLowerCase()}`,
        productId: product.id,
        quantityChange: initialStock,
        quantityBefore: 0,
        quantityAfter: initialStock,
        reason: 'Opening balance from seeded inventory',
      };
    }),
    skipDuplicates: true,
  });
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());