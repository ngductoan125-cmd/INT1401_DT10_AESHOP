const shopFeatures = require('../services/ShopFeaturesService');

function handle(res, err) {
  if (!err.statusCode || err.statusCode >= 500) console.error(err);
  return res.status(err.statusCode || 500).json({
    message:
      err.statusCode && err.statusCode < 500
        ? err.message
        : 'Lỗi máy chủ, vui lòng thử lại sau',
  });
}

class ShopFeaturesController {
  async listWishlist(req, res) {
    try {
      const items = await shopFeatures.listWishlist(req.session.user.id);
      return res.json({ items, count: items.length });
    } catch (err) { return handle(res, err); }
  }

  async addWishlist(req, res) {
    try {
      const result = await shopFeatures.addToWishlist(req.session.user.id, req.params.productId);
      return res.status(result.created ? 201 : 200).json({
        message: 'Đã thêm vào danh sách yêu thích', ...result,
      });
    } catch (err) { return handle(res, err); }
  }

  async removeWishlist(req, res) {
    try {
      const result = await shopFeatures.removeFromWishlist(req.session.user.id, req.params.productId);
      return res.json({ message: 'Đã bỏ khỏi danh sách yêu thích', ...result });
    } catch (err) { return handle(res, err); }
  }

  async toggleWishlist(req, res) {
    try {
      const result = await shopFeatures.toggleWishlist(req.session.user.id, req.params.productId);
      return res.json({
        message: result.wishlisted
          ? 'Đã thêm vào danh sách yêu thích'
          : 'Đã bỏ khỏi danh sách yêu thích',
        ...result,
      });
    } catch (err) { return handle(res, err); }
  }

  async listReviews(req, res) {
    try {
      const user = req.session ? req.session.user : null;
      return res.json(await shopFeatures.listReviews(req.params.id, user));
    } catch (err) { return handle(res, err); }
  }

  async upsertReview(req, res) {
    try {
      const data = await shopFeatures.upsertReview(req.session.user, req.params.id, req.body || {});
      return res.status(data.created ? 201 : 200).json({
        message: data.created ? 'Đã gửi đánh giá của bạn' : 'Đã cập nhật đánh giá của bạn',
        ...data,
      });
    } catch (err) { return handle(res, err); }
  }

  async deleteMyReview(req, res) {
    try {
      const data = await shopFeatures.deleteMyReview(req.session.user.id, req.params.id);
      return res.json({ message: 'Đã xóa đánh giá của bạn', ...data });
    } catch (err) { return handle(res, err); }
  }

  async deleteReviewAdmin(req, res) {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Mã đánh giá không hợp lệ' });
      }
      await shopFeatures.deleteReviewAsAdmin(id);
      return res.json({ message: 'Đã xóa đánh giá' });
    } catch (err) { return handle(res, err); }
  }

  async listCoupons(req, res) {
    try {
      return res.json({ coupons: await shopFeatures.listPublicCoupons() });
    } catch (err) { return handle(res, err); }
  }

  async validateCoupon(req, res) {
    try {
      const data = await shopFeatures.previewCoupon(
        req.session.user.id,
        (req.body || {}).code
      );
      return res.json({ message: `Áp dụng mã ${data.coupon.code} thành công`, ...data });
    } catch (err) { return handle(res, err); }
  }

  async adminListCoupons(req, res) {
    try {
      return res.json({ coupons: await shopFeatures.listAllCoupons() });
    } catch (err) { return handle(res, err); }
  }

  async adminCreateCoupon(req, res) {
    try {
      const coupon = await shopFeatures.createCoupon(req.body || {});
      return res.status(201).json({ message: 'Đã tạo mã giảm giá', coupon });
    } catch (err) { return handle(res, err); }
  }

  async adminUpdateCoupon(req, res) {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Mã giảm giá không hợp lệ' });
      }
      const coupon = await shopFeatures.updateCoupon(id, req.body || {});
      return res.json({ message: 'Đã cập nhật mã giảm giá', coupon });
    } catch (err) { return handle(res, err); }
  }

  async adminToggleCoupon(req, res) {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ message: 'Mã giảm giá không hợp lệ' });
      }
      const coupon = await shopFeatures.toggleCoupon(id);
      return res.json({
        message: coupon.isActive ? 'Đã bật mã giảm giá' : 'Đã tắt mã giảm giá',
        coupon,
      });
    } catch (err) { return handle(res, err); }
  }
}

module.exports = new ShopFeaturesController();
