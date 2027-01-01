import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAccountFields, validatePasswordFields } from './profileValidation.js';

test('validateAccountFields validates name, email, and VN phone', () => {
  assert.deepEqual(
    validateAccountFields({
      full_name: 'Nguyễn Văn A',
      email: 'a@example.com',
      phone: '0912345678',
    }),
    {}
  );

  const invalid = validateAccountFields({
    full_name: 'A',
    email: 'bad-email',
    phone: '0123456789',
  });
  assert.ok(invalid.full_name);
  assert.ok(invalid.email);
  assert.ok(invalid.phone);
});

test('validatePasswordFields enforces current, length, difference, and confirmation', () => {
  assert.ok(
    validatePasswordFields({
      current_password: '',
      new_password: '123456',
      confirm_password: '123456',
    })
  );
  assert.ok(
    validatePasswordFields({
      current_password: 'old',
      new_password: '123',
      confirm_password: '123',
    })
  );
  assert.ok(
    validatePasswordFields({
      current_password: 'same123',
      new_password: 'same123',
      confirm_password: 'same123',
    })
  );
  assert.ok(
    validatePasswordFields({
      current_password: 'old123',
      new_password: 'new123',
      confirm_password: 'other',
    })
  );
  assert.equal(
    validatePasswordFields({
      current_password: 'old123',
      new_password: 'new1234',
      confirm_password: 'new1234',
    }),
    ''
  );
});
