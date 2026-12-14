const bcrypt = require('bcrypt');
require('./env');
const { getDb, closeDb } = require('./db');

const SALT_ROUNDS = 10;

// Sample fake data adapted from CNW_fix1/db.json (ethical compliance: fake demo accounts only)
const DEMO_USERS = [
  {
    email: 'customer@shoestore.vn',
    username: 'customer1',
    password: 'Customer@123',
    fullname: 'Nguyễn Văn An',
    phone: '0901234567',
    address: '123 Đường Lê Trọng Tấn', province: 'Hà Nội', district: 'Hoàng Mai', ward: 'Đại Kim', dob: '1998-05-12', gender: 'male',
    role: 'customer',
  },
  {
    email: 'admin@shoestore.vn',
    username: 'admin1',
    password: 'Admin@123',
    fullname: 'Trần Quản Trị',
    phone: '0909876543',
    address: '321 Nguyễn Xiển', province: 'Hà Nội', district: 'Hoàng Mai', ward: 'Đại Kim', dob: '1995-09-03', gender: 'male',
    role: 'admin',
  },
  {
    email: 'khach2@shoestore.local',
    username: 'customer2',
    password: 'Password123!',
    fullname: 'Lê Thị Bình',
    phone: '0912345678',
    address: '45 Nguyễn Huệ', province: 'TP. Hồ Chí Minh', district: 'Quận 1', ward: 'Bến Nghé', dob: '2000-02-20', gender: 'female',
    role: 'customer',
  },
];

