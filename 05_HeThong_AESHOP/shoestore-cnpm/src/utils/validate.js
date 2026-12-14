const PHONE_REGEX = /^0\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidPhone(phone) {
  return typeof phone === 'string' && PHONE_REGEX.test(phone.trim());
}

function phoneError() {
  return 'Số điện thoại phải gồm đúng 10 chữ số và bắt đầu bằng 0';
}

module.exports = { PHONE_REGEX, EMAIL_REGEX, isValidPhone, phoneError };
