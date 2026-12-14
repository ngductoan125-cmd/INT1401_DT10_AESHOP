require('../config/env');
const QRCode = require('qrcode');

const PAYMENT_METHODS = ['cod', 'bank_transfer', 'card', 'momo', 'zalopay', 'vnpay'];
const WALLET_METHODS = ['momo', 'zalopay', 'vnpay'];
const WALLET_LABELS = { momo: 'MoMo', zalopay: 'ZaloPay', vnpay: 'VNPay' };
// Stripe-style test card that always declines, for demoing the failure path.
const DECLINE_TEST_CARD = '4000000000000002';

function createError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

// Demo receiving account shown when no real bank account is configured in
// .env, so the bank-transfer flow can still be demonstrated end to end.
// The QR payload in demo mode is plain text (not a VietQR payment code),
// so scanning it cannot send real money anywhere.
const DEMO_BANK = {
  bankName: 'Ngân hàng demo (chế độ thử nghiệm)',
  accountNumber: '0123456789',
  accountName: 'AESHOP DEMO',
  demo: true,
};

function getBankConfig() {
  const config = {
    bankBin: (process.env.BANK_BIN || '').trim(),
    bankName: (process.env.BANK_NAME || '').trim(),
    accountNumber: (process.env.BANK_ACCOUNT || '').trim(),
    accountName: (process.env.BANK_ACCOUNT_NAME || '').trim(),
  };
  // Only treat the bank as configured with plausible values, so a copied
  // placeholder .env never produces a QR to a bogus account.
  config.configured = Boolean(
    /^\d{6,19}$/.test(config.accountNumber) &&
      config.accountName &&
      config.accountName.length <= 100 &&
      (!config.bankBin || /^\d{6}$/.test(config.bankBin))
  );
  return config;
}

function emv(id, value) {
  return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

function crc16Ccitt(str) {
  let crc = 0xffff;
  for (let i = 0; i < str.length; i += 1) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Build a VietQR (EMVCo / NAPAS) payload. Requires bank BIN + account. */
function buildVietQrPayload({ bankBin, accountNumber, amount, note }) {
  const merchantAccount = emv('00', bankBin) + emv('01', accountNumber);
  const merchant = emv('00', 'A000000727') + emv('01', merchantAccount) + emv('02', 'QRIBFTTA');
  let payload =
    emv('00', '01') +
    emv('01', '12') +
    emv('38', merchant) +
    emv('53', '704') +
    emv('54', String(Math.round(amount))) +
    emv('58', 'VN');
  if (note) payload += emv('62', emv('08', note));
  payload += '6304';
  return payload + crc16Ccitt(payload);
}

function luhnValid(digits) {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

function cardBrand(digits) {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'Amex';
  if (/^9704/.test(digits)) return 'Napas';
  return 'Thẻ';
}

/**
 * Validate card input for the DEMO gateway. The full number and CVV are
 * only used in memory here and are never stored or logged.
 */
function validateCard(card = {}) {
  const digits = String(card.number || '').replace(/[\s-]/g, '');
  const holder = typeof card.holder === 'string' ? card.holder.trim() : '';
  const expiry = typeof card.expiry === 'string' ? card.expiry.trim() : '';
  const cvv = typeof card.cvv === 'string' ? card.cvv.trim() : '';

  if (!holder || holder.length > 100) throw createError('Vui lòng nhập tên chủ thẻ (tối đa 100 ký tự)', 400);
  if (!/^\d{13,19}$/.test(digits) || !luhnValid(digits)) {
    throw createError('Số thẻ không hợp lệ', 400);
  }
  const match = expiry.match(/^(\d{2})\/(\d{2})$/);
  if (!match) throw createError('Hạn thẻ phải có dạng MM/YY', 400);
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  const now = new Date();
  if (month < 1 || month > 12 || year < now.getFullYear() || year > now.getFullYear() + 20 || (year === now.getFullYear() && month < now.getMonth() + 1)) {
    throw createError('Thẻ đã hết hạn', 400);
  }
  if (!/^\d{3,4}$/.test(cvv)) throw createError('Mã CVV phải gồm 3-4 chữ số', 400);

  return {
    brand: cardBrand(digits),
    last4: digits.slice(-4),
    approved: digits !== DECLINE_TEST_CARD,
  };
}

async function buildPaymentInfo(order) {
  const method = order.paymentMethod;
  const note = order.paymentNote || `AESHOP${order.id}`;
  const info = {
    method,
    status: order.paymentStatus,
    amount: order.totalAmount,
    note,
    testMode: method !== 'bank_transfer' || !getBankConfig().configured,
  };

  if (method === 'bank_transfer') {
    const bank = getBankConfig();
    info.bank = bank.configured
      ? { bankName: bank.bankName, accountNumber: bank.accountNumber, accountName: bank.accountName }
      : { ...DEMO_BANK };
    if (bank.configured && bank.bankBin) {
      info.qrPayload = buildVietQrPayload({
        bankBin: bank.bankBin,
        accountNumber: bank.accountNumber,
        amount: order.totalAmount,
        note,
      });
    } else if (bank.configured) {
      info.qrPayload = `Chuyen khoan ${bank.bankName}\nSTK: ${bank.accountNumber}\nChu TK: ${bank.accountName}\nSo tien: ${order.totalAmount} VND\nNoi dung: ${note}`;
    } else {
      info.qrPayload = `CHUYEN KHOAN DEMO (thu nghiem, khong chuyen tien that)\nNgan hang demo\nSTK: ${DEMO_BANK.accountNumber}\nChu TK: ${DEMO_BANK.accountName}\nDon hang #${order.id}\nSo tien: ${order.totalAmount} VND\nNoi dung: ${note}`;
    }
    info.qrDataUrl = await QRCode.toDataURL(info.qrPayload, { width: 320, margin: 2 });
  }

  if (WALLET_METHODS.includes(method)) {
    info.walletLabel = WALLET_LABELS[method];
    info.qrPayload = `${method.toUpperCase()}|AESHOP|Don ${order.id}|${order.totalAmount} VND|${note}`;
    info.qrDataUrl = await QRCode.toDataURL(info.qrPayload, { width: 320, margin: 2 });
  }

  return info;
}

module.exports = {
  PAYMENT_METHODS,
  WALLET_METHODS,
  WALLET_LABELS,
  getBankConfig,
  DEMO_BANK,
  buildVietQrPayload,
  crc16Ccitt,
  luhnValid,
  validateCard,
  buildPaymentInfo,
};
