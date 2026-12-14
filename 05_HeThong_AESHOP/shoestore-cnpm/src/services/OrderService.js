const { getDb } = require('../config/db');
const Order = require('../models/Order');
const CartRepository = require('../repositories/CartRepository');
const OrderRepository = require('../repositories/OrderRepository');
const paymentService = require('./PaymentService');
const shopFeatures = require('./ShopFeaturesService');
const { isValidPhone, phoneError } = require('../utils/validate');

const VALID_STATUS_TRANSITIONS = Object.freeze({
  [Order.STATUS.PENDING]: [Order.STATUS.SHIPPING, Order.STATUS.CANCELLED],
  [Order.STATUS.SHIPPING]: [Order.STATUS.DELIVERED],
  [Order.STATUS.DELIVERED]: [],
  [Order.STATUS.CANCELLED]: [],
});

function createAppError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Non-COD orders that stay unpaid/failed longer than this are cancelled
// automatically so they cannot hold stock (or a coupon) forever.
function unpaidOrderTtlMinutes() {
  const parsed = Number(process.env.UNPAID_ORDER_TTL_MINUTES);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 30;
}

class OrderService {
  constructor({ cartRepository, orderRepository, dbProvider } = {}) {
    this.cartRepository = cartRepository || new CartRepository();
    this.orderRepository = orderRepository || new OrderRepository();
    this.dbProvider = dbProvider || getDb;
  }

  /**
   * Check whether all items have sufficient stock against variantStockMap.
   * @param {Array<{variantId: number, quantity: number}>} items
   * @param {Object|Map} variantStockMap
   * @returns {{ valid: boolean, message?: string }}
   */
  static checkStock(items, variantStockMap) {
    if (!Array.isArray(items) || items.length === 0) {
      return { valid: false, message: 'Giỏ hàng trống' };
    }

    const isMap = variantStockMap instanceof Map;
    for (const item of items) {
      const variantId = item.variantId ?? item.variant_id;
      const quantity = Number(item.quantity ?? 0);
      const available = isMap
        ? variantStockMap.get(variantId)
        : variantStockMap && variantStockMap[variantId];

      if (available === undefined || available === null || quantity <= 0 || available < quantity) {
        return { valid: false, message: 'Không đủ hàng' };
      }
    }

    return { valid: true };
  }

  /**
   * Calculate order subtotal, discount, shipping fee, and total.
   * @param {Array<{unitPrice?: number, price?: number, quantity: number}>} items
   * @param {{ discountPercent?: number, shippingFee?: number }} [options]
   * @returns {{ subtotal: number, discountAmount: number, shippingFee: number, total: number }}
   */
  static calculateTotal(items, options = {}) {
    const safeItems = Array.isArray(items) ? items : [];
    const discountPercent = Math.max(0, Math.min(100, Number(options.discountPercent ?? 0) || 0));
    const shippingFee = Math.max(0, Number(options.shippingFee ?? 0) || 0);

    const subtotal = safeItems.reduce((sum, item) => {
      const unitPrice = Number(
        item.unitPrice ?? item.unit_price ?? item.finalPrice ?? item.final_price ?? item.price ?? 0
      );
      const quantity = Number(item.quantity ?? 0);
      return sum + unitPrice * quantity;
    }, 0);

    const percentDiscount = Math.round(subtotal * (discountPercent / 100));
    const fixedDiscount = Math.max(0, Number(options.discountAmount ?? 0) || 0);
    const discountAmount = Math.min(subtotal, percentDiscount + fixedDiscount);
    const total = Math.max(0, subtotal - discountAmount + shippingFee);

    return { subtotal, discountAmount, shippingFee, total };
  }

  /**
   * Validate order items and shipping details.
   * @param {{ items: Array, shippingName: string, shippingPhone: string, shippingAddress: string }} input
   * @returns {{ valid: boolean }}
   */
  static validateOrder({ items, shippingName, shippingPhone, shippingAddress } = {}) {
    if (!Array.isArray(items) || items.length === 0) {
      throw createAppError('Giỏ hàng trống', 400);
    }

    if (
      typeof shippingName !== 'string' ||
      !shippingName.trim() ||
      typeof shippingPhone !== 'string' ||
      !shippingPhone.trim() ||
      typeof shippingAddress !== 'string' ||
      !shippingAddress.trim()
    ) {
      throw createAppError('Vui lòng nhập đầy đủ thông tin giao hàng', 400);
    }

    if (!isValidPhone(shippingPhone.trim())) {
      throw createAppError(phoneError(), 400);
    }
    if (shippingName.trim().length > 100 || shippingAddress.trim().length > 255) {
      throw createAppError('Thông tin giao hàng quá dài', 400);
    }
    return { valid: true };
  }

