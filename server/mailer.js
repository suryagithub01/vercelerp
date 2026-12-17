import nodemailer from 'nodemailer';
import { db } from './db.js';

let cachedTransporter = null;

export function resetMailerCache() {
  cachedTransporter = null;
}

export async function getPlatformEmailConfig() {
  const map = {};
  try {
    const rows = await db.all('SELECT key, value FROM platform_settings');
    for (const r of rows) {
      map[r.key] = r.value || '';
    }
  } catch {
    // Table may not exist yet during early boot
  }

  return {
    gmail_user: (map.gmail_user || process.env.GMAIL_USER || '').trim(),
    gmail_app_password: (map.gmail_app_password || process.env.GMAIL_APP_PASSWORD || '').trim(),
    super_admin_email: (map.super_admin_email || process.env.SUPER_ADMIN_EMAIL || map.gmail_user || process.env.GMAIL_USER || '').trim(),
    mail_from: (map.mail_from || process.env.MAIL_FROM || '').trim(),
    smtp_host: (map.smtp_host || process.env.SMTP_HOST || '').trim(),
    smtp_port: Number(map.smtp_port || process.env.SMTP_PORT || 587),
    smtp_user: (map.smtp_user || process.env.SMTP_USER || '').trim(),
    smtp_pass: (map.smtp_pass || process.env.SMTP_PASS || '').trim(),
    admin_upi_id: (map.admin_upi_id || process.env.ADMIN_UPI_ID || '').trim(),
    admin_payment_link: (map.admin_payment_link || process.env.ADMIN_PAYMENT_LINK || '').trim(),
  };
}

async function getSmtpConfig() {
  const cfg = await getPlatformEmailConfig();
  if (cfg.gmail_user && cfg.gmail_app_password) {
    return {
      service: 'gmail',
      auth: { user: cfg.gmail_user, pass: cfg.gmail_app_password },
      from: cfg.mail_from || `"VERALICA ERP" <${cfg.gmail_user}>`,
    };
  }

  if (cfg.smtp_host && cfg.smtp_user && cfg.smtp_pass) {
    return {
      host: cfg.smtp_host,
      port: cfg.smtp_port || 587,
      secure: (cfg.smtp_port || 587) === 465,
      auth: { user: cfg.smtp_user, pass: cfg.smtp_pass },
      from: cfg.mail_from || `"VERALICA ERP" <${cfg.smtp_user}>`,
    };
  }

  return null;
}

export async function isMailerConfigured() {
  return Boolean(await getSmtpConfig());
}

async function getTransporter() {
  const cfg = await getSmtpConfig();
  if (!cfg) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport(cfg);
  }
  return { transporter: cachedTransporter, from: cfg.from };
}

export async function getSuperAdminEmail() {
  const cfg = await getPlatformEmailConfig();
  if (cfg.super_admin_email) return cfg.super_admin_email;
  const admin = await db.get("SELECT email FROM users WHERE role = 'super_admin' ORDER BY id ASC LIMIT 1");
  return admin?.email || '';
}

export function getAppBaseUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  if (req) {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    if (host) {
      // If API is proxied from Vite on localhost:4000, prefer origin header if available
      const origin = req.headers.origin;
      if (origin) return origin.replace(/\/$/, '');
      return `${proto}://${host}`;
    }
  }
  return 'http://localhost:5173';
}

