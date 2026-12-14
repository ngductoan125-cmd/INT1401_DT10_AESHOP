const productService = require('../services/ProductService');

class ProductController {
  async list(req, res) {
    try {
      const currentUser = req.session ? req.session.user : null;
      const products = await productService.listProducts(req.query || {}, currentUser);
      return res.status(200).json({ products });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        error: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async getById(req, res) {
    try {
      const currentUser = req.session ? req.session.user : null;
      const product = await productService.getProductById(req.params.id, currentUser);
      return res.status(200).json({ product });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        error: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async create(req, res) {
    try {
      const product = await productService.createProduct(req.body || {});
      return res.status(201).json({ product });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        error: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async update(req, res) {
    try {
      const product = await productService.updateProduct(req.params.id, req.body || {});
      return res.status(200).json({ product });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        error: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async toggleActive(req, res) {
    try {
      const product = await productService.toggleProductActive(req.params.id);
      return res.status(200).json({ product });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        error: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async upsertVariant(req, res) {
    try {
      const variant = await productService.upsertVariant(req.params.id, req.body || {});
      return res.status(200).json({ variant });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        error: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }

  async updateVariantStock(req, res) {
    try {
      const { stock } = req.body || {};
      const variant = await productService.updateVariantStock(req.params.variantId, stock);
      return res.status(200).json({ variant });
    } catch (err) {
      if (!err.statusCode || err.statusCode >= 500) console.error(err);
      return res.status(err.statusCode || 500).json({
        error: err.statusCode && err.statusCode < 500 ? err.message : 'Lỗi máy chủ, vui lòng thử lại sau',
      });
    }
  }
}

module.exports = new ProductController();