const SAMPLE_PRODUCTS = [
  {
    id: 'prod1',
    name: "NIKE AIR FORCE 1 '07 ESSENTIAL",
    brand: 'NIKE',
    price: 850000,
    discount: 47,
    finalPrice: 450000,
    image: '/assets/img/mau1.jpg',
    description: 'Giày Nike Air Force 1 thiết kế cổ điển, đế êm ái',
    rating: 0,
    reviews: 0,
    colors: ['White', 'Black', 'Red'],
    sizes: [36, 37, 38, 39, 40, 41, 42, 43],
    defaultStock: 5,
  },
  {
    id: 'prod3',
    name: 'Nike Dunk Low Retro Đen Trắng',
    brand: 'NIKE',
    price: 850000,
    discount: 35,
    finalPrice: 550000,
    image: '/assets/img/mau3.jpg',
    description: 'Nike Dunk Low Retro phiên bản đen trắng cổ điển',
    rating: 0,
    reviews: 0,
    colors: ['White', 'Black'],
    sizes: [36, 37, 38, 39, 40, 41, 42, 43],
    defaultStock: 6,
  },
  {
    id: 'prod4',
    name: 'Nike Air Max 90 Essential',
    brand: 'NIKE',
    price: 920000,
    discount: 30,
    finalPrice: 644000,
    image: '/assets/img/mau4.jpg',
    description: 'Nike Air Max 90 với công nghệ Air cushioning, thoải mái cả ngày',
    rating: 0,
    reviews: 0,
    colors: ['White'],
    sizes: [37, 38, 39, 40, 41, 42, 43, 44],
    defaultStock: 5,
  },
  {
    id: 'prod5',
    name: 'Nike Revolution 6',
    brand: 'NIKE',
    price: 650000,
    discount: 25,
    finalPrice: 487500,
    image: '/assets/img/mau5.jpg',
    description: 'Giày chạy bộ Nike Revolution 6 nhẹ và thoải mái',
    rating: 0,
    reviews: 0,
    colors: ['White'],
    sizes: [36, 37, 38, 39, 40, 41, 42, 43],
    defaultStock: 8,
  },
  {
    id: 'prod6',
    name: "Nike Blazer Mid '77",
    brand: 'NIKE',
    price: 780000,
    discount: 40,
    finalPrice: 468000,
    image: '/assets/img/mau6.jpg',
    description: "Nike Blazer Mid '77 vintage style, phong cách retro đẹp mắt",
    rating: 0,
    reviews: 0,
    colors: ['White'],
    sizes: [36, 37, 38, 39, 40, 41, 42],
    defaultStock: 5,
  },
  {
    id: 'prod7',
    name: 'Nike Cortez Classic',
    brand: 'NIKE',
    price: 750000,
    discount: 20,
    finalPrice: 600000,
    image: '/assets/img/mau7.jpg',
    description: 'Nike Cortez Classic huyền thoại, thiết kế tối giản sang trọng',
    rating: 0,
    reviews: 0,
    colors: ['White'],
    sizes: [36, 37, 38, 39, 40, 41, 42, 43],
    defaultStock: 6,
  },
  {
    id: 'prod8',
    name: 'Nike SB Dunk Low Pro',
    brand: 'NIKE',
    price: 950000,
    discount: 15,
    finalPrice: 807500,
    image: '/assets/img/mau8.jpg',
    description: 'Nike SB Dunk Low Pro cho skateboarding, đế chống trượt cao cấp',
    rating: 0,
    reviews: 0,
    colors: ['White'],
    sizes: [37, 38, 39, 40, 41, 42, 43],
    defaultStock: 4,
  },
  {
    id: 'prod11',
    name: 'Adidas Ultraboost 22',
    brand: 'ADIDAS',
    price: 950000,
    discount: 35,
    finalPrice: 617500,
    image: '/assets/img/adidas1.jpg',
    description: 'Giày chạy bộ Adidas Ultraboost 22 với công nghệ Boost êm ái',
    rating: 0,
    reviews: 0,
    colors: ['White', 'Black', 'Blue'],
    sizes: [36, 37, 38, 39, 40, 41, 42, 43],
    defaultStock: 5,
  },
  {
    id: 'prod12',
    name: 'Adidas Superstar Classic',
    brand: 'ADIDAS',
    price: 780000,
    discount: 40,
    finalPrice: 468000,
    image: '/assets/img/adidas2.jpg',
    description: 'Adidas Superstar huyền thoại với thiết kế vỏ sò iconic',
    rating: 0,
    reviews: 0,
    colors: ['White', 'Black'],
    sizes: [36, 37, 38, 39, 40, 41, 42, 43],
    defaultStock: 6,
  },
  {
    id: 'prod13',
    name: 'Adidas Stan Smith',
    brand: 'ADIDAS',
    price: 820000,
    discount: 30,
    finalPrice: 574000,
    image: '/assets/img/adidas3.jpg',
    description: 'Giày tennis Adidas Stan Smith cổ điển, thiết kế tối giản',
    rating: 0,
    reviews: 0,
    colors: ['White', 'Green'],
    sizes: [36, 37, 38, 39, 40, 41, 42, 43, 44],
    defaultStock: 7,
  },
  {
    id: 'prod14',
    name: 'Adidas NMD R1',
    brand: 'ADIDAS',
    price: 890000,
    discount: 25,
    finalPrice: 667500,
    image: '/assets/img/adidas4.jpg',
    description: 'Adidas NMD R1 kết hợp phong cách thời trang và công nghệ Boost',
    rating: 0,
    reviews: 0,
    colors: ['Black', 'Red', 'Blue'],
    sizes: [37, 38, 39, 40, 41, 42, 43],
    defaultStock: 5,
  },
  {
    id: 'prod15',
    name: 'Adidas Yeezy Boost 350 V2',
    brand: 'ADIDAS',
    price: 1200000,
    discount: 20,
    finalPrice: 960000,
    image: '/assets/img/adidas5.jpg',
    description: 'Adidas Yeezy Boost 350 V2 thiết kế hiện đại, êm chân',
    rating: 0,
    reviews: 0,
    colors: ['Gray', 'Black', 'White'],
    sizes: [36, 37, 38, 39, 40, 41, 42, 43],
    defaultStock: 4,
  },
  {
    id: 'prod19',
    name: 'Puma Suede Classic XXI',
    brand: 'PUMA',
    price: 780000,
    discount: 35,
    finalPrice: 507000,
    image: '/assets/img/puma1.jpg',
    description: 'Puma Suede Classic XXI với da lộn cao cấp, phong cách retro',
    rating: 0,
    reviews: 0,
    colors: ['Black', 'Red', 'Blue'],
    sizes: [36, 37, 38, 39, 40, 41, 42, 43],
    defaultStock: 5,
  },
  {
    id: 'prod20',
    name: 'Puma RS-X³ Puzzle',
    brand: 'PUMA',
    price: 920000,
    discount: 30,
    finalPrice: 644000,
    image: '/assets/img/puma2.jpg',
    description: 'Puma RS-X³ Puzzle thiết kế chunky sneaker hiện đại',
    rating: 0,
    reviews: 0,
    colors: ['Multi', 'White', 'Black'],
    sizes: [37, 38, 39, 40, 41, 42, 43],
    defaultStock: 5,
  },
  {
    id: 'prod21',
    name: 'Puma Cali Sport',
    brand: 'PUMA',
    price: 850000,
    discount: 25,
    finalPrice: 637500,
    image: '/assets/img/puma3.jpg',
    description: 'Puma Cali Sport phong cách California street style, năng động',
    rating: 0,
    reviews: 0,
    colors: ['White', 'Black', 'Pink'],
    sizes: [36, 37, 38, 39, 40, 41, 42],
    defaultStock: 6,
  },
  {
    id: 'prod25',
    name: 'Puma Mayze Classic',
    brand: 'PUMA',
    price: 890000,
    discount: 28,
    finalPrice: 640800,
    image: '/assets/img/puma7.jpg',
    description: 'Puma Mayze Classic với đế platform độc đáo, tăng chiều cao',
    rating: 0,
    reviews: 0,
    colors: ['White', 'Black', 'Beige'],
    sizes: [36, 37, 38, 39, 40, 41, 42],
    defaultStock: 5,
  },
];