function wrapEmailLayout(title, bodyHtml) {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#F7F8FA; padding:32px 16px; color:#0F172A;">
      <div style="max-width:580px; margin:0 auto; background:#FFFFFF; border-radius:16px; overflow:hidden; border:1px solid #E2E8F0; box-shadow:0 8px 24px rgba(1,31,75,0.08);">
        <div style="background:#011F4B; padding:24px 28px; color:#FFFFFF;">
          <div style="font-size:11px; letter-spacing:0.18em; text-transform:uppercase; color:#06C1A6; font-weight:700;">VERALICA ERP</div>
          <h1 style="margin:6px 0 0; font-size:20px; font-weight:700; color:#FFFFFF;">${title}</h1>
        </div>
        <div style="padding:28px; font-size:14px; line-height:1.6; color:#334155;">
          ${bodyHtml}
        </div>
        <div style="padding:16px 28px; background:#F8FAFC; border-top:1px solid #E2E8F0; font-size:12px; color:#64748B;">
          VERALICA ERP · Multi-Tenant Healthcare &amp; Business Cloud ERP
        </div>
      </div>
    </div>
  `;
}

async function logEmail({ workspaceId = null, recipient, subject, eventType, status, errorMessage = '' }) {
  try {
    await db.insert(
      'INSERT INTO email_logs (workspace_id, recipient, subject, event_type, status, error_message) VALUES (?, ?, ?, ?, ?, ?)',
      [workspaceId, recipient, subject, eventType, status, errorMessage]
    );
  } catch (err) {
    console.error('[MAILER] Failed to write email_logs:', err.message);
  }
}

export async function sendMail({ to, subject, html, text = '', eventType = 'general', workspaceId = null }) {
  if (!to) {
    await logEmail({ workspaceId, recipient: '(none)', subject, eventType, status: 'skipped_no_recipient' });
    return { sent: false, reason: 'No recipient email' };
  }

  const mailer = await getTransporter();
  if (!mailer) {
    console.log(`[MAILER:DRY_RUN] To: ${to} | Subject: ${subject}`);
    await logEmail({
      workspaceId,
      recipient: to,
      subject,
      eventType,
      status: 'skipped_no_smtp',
      errorMessage: 'Configure GMAIL_USER and GMAIL_APP_PASSWORD in .env.local / Vercel to send real emails.',
    });
    return { sent: false, dryRun: true, reason: 'SMTP not configured' };
  }

  try {
    const info = await mailer.transporter.sendMail({
      from: mailer.from,
      to,
      subject,
      text: text || subject,
      html,
    });
    await logEmail({ workspaceId, recipient: to, subject, eventType, status: 'sent' });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error(`[MAILER:ERROR] To: ${to} | ${err.message}`);
    await logEmail({ workspaceId, recipient: to, subject, eventType, status: 'failed', errorMessage: err.message });
    return { sent: false, error: err.message };
  }
}

export async function sendNewRequestAdminEmail({ workspace, adminUrl }) {
  const to = await getSuperAdminEmail();
  const subject = `[New Plan Request] ${workspace.name} (${workspace.plan} · ${workspace.billing_cycle})`;
  const html = wrapEmailLayout(
    'New Workspace Subscription Request',
    `
      <p>A new organization has requested a workspace on <strong>VERALICA ERP</strong>:</p>
      <table style="width:100%; border-collapse:collapse; margin:16px 0; font-size:13px;">
        <tr><td style="padding:8px 0; color:#64748B;">Workspace</td><td style="padding:8px 0; font-weight:600;">${workspace.name} (${workspace.code})</td></tr>
        <tr><td style="padding:8px 0; color:#64748B;">Category</td><td style="padding:8px 0; font-weight:600; text-transform:capitalize;">${workspace.category}</td></tr>
        <tr><td style="padding:8px 0; color:#64748B;">Plan &amp; Cycle</td><td style="padding:8px 0; font-weight:600;">${workspace.plan} · ${workspace.billing_cycle} (${workspace.currency_symbol}${workspace.package_price})</td></tr>
        <tr><td style="padding:8px 0; color:#64748B;">Owner</td><td style="padding:8px 0;">${workspace.owner_name}</td></tr>
        <tr><td style="padding:8px 0; color:#64748B;">Email</td><td style="padding:8px 0;">${workspace.owner_email}</td></tr>
        <tr><td style="padding:8px 0; color:#64748B;">Phone</td><td style="padding:8px 0;">${workspace.phone || '—'}</td></tr>
      </table>
      <p>Open the Super Admin Panel to send a payment request or approve this workspace.</p>
      <a href="${adminUrl}" style="display:inline-block; margin-top:8px; padding:12px 20px; background:#011F4B; color:#FFFFFF; text-decoration:none; border-radius:10px; font-weight:600;">Open Super Admin Panel</a>
    `
  );
  return sendMail({ to, subject, html, eventType: 'admin_new_request', workspaceId: workspace.id });
}

export async function sendPaymentRequestEmail({ workspace, paymentInfo, confirmUrl }) {
  const subject = `Payment Request for ${workspace.name} — VERALICA ERP (${workspace.plan})`;
  const amount = `${workspace.currency_symbol || '₹'}${Number(paymentInfo.amount || workspace.package_price || 0).toLocaleString('en-IN')}`;
  const html = wrapEmailLayout(
    'Complete Your Subscription Payment',
    `
      <p>Hi <strong>${workspace.owner_name}</strong>,</p>
      <p>Thank you for choosing <strong>VERALICA ERP</strong> for <strong>${workspace.name}</strong> (Code: <code>${workspace.code}</code>).</p>
      <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:16px; margin:16px 0;">
        <div style="font-size:12px; color:#64748B; text-transform:uppercase; font-weight:700;">Plan Summary</div>
        <div style="font-size:18px; font-weight:700; color:#011F4B; margin-top:4px;">${workspace.plan} Plan · ${workspace.billing_cycle}</div>
        <div style="font-size:22px; font-weight:800; color:#06C1A6; margin-top:6px;">${amount}</div>
      </div>
      <div style="background:#FFFBEB; border:1px solid #FDE68A; border-radius:12px; padding:16px; margin:16px 0;">
        <div style="font-size:12px; color:#92400E; text-transform:uppercase; font-weight:700;">Payment Instructions</div>
        ${paymentInfo.upi_id ? `<p style="margin:8px 0 4px;"><strong>UPI ID:</strong> <code>${paymentInfo.upi_id}</code></p>` : ''}
        ${paymentInfo.payment_link ? `<p style="margin:4px 0;"><strong>Payment Link:</strong> <a href="${paymentInfo.payment_link}">${paymentInfo.payment_link}</a></p>` : ''}
        ${paymentInfo.notes ? `<p style="margin:6px 0 0; white-space:pre-line;">${paymentInfo.notes}</p>` : ''}
      </div>
      <p>Once you have completed the payment, click the button below to submit your Transaction ID / UTR so our team can verify and activate your workspace immediately:</p>
      <a href="${confirmUrl}" style="display:inline-block; margin-top:8px; padding:12px 22px; background:#06C1A6; color:#011F4B; text-decoration:none; border-radius:10px; font-weight:700;">I Have Paid — Submit Transaction ID</a>
    `
  );
  return sendMail({
    to: workspace.owner_email,
    subject,
    html,
    eventType: 'user_payment_request',
    workspaceId: workspace.id,
  });
}

export async function sendPaymentSubmittedAdminEmail({ workspace, paymentRef, amount, notes, adminUrl }) {
  const to = await getSuperAdminEmail();
  const subject = `[Payment Received] ${workspace.name} submitted UTR/Ref: ${paymentRef}`;
  const html = wrapEmailLayout(
    'Payment Confirmation Submitted',
    `
      <p><strong>${workspace.owner_name}</strong> (${workspace.owner_email}) has submitted payment confirmation for <strong>${workspace.name}</strong> (${workspace.code}):</p>
      <table style="width:100%; border-collapse:collapse; margin:16px 0; font-size:13px;">
        <tr><td style="padding:8px 0; color:#64748B;">Amount</td><td style="padding:8px 0; font-weight:700;">${workspace.currency_symbol || '₹'}${amount}</td></tr>
        <tr><td style="padding:8px 0; color:#64748B;">Transaction / UTR</td><td style="padding:8px 0; font-weight:700; color:#011F4B;">${paymentRef}</td></tr>
        <tr><td style="padding:8px 0; color:#64748B;">Plan</td><td style="padding:8px 0;">${workspace.plan} (${workspace.billing_cycle})</td></tr>
        ${notes ? `<tr><td style="padding:8px 0; color:#64748B;">Notes</td><td style="padding:8px 0;">${notes}</td></tr>` : ''}
      </table>
      <p>Verify the payment and click <strong>Approve &amp; Send Credentials</strong> in the Super Admin Panel.</p>
      <a href="${adminUrl}" style="display:inline-block; margin-top:8px; padding:12px 20px; background:#011F4B; color:#FFFFFF; text-decoration:none; border-radius:10px; font-weight:600;">Review &amp; Approve Workspace</a>
    `
  );
  return sendMail({ to, subject, html, eventType: 'admin_payment_received', workspaceId: workspace.id });
}

export async function sendApprovalCredentialsEmail({ workspace, email, password, loginUrl }) {
  const subject = `Workspace Approved! Your VERALICA ERP Login Credentials (${workspace.code})`;
  const html = wrapEmailLayout(
    'Your VERALICA ERP Workspace is Live!',
    `
      <p>Hi <strong>${workspace.owner_name}</strong>,</p>
      <p>Great news! Your payment has been verified and your workspace <strong>${workspace.name}</strong> is now active.</p>
      <div style="background:#F0FDF4; border:1px solid #BBF7D0; border-radius:12px; padding:16px; margin:16px 0;">
        <div style="font-size:12px; color:#166534; text-transform:uppercase; font-weight:700;">Login Credentials</div>
        <p style="margin:8px 0 4px;"><strong>Workspace Code:</strong> <code>${workspace.code}</code></p>
        <p style="margin:4px 0;"><strong>Login Email / ID:</strong> <code>${email}</code></p>
        <p style="margin:4px 0;"><strong>Password:</strong> <code>${password}</code></p>
        <p style="margin:4px 0;"><strong>Plan:</strong> ${workspace.plan} (${workspace.billing_cycle}) · Valid until ${workspace.renewal_date || '—'}</p>
      </div>
      <p style="font-size:12px; color:#64748B;">For security, you can change your password anytime using "Forgot Password" on the sign-in screen.</p>
      <a href="${loginUrl}" style="display:inline-block; margin-top:8px; padding:12px 22px; background:#011F4B; color:#FFFFFF; text-decoration:none; border-radius:10px; font-weight:600;">Sign In to Your Workspace</a>
    `
  );
  return sendMail({
    to: email,
    subject,
    html,
    eventType: 'user_approved_credentials',
    workspaceId: workspace.id,
  });
}

export async function sendTestEmail(to) {
  const subject = 'VERALICA ERP — Test Email Configuration';
  const html = wrapEmailLayout(
    'Email Setup Verified!',
    `
      <p>Your <strong>VERALICA ERP</strong> Gmail / SMTP notification setup is working properly.</p>
      <p>You will now receive instant alerts for new workspace plan requests, payment confirmations, and user password resets.</p>
    `
  );
  return sendMail({ to, subject, html, eventType: 'test_email' });
}

export async function sendPasswordResetOtpEmail({ user, otp, expiresMinutes = 30 }) {
  const subject = `Password Reset Code: ${otp} — VERALICA ERP`;
  const html = wrapEmailLayout(
    'Reset Your Password',
    `
      <p>Hi <strong>${user.name}</strong>,</p>
      <p>We received a request to reset the password for your VERALICA ERP account (<code>${user.email}</code>).</p>
      <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:12px; padding:20px; margin:16px 0; text-align:center;">
        <div style="font-size:12px; color:#64748B; text-transform:uppercase; font-weight:700;">Your 6-Digit Verification Code</div>
        <div style="font-size:32px; font-weight:800; letter-spacing:0.25em; color:#011F4B; margin-top:8px;">${otp}</div>
        <div style="font-size:12px; color:#64748B; margin-top:8px;">Expires in ${expiresMinutes} minutes</div>
      </div>
      <p style="font-size:12px; color:#64748B;">If you didn't request this, you can safely ignore this email.</p>
    `
  );
  return sendMail({
    to: user.email,
    subject,
    html,
    eventType: 'user_password_reset',
    workspaceId: user.workspace_id || null,
  });
}
