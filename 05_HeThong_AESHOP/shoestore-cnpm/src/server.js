const app = require('./app');
const { getDb } = require('./config/db');
const OrderService = require('./services/OrderService');

const PORT = process.env.PORT || 3000;

async function start() {
  await getDb();
  // Periodically cancel non-COD orders left unpaid past the TTL so they
  // cannot hold stock/coupons forever (also runs lazily on order requests).
  const orderService = new OrderService();
  const sweep = () =>
    orderService
      .expireUnpaidOrders()
      .then((n) => {
        if (n > 0) console.log(`Expired ${n} unpaid order(s), stock/coupons restored.`);
      })
      .catch((err) => console.error('Unpaid-order expiry sweep failed:', err));
  sweep();
  setInterval(sweep, 5 * 60 * 1000).unref();
  app.listen(PORT, () => {
    console.log(`AESHOP server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
