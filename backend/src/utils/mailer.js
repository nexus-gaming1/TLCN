const RESEND_API_URL = 'https://api.resend.com/emails';

function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function wrapEmailLayout({ title, subtitle, bodyHtml, footerNote }) {
  return `
    <div style="background-color: #f1f5f9; padding: 32px 16px; font-family: 'Segoe UI', Arial, sans-serif;">
      <div style="max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.08); border: 1px solid #e2e8f0;">
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #0891b2 0%, #0284c7 100%); padding: 26px 32px; text-align: center;">
          <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 800; letter-spacing: 0.5px;">NEXUS Cloud Cyber OS</h1>
          <p style="margin: 6px 0 0; color: #cffafe; font-size: 12px; font-weight: 500;">${escapeHtml(subtitle || title)}</p>
        </div>

        <!-- Body -->
        <div style="padding: 28px 32px; color: #0f172a; line-height: 1.6;">
          ${bodyHtml}
        </div>

        <!-- Footer -->
        <div style="background: #f8fafc; padding: 16px 32px; text-align: center; border-top: 1px solid #e2e8f0;">
          <p style="margin: 0; font-size: 12px; color: #64748b;">
            ${footerNote}
          </p>
          <p style="margin: 8px 0 0; font-size: 11px; color: #94a3b8;">
            Email tự động từ hệ thống NEXUS Cloud Cyber OS — vui lòng không trả lời email này.
          </p>
        </div>
      </div>
    </div>
  `;
}

function buildResetPasswordHtml({ fullName, username, resetUrl }) {
  const safeName = escapeHtml(fullName || username || 'Hội viên');
  const safeUsername = escapeHtml(username || '');
  const safeUrl = escapeHtml(resetUrl);

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 15px;">Xin chào <strong>${safeName}</strong>,</p>
    <p style="margin: 0 0 16px; font-size: 14px; color: #334155;">
      Hệ thống vừa nhận được yêu cầu đặt lại mật khẩu cho tài khoản:
    </p>

    <div style="margin: 0 0 22px; padding: 10px 14px; background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 10px; font-size: 13px; color: #0369a1; text-align: center;">
      Tên đăng nhập: <strong style="font-family: 'Courier New', monospace; font-size: 14px;">${safeUsername}</strong>
    </div>

    <div style="text-align: center; margin: 24px 0;">
      <a href="${safeUrl}" style="display: inline-block; padding: 13px 28px; background: #0891b2; color: #ffffff; text-decoration: none; border-radius: 10px; font-size: 14px; font-weight: 700; letter-spacing: 0.2px;">
        Đặt lại mật khẩu ngay
      </a>
    </div>

    <p style="margin: 0 0 14px; font-size: 13px; color: #475569; text-align: center;">
      Liên kết có hiệu lực trong <strong>15 phút</strong> và chỉ sử dụng được <strong>1 lần</strong>.
    </p>

    <div style="margin-top: 20px; padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 11px; color: #64748b; word-break: break-all;">
      Nếu nút không hoạt động, hãy sao chép liên kết sau vào trình duyệt:<br />
      <a href="${safeUrl}" style="color: #0891b2; text-decoration: none;">${safeUrl}</a>
    </div>
  `;

  return wrapEmailLayout({
    title: 'Đặt lại mật khẩu',
    subtitle: 'Yêu cầu khôi phục mật khẩu tài khoản hội viên',
    bodyHtml,
    footerNote: 'Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email - mật khẩu hiện tại của bạn vẫn an toàn.',
  });
}

function buildEmailOtpHtml({ fullName, otp, actionLabel = 'cập nhật địa chỉ email' }) {
  const safeName = escapeHtml(fullName || 'Hội viên');
  const safeOtp = escapeHtml(otp);
  const safeAction = escapeHtml(actionLabel);

  const bodyHtml = `
    <p style="margin: 0 0 12px; font-size: 15px;">Xin chào <strong>${safeName}</strong>,</p>
    <p style="margin: 0 0 20px; font-size: 14px; color: #334155;">
      Bạn vừa yêu cầu mã xác nhận (OTP) để <strong>${safeAction}</strong> tài khoản hội viên. Nhập mã dưới đây để tiếp tục:
    </p>

    <!-- OTP Box -->
    <div style="margin: 24px 0; padding: 18px; background: #ecfeff; border: 2px dashed #06b6d4; border-radius: 12px; text-align: center;">
      <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 900; letter-spacing: 10px; color: #0e7490;">
        ${safeOtp}
      </span>
    </div>

    <p style="margin: 0; font-size: 13px; color: #64748b; text-align: center;">
      Mã có hiệu lực trong <strong>10 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
    </p>
  `;

  return wrapEmailLayout({
    title: 'Xác nhận email',
    subtitle: 'Hệ thống quản lý phòng máy & Cloud Gaming',
    bodyHtml,
    footerNote: 'Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email - tài khoản của bạn vẫn an toàn.',
  });
}

/**
 * Gửi email đặt lại mật khẩu qua Resend HTTP API (native fetch của Node 22).
 * Khi chưa cấu hình RESEND_API_KEY ở môi trường dev, fallback ghi log nội bộ (tuyệt đối không log token ở production).
 */
async function sendPasswordResetEmail({ to, fullName, username, resetUrl }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM || 'NEXUS Cloud Cyber OS <onboarding@resend.dev>';

  if (!apiKey) {
    if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
      console.info(
        `[Mailer DEV Fallback] Reset link cho ${String(username || '').replaceAll(/[\r\n]/g, '')}: ${String(resetUrl || '').replaceAll(/[\r\n]/g, '')}`
      );
    }
    return { delivered: false, mode: 'dev_fallback' };
  }

  const response = await fetch(RESEND_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: '[NEXUS] Yêu cầu đặt lại mật khẩu tài khoản hội viên',
      html: buildResetPasswordHtml({ fullName, username, resetUrl }),
    }),
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(errPayload?.message || `Resend API trả về mã lỗi ${response.status}`);
  }

  return { delivered: true, mode: 'resend' };
}

async function sendEmailVerificationOtpEmail({ to, fullName, otp, actionLabel = 'cập nhật địa chỉ email' }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM || 'NEXUS Cloud Cyber OS <onboarding@resend.dev>';

  if (!apiKey) {
    if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
      console.info(
        `[Mailer DEV Fallback] Email OTP cho ${String(to || '').replaceAll(/[\r\n]/g, '')}: ${String(otp || '').replaceAll(/[\r\n]/g, '')}`
      );
    }
    return { delivered: false, mode: 'dev_fallback' };
  }

  const response = await fetch(RESEND_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: '[NEXUS] Mã xác nhận địa chỉ email hội viên',
      html: buildEmailOtpHtml({ fullName, otp, actionLabel }),
    }),
  });

  if (!response.ok) {
    const errPayload = await response.json().catch(() => ({}));
    throw new Error(errPayload?.message || `Resend API trả về mã lỗi ${response.status}`);
  }

  return { delivered: true, mode: 'resend' };
}

module.exports = {
  sendPasswordResetEmail,
  buildResetPasswordHtml,
  sendEmailVerificationOtpEmail,
  buildEmailOtpHtml,
};