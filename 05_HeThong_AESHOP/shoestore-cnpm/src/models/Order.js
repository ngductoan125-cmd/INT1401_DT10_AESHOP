const OrderItem = require('./OrderItem');

const ORDER_STATUS = Object.freeze({
  PENDING: 'pending',
  SHIPPING: 'shipping',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
});

class Order {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.userId = data.userId ?? data.user_id ?? null;
    this.status = data.status ?? ORDER_STATUS.PENDING;
    this.shippingName = data.shippingName ?? data.shipping_name ?? '';
    this.shippingPhone = data.shippingPhone ?? data.shipping_phone ?? '';
    this.shippingAddress = data.shippingAddress ?? data.shipping_address ?? '';
    this.shippingMethod = data.shippingMethod ?? data.shipping_method ?? 'standard';
    this.paymentMethod = data.paymentMethod ?? data.payment_method ?? 'cod';
    this.paymentStatus = data.paymentStatus ?? data.payment_status ?? 'unpaid';
    this.paymentDetail = data.paymentDetail ?? data.payment_detail ?? '';
    this.paymentNote = data.paymentNote ?? data.payment_note ?? '';
    this.paidAt = data.paidAt ?? data.paid_at ?? null;
    this.shippingFee = Number(data.shippingFee ?? data.shipping_fee ?? 0);
    this.subtotalAmount = Number(data.subtotalAmount ?? data.subtotal_amount ?? 0);
    this.couponCode = data.couponCode ?? data.coupon_code ?? '';
    this.discountAmount = Number(data.discountAmount ?? data.discount_amount ?? 0);
    this.totalAmount = Number(data.totalAmount ?? data.total_amount ?? 0);
    this.notes = data.notes ?? '';
    this.createdAt = data.createdAt ?? data.created_at ?? null;
    this.updatedAt = data.updatedAt ?? data.updated_at ?? null;
    if (data.customerName ?? data.customer_name) {
      this.customerName = data.customerName ?? data.customer_name;
    }
    if (data.customerEmail ?? data.customer_email) {
      this.customerEmail = data.customerEmail ?? data.customer_email;
    }
    if (data.customerUsername ?? data.customer_username) {
      this.customerUsername = data.customerUsername ?? data.customer_username;
    }
    this.items = Array.isArray(data.items)
      ? data.items.map((item) => (item instanceof OrderItem ? item : new OrderItem(item)))
      : [];
  }
}

Order.STATUS = ORDER_STATUS;

module.exports = Order;
