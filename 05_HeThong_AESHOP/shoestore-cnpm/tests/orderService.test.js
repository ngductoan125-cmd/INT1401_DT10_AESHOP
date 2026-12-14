const OrderService = require('../src/services/OrderService');

describe('OrderService Unit Tests (TDD)', () => {
  describe('checkStock(items, variantStockMap)', () => {
    test('returns valid: true when all items have sufficient stock', () => {
      const items = [
        { variantId: 1, quantity: 2 },
        { variantId: 2, quantity: 1 },
      ];
      const variantStockMap = { 1: 5, 2: 1 };

      const result = OrderService.checkStock(items, variantStockMap);
      expect(result).toEqual({ valid: true });
    });

    test('returns valid: false with "Không đủ hàng" when stock is insufficient', () => {
      const items = [{ variantId: 1, quantity: 2 }];
      const variantStockMap = { 1: 1 };

      const result = OrderService.checkStock(items, variantStockMap);
      expect(result).toEqual({ valid: false, message: 'Không đủ hàng' });
    });

    test('returns valid: false with "Không đủ hàng" when variant is missing from stock map', () => {
      const items = [{ variantId: 99, quantity: 1 }];
      const variantStockMap = { 1: 5 };

      const result = OrderService.checkStock(items, variantStockMap);
      expect(result).toEqual({ valid: false, message: 'Không đủ hàng' });
    });

    test('supports Map for variantStockMap', () => {
      const items = [{ variantId: 10, quantity: 3 }];
      const variantStockMap = new Map([[10, 3]]);

      const result = OrderService.checkStock(items, variantStockMap);
      expect(result).toEqual({ valid: true });
    });
  });

  describe('calculateTotal(items, options)', () => {
    test('calculates subtotal, discountAmount, shippingFee, and total correctly', () => {
      const items = [
        { unitPrice: 450000, quantity: 2 },
        { unitPrice: 300000, quantity: 1 },
      ];
      const result = OrderService.calculateTotal(items, {
        discountPercent: 10,
        shippingFee: 30000,
      });

      expect(result).toEqual({
        subtotal: 1200000,
        discountAmount: 120000,
        shippingFee: 30000,
        total: 1110000,
      });
    });

    test('defaults discountPercent and shippingFee to 0 when omitted', () => {
      const items = [{ unitPrice: 500000, quantity: 1 }];
      const result = OrderService.calculateTotal(items);

      expect(result).toEqual({
        subtotal: 500000,
        discountAmount: 0,
        shippingFee: 0,
        total: 500000,
      });
    });

    test('returns zeroed totals for empty items list', () => {
      const result = OrderService.calculateTotal([], { shippingFee: 0 });
      expect(result).toEqual({
        subtotal: 0,
        discountAmount: 0,
        shippingFee: 0,
        total: 0,
      });
    });
  });

  describe('validateOrder(orderInput)', () => {
    test('throws "Giỏ hàng trống" when items array is empty', () => {
      expect(() =>
        OrderService.validateOrder({
          items: [],
          shippingName: 'Nguyễn Văn An',
          shippingPhone: '0901234567',
          shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
        })
      ).toThrow('Giỏ hàng trống');
    });

    test('throws error when shipping fields are missing or blank', () => {
      expect(() =>
        OrderService.validateOrder({
          items: [{ variantId: 1, quantity: 1 }],
          shippingName: '  ',
          shippingPhone: '0901234567',
          shippingAddress: '123 Lê Trọng Tấn',
        })
      ).toThrow();

      expect(() =>
        OrderService.validateOrder({
          items: [{ variantId: 1, quantity: 1 }],
          shippingName: 'Nguyễn Văn An',
          shippingPhone: '',
          shippingAddress: '123 Lê Trọng Tấn',
        })
      ).toThrow();

      expect(() =>
        OrderService.validateOrder({
          items: [{ variantId: 1, quantity: 1 }],
          shippingName: 'Nguyễn Văn An',
          shippingPhone: '0901234567',
          shippingAddress: '',
        })
      ).toThrow();
    });

    test('returns valid: true when items and shipping info are valid', () => {
      const result = OrderService.validateOrder({
        items: [{ variantId: 1, quantity: 1 }],
        shippingName: 'Nguyễn Văn An',
        shippingPhone: '0901234567',
        shippingAddress: '123 Lê Trọng Tấn, Hà Nội',
      });
      expect(result).toEqual({ valid: true });
    });
  });

  describe('canTransitionStatus(currentStatus, nextStatus)', () => {
    test('allows valid transitions: pending -> shipping, shipping -> delivered, pending -> cancelled', () => {
      expect(OrderService.canTransitionStatus('pending', 'shipping')).toBe(true);
      expect(OrderService.canTransitionStatus('shipping', 'delivered')).toBe(true);
      expect(OrderService.canTransitionStatus('pending', 'cancelled')).toBe(true);
    });

    test('rejects invalid transitions', () => {
      expect(OrderService.canTransitionStatus('delivered', 'pending')).toBe(false);
      expect(OrderService.canTransitionStatus('delivered', 'cancelled')).toBe(false);
      expect(OrderService.canTransitionStatus('cancelled', 'pending')).toBe(false);
      expect(OrderService.canTransitionStatus('cancelled', 'shipping')).toBe(false);
      expect(OrderService.canTransitionStatus('pending', 'delivered')).toBe(false);
      expect(OrderService.canTransitionStatus('shipping', 'pending')).toBe(false);
      expect(OrderService.canTransitionStatus('pending', 'pending')).toBe(false);
    });
  });

  describe('canCancelOrder(status)', () => {
    test('returns true only when status is pending', () => {
      expect(OrderService.canCancelOrder('pending')).toBe(true);
      expect(OrderService.canCancelOrder('shipping')).toBe(false);
      expect(OrderService.canCancelOrder('delivered')).toBe(false);
      expect(OrderService.canCancelOrder('cancelled')).toBe(false);
    });
  });
});