// Demo accounts have public passwords (README) and exist only for grading /
// local demo. They are seeded outside production by default; in production
// they require an explicit SEED_DEMO=true. Existing accounts are NEVER
// overwritten, so re-seeding cannot reset a changed admin password.
function shouldSeedDemo() {
  if (process.env.SEED_DEMO === 'true') return true;
  if (process.env.SEED_DEMO === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

async function seedDatabase(db) {
  const seedDemo = shouldSeedDemo();
  await db.withTransaction(async () => {
    if (seedDemo) {
      for (const user of DEMO_USERS) {
        const passwordHash = await bcrypt.hash(user.password, SALT_ROUNDS);
        await db.run(
          `INSERT OR IGNORE INTO users (email, username, password_hash, fullname, phone, address, province, district, ward, dob, gender, email_verified, role)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          [user.email, user.username, passwordHash, user.fullname, user.phone, user.address,
           user.province || '', user.district || '', user.ward || '', user.dob || '', user.gender || '', user.role]
        );
      }
    }

    const users = await db.all('SELECT id FROM users');
    for (const u of users) {
      await db.run('INSERT OR IGNORE INTO carts (user_id) VALUES (?)', [u.id]);
    }

    for (const prod of SAMPLE_PRODUCTS) {
      await db.run(
        `INSERT OR IGNORE INTO products (id, name, brand, price, discount, final_price, image, description, rating, reviews)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          prod.id,
          prod.name,
          prod.brand,
          prod.price,
          prod.discount,
          prod.finalPrice,
          prod.image,
          prod.description,
          prod.rating,
          prod.reviews,
        ]
      );

      for (const color of prod.colors) {
        for (const size of prod.sizes) {
          await db.run(
            `INSERT OR IGNORE INTO product_variants (product_id, size, color, stock)
             VALUES (?, ?, ?, ?)`,
            [prod.id, size, color, prod.defaultStock]
          );
        }
      }
    }

    // Mã giảm giá đang chạy (US12). INSERT OR IGNORE để không ghi đè
    // chỉnh sửa của admin khi seed lại.
    const SAMPLE_COUPONS = [
      ['WELCOME10', 'Giảm 10% cho đơn từ 500.000₫ (tối đa 200.000₫)', 'percent', 10, 500000, 200000, 0, 1],
      ['SALE15', 'Giảm 15% cho đơn từ 1.500.000₫ (tối đa 300.000₫)', 'percent', 15, 1500000, 300000, 0, 1],
      ['GIAM50K', 'Giảm 50.000₫ cho đơn từ 1.000.000₫', 'fixed', 50000, 1000000, 0, 0, 1],
    ];
    for (const c of SAMPLE_COUPONS) {
      await db.run(
        `INSERT OR IGNORE INTO coupons
           (code, description, discount_type, discount_value, min_subtotal, max_discount,
            usage_limit, per_user_limit, expires_at, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '2027-12-31 23:59:59', 1)`,
        c
      );
    }

    const orderCountRow = await db.get('SELECT COUNT(*) AS cnt FROM orders');
    if (seedDemo && orderCountRow.cnt === 0) {
      const customer = await db.get(
        "SELECT id, fullname, phone, address FROM users WHERE role = 'customer' LIMIT 1"
      );
      const variant1 = await db.get(
        "SELECT id, product_id, size, color FROM product_variants WHERE product_id = 'prod1' LIMIT 1"
      );
      const variant2 = await db.get(
        "SELECT id, product_id, size, color FROM product_variants WHERE product_id = 'prod11' LIMIT 1"
      );

      if (customer && variant1 && variant2) {
        const order1 = await db.run(
          `INSERT INTO orders (user_id, status, shipping_name, shipping_phone, shipping_address, shipping_method, payment_method, payment_status, paid_at, shipping_fee, total_amount, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'paid', datetime('now'), ?, ?, ?)`,
          [
            customer.id,
            'delivered',
            customer.fullname,
            customer.phone,
            customer.address,
            'express',
            'cod',
            30000,
            480000,
            'Giao giờ hành chính',
          ]
        );
        await db.run(
          `INSERT INTO order_items (order_id, product_id, variant_id, product_name, size, color, unit_price, quantity)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            order1.lastInsertRowid,
            'prod1',
            variant1.id,
            "NIKE AIR FORCE 1 '07 ESSENTIAL",
            variant1.size,
            variant1.color,
            450000,
            1,
          ]
        );

        const order2 = await db.run(
          `INSERT INTO orders (user_id, status, shipping_name, shipping_phone, shipping_address, shipping_method, payment_method, shipping_fee, total_amount, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            customer.id,
            'pending',
            customer.fullname,
            customer.phone,
            customer.address,
            'standard',
            'cod',
            0,
            617500,
            '',
          ]
        );
        await db.run(
          `INSERT INTO order_items (order_id, product_id, variant_id, product_name, size, color, unit_price, quantity)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            order2.lastInsertRowid,
            'prod11',
            variant2.id,
            'Adidas Ultraboost 22',
            variant2.size,
            variant2.color,
            617500,
            1,
          ]
        );
      }
    }
    // Đánh giá thật từ khách đã mua (US11): mỗi đánh giá gắn với một đơn
    // đã giao chứa sản phẩm đó, đúng điều kiện "đã mua hàng" của hệ thống.
    const SAMPLE_REVIEWS = [
      ['customer@shoestore.vn', 'prod1', 5, 'Giày đẹp, form chuẩn, đi êm cả ngày. Giao nhanh hơn dự kiến.'],
      ['khach2@shoestore.local', 'prod11', 5, 'Đế Boost rất êm, chạy bộ thoải mái. Đúng size như bảng hướng dẫn.'],
      ['customer@shoestore.vn', 'prod13', 4, 'Stan Smith phối đồ dễ, da mềm. Trừ 1 sao vì hộp hơi móp khi giao.'],
      ['khach2@shoestore.local', 'prod19', 5, 'Suede Classic màu đẹp, chất da lộn tốt trong tầm giá.'],
    ];
    for (const [email, productId, rating, comment] of seedDemo ? SAMPLE_REVIEWS : []) {
      const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);
      const product = await db.get('SELECT * FROM products WHERE id = ?', [productId]);
      const variant = await db.get(
        'SELECT * FROM product_variants WHERE product_id = ? ORDER BY size ASC LIMIT 1',
        [productId]
      );
      if (!user || !product || !variant) continue;
      let delivered = await db.get(
        `SELECT o.id FROM orders o JOIN order_items oi ON oi.order_id = o.id
         WHERE o.user_id = ? AND oi.product_id = ? AND o.status = 'delivered'
         ORDER BY o.id DESC LIMIT 1`,
        [user.id, productId]
      );
      if (!delivered) {
        const created = await db.run(
          `INSERT INTO orders (user_id, status, shipping_name, shipping_phone, shipping_address,
             shipping_method, payment_method, payment_status, paid_at, shipping_fee,
             subtotal_amount, total_amount, notes)
           VALUES (?, 'delivered', ?, ?, ?, 'standard', 'cod', 'paid', datetime('now'), 0, ?, ?, '')`,
          [user.id, user.fullname, user.phone, user.address, product.final_price, product.final_price]
        );
        await db.run(
          `INSERT INTO order_items (order_id, product_id, variant_id, product_name, size, color, unit_price, quantity)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
          [created.lastInsertRowid, productId, variant.id, product.name, variant.size, variant.color, product.final_price]
        );
        delivered = { id: created.lastInsertRowid };
      }
      await db.run(
        `INSERT OR IGNORE INTO product_reviews (user_id, product_id, order_id, rating, comment)
         VALUES (?, ?, ?, ?, ?)`,
        [user.id, productId, delivered.id, rating, comment]
      );
    }
  });
}

if (require.main === module) {
  (async () => {
    try {
      const db = await getDb();
      await seedDatabase(db);
      const userCount = (await db.get('SELECT COUNT(*) AS cnt FROM users')).cnt;
      const productCount = (await db.get('SELECT COUNT(*) AS cnt FROM products')).cnt;
      const variantCount = (await db.get('SELECT COUNT(*) AS cnt FROM product_variants')).cnt;
      const orderCount = (await db.get('SELECT COUNT(*) AS cnt FROM orders')).cnt;
      const couponCount = (await db.get('SELECT COUNT(*) AS cnt FROM coupons')).cnt;
      const reviewCount = (await db.get('SELECT COUNT(*) AS cnt FROM product_reviews')).cnt;
      console.log(
        `Seed complete: ${userCount} users, ${productCount} products, ${variantCount} variants, ${orderCount} orders, ${couponCount} coupons, ${reviewCount} reviews.`
      );
      await closeDb();
    } catch (err) {
      console.error('Seed failed:', err);
      process.exit(1);
    }
  })();
}

module.exports = {
  seedDatabase,
  shouldSeedDemo,
  DEMO_USERS,
  SAMPLE_PRODUCTS,
};
