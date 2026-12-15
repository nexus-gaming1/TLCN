import React from 'react';
import { UserCheck, Phone, Mail, Lock } from 'lucide-react';

/**
 * ProfileAccountForm Component
 * Form fields for basic customer account specifications (full_name, phone, email).
 */
export default function ProfileAccountForm({ formData, errors = {}, isGoogleLinked = false, onChange }) {
  const handleInputChange = (e) => {
    const { name, value } = e.target;
    const nextValue = name === 'phone' ? value.replace(/\D/g, '').slice(0, 10) : value;
    if (onChange) {
      onChange(name, nextValue);
    }
  };

  const inputClass = (hasError, isReadOnly = false) =>
    `w-full rounded-lg border px-3.5 py-2.5 text-sm font-semibold placeholder:text-slate-400 transition-all focus:outline-none focus:ring-2 ${
      hasError
        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
        : isReadOnly
          ? 'border-slate-300 focus:border-slate-300 focus:ring-0'
          : 'border-slate-200 focus:border-sky-500 focus:ring-sky-500/20'
    } ${
      isReadOnly
        ? 'bg-slate-200/75 text-slate-600 cursor-not-allowed'
        : !onChange
          ? 'bg-slate-100 text-slate-700 cursor-default'
          : 'bg-white text-slate-900 shadow-sm'
    }`;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Full Name */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
          <UserCheck className="w-4 h-4 text-slate-500" />
          Họ và tên <span className="text-rose-500">*</span>
        </label>
        <input
          name="full_name"
          onChange={handleInputChange}
          className={inputClass(Boolean(errors.full_name))}
          type="text"
          value={formData?.full_name || ''}
          placeholder="vd: Nguyễn Văn A"
          maxLength={100}
          required
          readOnly={!onChange}
        />
        {errors.full_name && <p className="text-xs text-rose-600 font-medium">{errors.full_name}</p>}
      </div>

      {/* Phone Number */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
          <Phone className="w-4 h-4 text-slate-500" />
          Số điện thoại
        </label>
        <input
          name="phone"
          onChange={handleInputChange}
          className={inputClass(Boolean(errors.phone))}
          type="tel"
          inputMode="numeric"
          value={formData?.phone || ''}
          placeholder="vd: 0912345678"
          maxLength={10}
          readOnly={!onChange}
        />
        {errors.phone && <p className="text-xs text-rose-600 font-medium">{errors.phone}</p>}
      </div>

      {/* Email Address */}
      <div className="flex flex-col gap-1.5 md:col-span-2">
        <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
          <Mail className="w-4 h-4 text-slate-500" />
          Địa chỉ Email
        </label>
        <div className="relative">
          <input
            name="email"
            onChange={handleInputChange}
            className={`${inputClass(Boolean(errors.email), isGoogleLinked)} ${isGoogleLinked ? 'pr-10' : ''}`}
            type="email"
            value={formData?.email || ''}
            placeholder="vd: email@example.com"
            maxLength={255}
            readOnly={!onChange || isGoogleLinked}
            disabled={isGoogleLinked}
          />
          {isGoogleLinked && (
            <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          )}
        </div>
        {isGoogleLinked && (
          <p className="text-xs text-slate-400">
            Email dùng để định danh tài khoản và không thể thay đổi.
          </p>
        )}
        {errors.email && <p className="text-xs text-rose-600 font-medium">{errors.email}</p>}
      </div>
    </div>
  );
}