  /**
   * Check whether an order status transition is allowed.
   * @param {string} currentStatus
   * @param {string} nextStatus
   * @returns {boolean}
   */
  static canTransitionStatus(currentStatus, nextStatus) {
    const allowed = VALID_STATUS_TRANSITIONS[currentStatus];
    if (!allowed) return false;
    return allowed.includes(nextStatus);
  }

  /**
   * Check whether an order with the given status can be cancelled by the customer.
   * @param {string} status
   * @returns {boolean}
   */
  static canCancelOrder(status) {
    return status === Order.STATUS.PENDING;
  }

  // Instance delegates so both static and instance calls work cleanly
  checkStock(items, variantStockMap) {
    return OrderService.checkStock(items, variantStockMap);
  }

  calculateTotal(items, options) {
    return OrderService.calculateTotal(items, options);
  }

  validateOrder(input) {
    return OrderService.validateOrder(input);
  }

  canTransitionStatus(currentStatus, nextStatus) {
    return OrderService.canTransitionStatus(currentStatus, nextStatus);
  }

  canCancelOrder(status) {
    return OrderService.canCancelOrder(status);
  }

  /**
   * Cancel non-COD orders left unpaid/failed past the TTL, restoring stock
   * and releasing any coupon. Bank transfers the customer already claimed
   * (payment_status = 'pending') are NOT expired: they wait for admin
   * reconciliation. Runs lazily on order-related requests and on an
   * interval from server.js. Returns how many orders were expired.
   */
  async expireUnpaidOrders(ttlMinutes = unpaidOrderTtlMinutes()) {
    const ttl = Math.max(1, Math.floor(Number(ttlMinutes)) || 30);
    const db = await this.dbProvider();
    return db.withTransaction(async (tx) => {
      const ids = await this.orderRepository.findExpiredUnpaidOrderIds(ttl, tx);
      let expired = 0;
      for (const id of ids) {
        const order = await this.orderRepository.findOrderById(id, tx);
        if (!order || order.status !== Order.STATUS.PENDING) continue;
        await this.orderRepository.updateOrderStatus(id, Order.STATUS.CANCELLED, tx);
        await this.orderRepository.updatePayment(id, { paymentStatus: 'failed' }, tx);
        await shopFeatures.releaseCouponForOrder(tx, id);
        for (const item of order.items) {
          if (item.variantId) {
            await this.orderRepository.restoreVariantStock(item.variantId, item.quantity, tx);
          }
        }
        expired += 1;
      }
      return expired;
    });
  }

