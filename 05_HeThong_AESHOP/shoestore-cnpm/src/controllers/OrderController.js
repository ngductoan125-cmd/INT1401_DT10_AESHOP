const OrderService = require('../services/OrderService');
const paymentService = require('../services/PaymentService');

class OrderController {
  constructor({ orderService } = {}) {
    this.orderService = orderService || new OrderService();
    this.placeOrder = this.placeOrder.bind(this);
    this.getMyOrders = this.getMyOrders.bind(this);
    this.cancelOrder = this.cancelOrder.bind(this);
    this.getAllOrders = this.getAllOrders.bind(this);
    this.updateOrderStatus = this.updateOrderStatus.bind(this);
    this.getAdminStats = this.getAdminStats.bind(this);
    this.getOrderDetail = this.getOrderDetail.bind(this);
    this.confirmPayment = this.confirmPayment.bind(this);
    this.payByCard = this.payByCard.bind(this);
    this.updatePaymentStatus = this.updatePaymentStatus.bind(this);
    this.getPaymentConfig = this.getPaymentConfig.bind(this);
  }

  async placeOrder(req, res) {
    try {
      const userId = req.session.user.id;
      const body = req.body || {};
      const order = await this.orderService.placeOrder(userId, {
        shippingName: body.shippingName ?? body.shipping_name,
        shippingPhone: body.shippingPhone ?? body.shipping_phone,
        shippingAddress: body.shippingAddress ?? body.shipping_address,
        shippingMethod: body.shippingMethod ?? body.shipping_method ?? 'standard',
        paymentMethod: body.paymentMethod ?? body.payment_method ?? 'cod',
        card: body.card || null,
        couponCode: body.couponCode ?? body.coupon_code ?? '',
        notes: body.notes ?? '',
      });
      const paymentInfo = await paymentService.buildPaymentInfo(order);
      const message = 'Đặt hàng thành công';
      return res.status(201).json({ message, order, paymentInfo });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async getMyOrders(req, res) {
    try {
      const userId = req.session.user.id;
      const orders = await this.orderService.getMyOrders(userId);
      return res.json({ orders });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async cancelOrder(req, res) {
    try {
      const userId = req.session.user.id;
      const orderId = Number(req.params.id);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        return res.status(400).json({ message: 'Mã đơn hàng không hợp lệ' });
      }
      const order = await this.orderService.cancelOrder(orderId, userId);
      return res.json({ message: 'Đã hủy đơn hàng', order });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async getAllOrders(req, res) {
    try {
      const status = req.query.status || undefined;
      const orders = await this.orderService.getAllOrders({ status });
      return res.json({ orders });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async updateOrderStatus(req, res) {
    try {
      const orderId = Number(req.params.id);
      const nextStatus = req.body && req.body.status;
      if (!Number.isInteger(orderId) || orderId <= 0 || !nextStatus) {
        return res.status(400).json({ message: 'Dữ liệu cập nhật trạng thái không hợp lệ' });
      }
      const order = await this.orderService.updateOrderStatus(orderId, nextStatus);
      return res.json({ message: 'Cập nhật trạng thái thành công', order });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async getOrderDetail(req, res) {
    try {
      const order = await this.orderService.getOrderDetail(Number(req.params.id), req.session.user);
      const paymentInfo = await paymentService.buildPaymentInfo(order);
      return res.json({ order, paymentInfo });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async confirmPayment(req, res) {
    try {
      const order = await this.orderService.confirmPaymentByCustomer(
        Number(req.params.id),
        req.session.user.id
      );
      return res.json({
        message:
          order.paymentStatus === 'pending'
            ? 'Đã ghi nhận, cửa hàng sẽ xác nhận khi nhận được tiền'
            : 'Thanh toán thành công',
        order,
      });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async payByCard(req, res) {
    try {
      const order = await this.orderService.payOrderByCard(
        Number(req.params.id),
        req.session.user.id,
        (req.body || {}).card || req.body || {}
      );
      return res.json({
        message: order.paymentStatus === 'paid' ? 'Thanh toán thẻ thành công' : 'Thẻ bị từ chối',
        order,
      });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async updatePaymentStatus(req, res) {
    try {
      const order = await this.orderService.updatePaymentStatus(
        Number(req.params.id),
        (req.body || {}).paymentStatus || (req.body || {}).status
      );
      return res.json({ message: 'Đã cập nhật trạng thái thanh toán', order });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  getPaymentConfig(req, res) {
    const bank = paymentService.getBankConfig();
    return res.json({
      bankConfigured: bank.configured,
      bank: bank.configured
        ? { bankName: bank.bankName, accountNumber: bank.accountNumber, accountName: bank.accountName }
        : { ...paymentService.DEMO_BANK },
      methods: paymentService.PAYMENT_METHODS,
      paymentNote: 'Thanh toán thẻ và ví điện tử đang ở chế độ thử nghiệm, không phát sinh giao dịch thật.',
    });
  }

  async getAdminStats(req, res) {
    try {
      const stats = await this.orderService.getAdminStats();
      return res.json(stats);
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        message: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }
}

module.exports = OrderController;
