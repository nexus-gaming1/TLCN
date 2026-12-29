const PHONE_REGEX = /^0[35789]\d{8}$/;

function isValidEmail(email) {
  if (!email || email.length > 255 || /\s/.test(email)) return false;
  const parts = email.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (!local || !domain) return false;
  const domainParts = domain.split('.');
  return domainParts.length >= 2 && domainParts.every((label) => label.length > 0);
}

export function validateAccountFields(data = {}) {
  const errors = {};
  const fullName = typeof data.full_name === 'string' ? data.full_name.trim() : '';
  if (fullName.length < 2 || fullName.length > 100) {
    errors.full_name = 'Họ và tên phải có từ 2 đến 100 ký tự.';
  }

  const email = typeof data.email === 'string' ? data.email.trim() : '';
  if (email && !isValidEmail(email)) {
    errors.email = 'Địa chỉ email không đúng định dạng.';
  }

  const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
  if (phone && !PHONE_REGEX.test(phone)) {
    errors.phone = 'Số điện thoại phải gồm 10 chữ số (đầu số 03, 05, 07, 08, 09).';
  }

  return errors;
}

export function getPasswordFieldErrors(passwords = {}) {
  const { current_password, new_password, confirm_password } = passwords;
  const errors = {};

  if (!current_password) {
    errors.current_password = 'Vui lòng nhập mật khẩu hiện tại.';
  }

  if (!new_password || new_password.length < 6 || new_password.length > 100) {
    errors.new_password = 'Mật khẩu mới phải có từ 6 đến 100 ký tự.';
  } else if (new_password === current_password) {
    errors.new_password = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  }

  if (new_password !== confirm_password) {
    errors.confirm_password = 'Mật khẩu xác nhận không khớp.';
  }

  return errors;
}

export function validatePasswordFields(passwords = {}) {
  const errors = getPasswordFieldErrors(passwords);
  return errors.current_password || errors.new_password || errors.confirm_password || '';
}
