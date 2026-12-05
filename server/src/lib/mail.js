import { config } from '../config.js';

let transport = null;
async function getTransport() {
  if (!config.smtpUrl) return null;
  if (!transport) {
    const { default: nodemailer } = await import('nodemailer');
    transport = nodemailer.createTransport(config.smtpUrl);
  }
  return transport;
}

export async function sendMail({ to, subject, text }) {
  const t = await getTransport();
  if (!t || !to) {
    if (!config.isTest) console.log(`[mail:not-configured] to=${to || '(none)'} subject=${subject}`);
    return false;
  }
  try {
    await t.sendMail({ from: config.mailFrom, to, subject, text });
    return true;
  } catch (e) {
    console.error('[mail] failed', e.message);
    return false;
  }
}

/** Safety alert to the team inbox for high-priority reports (self-harm, threats, doxxing). */
export function safetyAlert(subject, lines) {
  if (!config.alertEmail) return Promise.resolve(false);
  return sendMail({
    to: config.alertEmail,
    subject: `[TIMU Safety] ${subject}`,
    text: `${lines.join('\n')}\n\nReview it in the admin dashboard: ${config.clientUrl}/admin/reports`,
  });
}