  /**
   * Place an order inside a database transaction (US05, US13).
   * Card/wallet run in test mode (no real gateway): a declined test card
   * rejects the placement outright, so no order is created, no stock is
   * held, no coupon is consumed and the cart is left untouched.
   */
  async placeOrder(
    userId,
    {
      shippingName,
      shippingPhone,
      shippingAddress,
      shippingMethod = 'standard',
      notes = '',
      paymentMethod = 'cod',
      card = null,
      couponCode = '',
    } = {}
  ) {
    if (!paymentService.PAYMENT_METHODS.includes(paymentMethod)) {
      throw createAppError('Phương thức thanh toán không hợp lệ', 400);
    }
    // Card is validated in memory only; number/CVV are never stored.
    const cardResult = paymentMethod === 'card' ? paymentService.validateCard(card || {}) : null;
    if (cardResult && !cardResult.approved) {
      throw createAppError(
        'Thanh toán thẻ bị từ chối (chế độ thử nghiệm). Đơn chưa được tạo, giỏ hàng và mã giảm giá được giữ nguyên.',
        402
      );
    }
    await this.expireUnpaidOrders();
    const db = await this.dbProvider();

    return db.withTransaction(async (tx) => {
      const cart = await this.cartRepository.getCartWithItems(userId, tx);
      OrderService.validateOrder({
        items: cart.items,
        shippingName,
        shippingPhone,
        shippingAddress,
      });

      const stockMap = new Map();
      for (const item of cart.items) {
        stockMap.set(item.variantId, item.stock);
      }

      const stockCheck = OrderService.checkStock(cart.items, stockMap);
      if (!stockCheck.valid) {
        throw createAppError(stockCheck.message, 400);
      }

      if (!['standard', 'express'].includes(shippingMethod)) {
        throw createAppError('Phương thức vận chuyển không hợp lệ', 400);
      }
      if (typeof notes !== 'string' || notes.length > 500) {
        throw createAppError('Ghi chú không hợp lệ hoặc quá dài (tối đa 500 ký tự)', 400);
      }
      if (cart.items.some((item) => item.isActive === false || item.isActive === 0)) {
        throw createAppError('Có sản phẩm trong giỏ đã ngừng bán, vui lòng xóa khỏi giỏ', 400);
      }
      const shippingFee = shippingMethod === 'express' ? 30000 : 0;
      const subtotalOnly = OrderService.calculateTotal(cart.items, {});
      // Coupon is checked against the server-side subtotal inside the same
      // transaction that creates the order, so usage limits cannot race.
      const checkedCoupon = couponCode
        ? await shopFeatures.checkCoupon(tx, {
            code: couponCode,
            userId,
            subtotal: subtotalOnly.subtotal,
          })
        : null;
      const totals = OrderService.calculateTotal(cart.items, {
        shippingFee,
        discountAmount: checkedCoupon ? checkedCoupon.discountAmount : 0,
      });
      let paymentStatus = 'unpaid';
      let paymentDetail = '';
      if (paymentMethod === 'card') {
        // Declined cards were rejected above, before any stock/coupon use.
        paymentStatus = 'paid';
        paymentDetail = `${cardResult.brand} **** ${cardResult.last4}`;
      } else if (paymentService.WALLET_METHODS.includes(paymentMethod)) {
        paymentDetail = paymentService.WALLET_LABELS[paymentMethod];
      } else if (paymentMethod === 'bank_transfer') {
        paymentDetail = 'Chuyển khoản ngân hàng / QR';
      }

      const orderId = await this.orderRepository.createOrder(
        {
          userId,
          status: Order.STATUS.PENDING,
          shippingName: shippingName.trim(),
          shippingPhone: shippingPhone.trim(),
          shippingAddress: shippingAddress.trim(),
          shippingMethod,
          paymentMethod,
          paymentStatus,
          paymentDetail,
          paidAt: paymentStatus === 'paid' ? new Date().toISOString() : null,
          shippingFee: totals.shippingFee,
          subtotalAmount: totals.subtotal,
          couponCode: checkedCoupon ? checkedCoupon.coupon.code : '',
          discountAmount: totals.discountAmount,
          totalAmount: totals.total,
          notes: notes.trim(),
        },
        tx
      );

      await this.orderRepository.updatePayment(
        orderId,
        { paymentStatus, paymentNote: `AESHOP${orderId}` },
        tx
      );

      for (const item of cart.items) {
        await this.orderRepository.createOrderItem(
          {
            orderId,
            productId: item.productId,
            variantId: item.variantId,
            productName: item.productName,
            size: item.size,
            color: item.color,
            unitPrice: item.unitPrice,
            quantity: item.quantity,
          },
          tx
        );

        const updated = await this.orderRepository.decrementVariantStock(
          item.variantId,
          item.quantity,
          tx
        );
        if (updated === 0) {
          throw createAppError('Không đủ hàng', 400);
        }
      }

      if (checkedCoupon) {
        await shopFeatures.redeemCoupon(tx, {
          coupon: checkedCoupon.coupon,
          userId,
          orderId,
          discountAmount: totals.discountAmount,
        });
      }

      await this.cartRepository.clearCart(cart.id, tx);
      return this.orderRepository.findOrderById(orderId, tx);
    });
  }

  /**
   * Get order history for a customer (US08).
   */
  async getMyOrders(userId) {
    await this.expireUnpaidOrders();
    return this.orderRepository.findOrdersByUserId(userId);
  }

