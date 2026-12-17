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

export function validatePasswordFields(passwords = {}) {
  const { current_password, new_password, confirm_password } = passwords;
  if (!current_password) {
    return 'Vui lòng nhập mật khẩu hiện tại.';
  }
  if (!new_password || new_password.length < 6 || new_password.length > 100) {
    return 'Mật khẩu mới phải có từ 6 đến 100 ký tự.';
  }
  if (new_password === current_password) {
    return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  }
  if (new_password !== confirm_password) {
    return 'Mật khẩu xác nhận không khớp.';
  }
  return '';
}
