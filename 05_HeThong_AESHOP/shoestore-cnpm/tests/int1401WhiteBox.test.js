// INT1401 DT10 white-box unit tests (automation level 3).
// Functions under test and cyclomatic complexity (predicate count + 1):
//   computeCouponDiscount  V(G) = 3   (percent? / maxDiscount > 0)
//   OrderService.calculateTotal V(G) ~= 12 (fallbacks, clamps, loop)
//   OrderService.checkStock     V(G) ~= 11 (empty, map/object, 4 reject guards)
//   OrderService.canTransitionStatus V(G) = 2 (unknown status guard)
const { computeCouponDiscount } = require('../src/services/ShopFeaturesService');
const OrderService = require('../src/services/OrderService');

describe('WB1 computeCouponDiscount', () => {
  const percent = { discountType: 'percent', discountValue: 10, maxDiscount: 200000 };
  test('percent without hitting cap', () => {
    expect(computeCouponDiscount(percent, 500000)).toBe(50000);
  });
  test('percent hitting cap', () => {
    expect(computeCouponDiscount({ ...percent, discountValue: 15, maxDiscount: 300000 }, 2500000)).toBe(300000);
  });
  test('percent with no cap (maxDiscount = 0)', () => {
    expect(computeCouponDiscount({ ...percent, maxDiscount: 0 }, 500000)).toBe(50000);
  });
  test('fixed discount', () => {
    expect(computeCouponDiscount({ discountType: 'fixed', discountValue: 50000, maxDiscount: 0 }, 1000000)).toBe(50000);
  });
  test('fixed discount larger than subtotal is clamped to subtotal', () => {
    expect(computeCouponDiscount({ discountType: 'fixed', discountValue: 50000, maxDiscount: 0 }, 30000)).toBe(30000);
  });
  test('zero / negative / non-numeric subtotal yields 0', () => {
    expect(computeCouponDiscount(percent, 0)).toBe(0);
    expect(computeCouponDiscount(percent, -100)).toBe(0);
    expect(computeCouponDiscount(percent, 'abc')).toBe(0);
  });
  test('percent rounding', () => {
    expect(computeCouponDiscount(percent, 499999)).toBe(50000);
  });
});

describe('WB2 OrderService.calculateTotal', () => {
  test('plain subtotal, standard shipping', () => {
    expect(OrderService.calculateTotal([{ unitPrice: 500000, quantity: 2 }], {}))
      .toEqual({ subtotal: 1000000, discountAmount: 0, shippingFee: 0, total: 1000000 });
  });
  test('express shipping fee added', () => {
    expect(OrderService.calculateTotal([{ unitPrice: 500000, quantity: 1 }], { shippingFee: 30000 }).total)
      .toBe(530000);
  });
  test('fixed discount subtracted', () => {
    const r = OrderService.calculateTotal([{ unitPrice: 500000, quantity: 1 }], { discountAmount: 50000 });
    expect(r.discountAmount).toBe(50000);
    expect(r.total).toBe(450000);
  });
  test('discount larger than subtotal clamped, total never negative', () => {
    const r = OrderService.calculateTotal([{ unitPrice: 100000, quantity: 1 }], { discountAmount: 999999 });
    expect(r.discountAmount).toBe(100000);
    expect(r.total).toBe(0);
  });
  test('percent discount path', () => {
    const r = OrderService.calculateTotal([{ unitPrice: 1000000, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountAmount).toBe(100000);
    expect(r.total).toBe(900000);
  });
  test('discountPercent clamped to 0..100 and negative shipping ignored', () => {
    const r = OrderService.calculateTotal([{ unitPrice: 100000, quantity: 1 }],
      { discountPercent: 250, shippingFee: -5000 });
    expect(r.discountAmount).toBe(100000);
    expect(r.shippingFee).toBe(0);
    expect(r.total).toBe(0);
  });
  test('empty / non-array items', () => {
    expect(OrderService.calculateTotal([], {}).total).toBe(0);
    expect(OrderService.calculateTotal(null, {}).subtotal).toBe(0);
  });
  test('price field fallbacks (unit_price / finalPrice / price)', () => {
    const r = OrderService.calculateTotal([
      { unit_price: 100000, quantity: 1 },
      { finalPrice: 200000, quantity: 1 },
      { price: 300000, quantity: 1 },
    ], {});
    expect(r.subtotal).toBe(600000);
  });
});

describe('WB3 OrderService.checkStock', () => {
  test('empty / non-array cart rejected', () => {
    expect(OrderService.checkStock([], new Map()).valid).toBe(false);
    expect(OrderService.checkStock(null, new Map()).valid).toBe(false);
  });
  test('sufficient stock with Map', () => {
    expect(OrderService.checkStock([{ variantId: 1, quantity: 2 }], new Map([[1, 5]])).valid).toBe(true);
  });
  test('sufficient stock with plain object and variant_id alias', () => {
    expect(OrderService.checkStock([{ variant_id: 7, quantity: 1 }], { 7: 1 }).valid).toBe(true);
  });
  test('quantity exactly equals stock (boundary)', () => {
    expect(OrderService.checkStock([{ variantId: 1, quantity: 5 }], new Map([[1, 5]])).valid).toBe(true);
  });
  test('quantity exceeds stock', () => {
    expect(OrderService.checkStock([{ variantId: 1, quantity: 6 }], new Map([[1, 5]])).valid).toBe(false);
  });
  test('unknown variant (available undefined)', () => {
    expect(OrderService.checkStock([{ variantId: 99, quantity: 1 }], new Map()).valid).toBe(false);
  });
  test('zero quantity rejected', () => {
    expect(OrderService.checkStock([{ variantId: 1, quantity: 0 }], new Map([[1, 5]])).valid).toBe(false);
  });
  test('second item failing fails the whole check', () => {
    const items = [{ variantId: 1, quantity: 1 }, { variantId: 2, quantity: 9 }];
    expect(OrderService.checkStock(items, new Map([[1, 5], [2, 3]])).valid).toBe(false);
  });
});

describe('WB4 OrderService.canTransitionStatus', () => {
  test('allowed transitions', () => {
    expect(OrderService.canTransitionStatus('pending', 'shipping')).toBe(true);
    expect(OrderService.canTransitionStatus('pending', 'cancelled')).toBe(true);
    expect(OrderService.canTransitionStatus('shipping', 'delivered')).toBe(true);
  });
  test('skipping a state is rejected', () => {
    expect(OrderService.canTransitionStatus('pending', 'delivered')).toBe(false);
  });
  test('terminal states have no outgoing transitions', () => {
    expect(OrderService.canTransitionStatus('delivered', 'cancelled')).toBe(false);
    expect(OrderService.canTransitionStatus('cancelled', 'pending')).toBe(false);
  });
  test('backwards transition rejected', () => {
    expect(OrderService.canTransitionStatus('shipping', 'pending')).toBe(false);
  });
  test('unknown current status rejected', () => {
    expect(OrderService.canTransitionStatus('unknown', 'shipping')).toBe(false);
  });
});