  /**
   * Cancel a customer's own pending order and restore variant stock (US08).
   */
  async cancelOrder(orderId, userId) {
    const db = await this.dbProvider();
    return db.withTransaction(async (tx) => {
      const order = await this.orderRepository.findOrderById(orderId, tx);
      if (!order) {
        throw createAppError('Không tìm thấy đơn hàng', 404);
      }
      if (order.userId !== userId) {
        throw createAppError('Bạn không có quyền hủy đơn hàng này', 403);
      }
      if (!OrderService.canCancelOrder(order.status)) {
        throw createAppError('Chỉ có thể hủy đơn hàng đang chờ xác nhận', 400);
      }

      await this.orderRepository.updateOrderStatus(orderId, Order.STATUS.CANCELLED, tx);
      if (order.paymentStatus === 'paid') {
        await this.orderRepository.updatePayment(orderId, { paymentStatus: 'refunded' }, tx);
      }
      await shopFeatures.releaseCouponForOrder(tx, orderId);
      for (const item of order.items) {
        if (item.variantId) {
          await this.orderRepository.restoreVariantStock(item.variantId, item.quantity, tx);
        }
      }

      return this.orderRepository.findOrderById(orderId, tx);
    });
  }

  async getOrderDetail(orderId, user) {
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw createAppError('Mã đơn hàng không hợp lệ', 400);
    }
    const order = await this.orderRepository.findOrderById(orderId);
    if (!order) throw createAppError('Không tìm thấy đơn hàng', 404);
    if (user.role !== 'admin' && order.userId !== user.id) {
      throw createAppError('Bạn không có quyền xem đơn hàng này', 403);
    }
    return order;
  }

  /** Customer says they transferred (bank) or confirms the TEST-MODE wallet QR.
   *  Wallets have no real gateway/webhook in this build (US14 Won't):
   *  confirming only simulates a successful gateway callback. */
  async confirmPaymentByCustomer(orderId, userId) {
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw createAppError('Mã đơn hàng không hợp lệ', 400);
    }
    await this.expireUnpaidOrders();
    const db = await this.dbProvider();
    return db.withTransaction(async (tx) => {
      const order = await this.orderRepository.findOrderById(orderId, tx);
      if (!order) throw createAppError('Không tìm thấy đơn hàng', 404);
      if (order.userId !== userId) throw createAppError('Bạn không có quyền với đơn hàng này', 403);
      if (!['pending', 'shipping'].includes(order.status)) {
        throw createAppError('Đơn hàng không còn ở trạng thái chờ thanh toán (có thể đã hết hạn thanh toán)', 400);
      }
      if (order.paymentMethod === 'bank_transfer') {
        if (!['unpaid', 'failed'].includes(order.paymentStatus)) {
          throw createAppError('Đơn hàng không ở trạng thái chờ chuyển khoản', 400);
        }
        await this.orderRepository.updatePayment(orderId, { paymentStatus: 'pending' }, tx);
      } else if (paymentService.WALLET_METHODS.includes(order.paymentMethod)) {
        if (!['unpaid', 'failed'].includes(order.paymentStatus)) {
          throw createAppError('Đơn hàng đã được thanh toán hoặc đang chờ xác nhận', 400);
        }
        // Test-mode wallet (no real gateway): confirming simulates a
        // successful gateway callback. Never present this as real payment.
        await this.orderRepository.updatePayment(orderId, { paymentStatus: 'paid' }, tx);
      } else {
        throw createAppError('Phương thức thanh toán này không cần xác nhận thủ công', 400);
      }
      return this.orderRepository.findOrderById(orderId, tx);
    });
  }

  /** Retry a failed test-mode card payment (legacy orders). Card data is never stored. */
  async payOrderByCard(orderId, userId, card) {
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw createAppError('Mã đơn hàng không hợp lệ', 400);
    }
    const result = paymentService.validateCard(card || {});
    await this.expireUnpaidOrders();
    const db = await this.dbProvider();
    return db.withTransaction(async (tx) => {
      const order = await this.orderRepository.findOrderById(orderId, tx);
      if (!order) throw createAppError('Không tìm thấy đơn hàng', 404);
      if (order.userId !== userId) throw createAppError('Bạn không có quyền với đơn hàng này', 403);
      if (order.paymentMethod !== 'card') {
        throw createAppError('Đơn hàng này không thanh toán bằng thẻ', 400);
      }
      if (!['pending', 'shipping'].includes(order.status)) {
        throw createAppError('Đơn hàng không còn ở trạng thái chờ thanh toán', 400);
      }
      if (!['unpaid', 'failed'].includes(order.paymentStatus)) {
        throw createAppError('Đơn hàng đã được thanh toán hoặc đã hoàn tiền', 400);
      }
      await this.orderRepository.updatePayment(
        orderId,
        {
          paymentStatus: result.approved ? 'paid' : 'failed',
          paymentDetail: `${result.brand} **** ${result.last4}`,
        },
        tx
      );
      return this.orderRepository.findOrderById(orderId, tx);
    });
  }

  /** Admin confirms/rejects/refunds a payment, with valid transitions only. */
  async updatePaymentStatus(orderId, nextStatus) {
    const TRANSITIONS = {
      unpaid: ['pending', 'paid', 'failed'],
      pending: ['paid', 'failed', 'unpaid'],
      failed: ['paid', 'unpaid', 'pending'],
      paid: ['refunded'],
      refunded: [],
    };
    if (!Object.prototype.hasOwnProperty.call(TRANSITIONS, nextStatus)) {
      throw createAppError('Trạng thái thanh toán không hợp lệ', 400);
    }
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw createAppError('Mã đơn hàng không hợp lệ', 400);
    }
    const db = await this.dbProvider();
    return db.withTransaction(async (tx) => {
      const order = await this.orderRepository.findOrderById(orderId, tx);
      if (!order) throw createAppError('Không tìm thấy đơn hàng', 404);
      if (!TRANSITIONS[order.paymentStatus].includes(nextStatus)) {
        throw createAppError(
          `Không thể chuyển trạng thái thanh toán từ ${order.paymentStatus} sang ${nextStatus}`,
          400
        );
      }
      if (order.status === 'cancelled' && nextStatus !== 'refunded') {
        throw createAppError('Đơn hàng đã hủy, chỉ có thể ghi nhận hoàn tiền', 400);
      }
      await this.orderRepository.updatePayment(orderId, { paymentStatus: nextStatus }, tx);
      return this.orderRepository.findOrderById(orderId, tx);
    });
  }

  /**
   * List all orders for admin (US07).
   */
  async getAllOrders(filters = {}) {
    if (filters.status && !Object.values(Order.STATUS).includes(filters.status)) {
      throw createAppError('Trạng thái đơn hàng không hợp lệ', 400);
    }
    await this.expireUnpaidOrders();
    return this.orderRepository.findAllOrders(filters);
  }

  /**
   * Update order status as admin (US07).
   */
  async updateOrderStatus(orderId, nextStatus) {
    const db = await this.dbProvider();
    return db.withTransaction(async (tx) => {
      const order = await this.orderRepository.findOrderById(orderId, tx);
      if (!order) {
        throw createAppError('Không tìm thấy đơn hàng', 404);
      }

      if (!OrderService.canTransitionStatus(order.status, nextStatus)) {
        throw createAppError('Chuyển trạng thái không hợp lệ', 400);
      }
      if (
        nextStatus !== Order.STATUS.CANCELLED &&
        order.paymentMethod !== 'cod' &&
        order.paymentStatus !== 'paid'
      ) {
        throw createAppError('Đơn hàng chưa thanh toán, không thể giao hàng', 400);
      }

      await this.orderRepository.updateOrderStatus(orderId, nextStatus, tx);
      if (nextStatus === Order.STATUS.DELIVERED && order.paymentMethod === 'cod' && order.paymentStatus !== 'paid') {
        await this.orderRepository.updatePayment(orderId, { paymentStatus: 'paid' }, tx);
      }
      if (nextStatus === Order.STATUS.CANCELLED && order.paymentStatus === 'paid') {
        await this.orderRepository.updatePayment(orderId, { paymentStatus: 'refunded' }, tx);
      }
      if (nextStatus === Order.STATUS.CANCELLED) {
        await shopFeatures.releaseCouponForOrder(tx, orderId);
        for (const item of order.items) {
          if (item.variantId) {
            await this.orderRepository.restoreVariantStock(item.variantId, item.quantity, tx);
          }
        }
      }

      return this.orderRepository.findOrderById(orderId, tx);
    });
  }

  /**
   * Get admin revenue and order statistics (US09).
   */
  async getAdminStats() {
    return this.orderRepository.getStats();
  }
}

module.exports = OrderService;
