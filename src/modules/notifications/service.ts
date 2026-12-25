import { Resend } from "resend";

let _resend: Resend | null = null;
function getResend(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

const FROM = process.env.EMAIL_FROM ?? "KHUJI <no-reply@khuji.bd>";

/**
 * Pluggable Notifications Port.
 * Stage 1: Resend Free (100/day, 3,000/mo).
 * Stage 2: Swap/add Brevo 300/day fallback + WhatsApp Business API low-rating alerts behind these methods.
 */
export async function sendEmailOtp(toEmail: string, otpCode: string) {
  const client = getResend();
  if (!client) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[DEV OTP] Code generated for redacted email`);
    }
    return { delivered: false, provider: "dev_noop" as const };
  }

  await client.emails.send({
    from: FROM,
    to: toEmail,
    subject: "Your KHUJI sign-in code",
    text: `Your KHUJI verification code is ${otpCode}. It expires in 10 minutes. Never share this code.`,
  });

  return { delivered: true, provider: "resend" as const };
}

export async function sendLowRatingMerchantAlert(params: {
  merchantEmail: string;
  businessName: string;
  rating: number;
  dashboardUrl: string;
}) {
  const client = getResend();
  if (!client) return { delivered: false, provider: "dev_noop" as const };

  await client.emails.send({
    from: FROM,
    to: params.merchantEmail,
    subject: `[KHUJI Recovery] New ${params.rating}-star feedback on ${params.businessName}`,
    text: `A customer left a ${params.rating}-star rating on ${params.businessName}. Open your KHUJI Recovery Inbox to respond: ${params.dashboardUrl}`,
  });

  return { delivered: true, provider: "resend" as const };
}
