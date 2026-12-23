import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

const ADMIN_EMAIL = 'info@mnaaccounting.co.uk';
const ADMIN_CC = 'info@alghahim.co.ke';
const FROM_EMAIL = 'noreply@mnaaccounting.co.uk';

function clean(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeHtmlWithBreaks(value: string): string {
  return escapeHtml(value).replace(/\n/g, '<br>');
}

/** Strip CR/LF so user input cannot inject extra email headers via the subject. */
function subjectSafe(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

interface SendOutcome {
  ok: boolean;
  error?: string;
}

/**
 * The Resend SDK reports API failures (unverified domain, bad key, ...)
 * via the returned `{ error }` instead of throwing, so both paths are
 * checked here. Never log "sent" unless Resend confirmed it.
 */
async function sendEmail(
  resend: Resend,
  payload: Parameters<Resend['emails']['send']>[0],
  label: string,
): Promise<SendOutcome> {
  try {
    const { error } = await resend.emails.send(payload);
    if (error) {
      console.error(`[contact] ${label} email failed:`, error.message);
      return { ok: false, error: error.message };
    }
    console.log(`[contact] ${label} email sent`);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown email error';
    console.error(`[contact] ${label} email threw:`, message);
    return { ok: false, error: message };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const name = clean(req.body?.name);
  const email = clean(req.body?.email).toLowerCase();
  const phone = clean(req.body?.phone);
  const message = clean(req.body?.message);

  const missing = [
    !name && 'name',
    !email && 'email',
    !phone && 'phone',
    !message && 'message',
  ].filter(Boolean);
  if (missing.length > 0) {
    res.status(400).json({
      error: `Please fill in all required fields. Missing: ${missing.join(', ')}.`,
    });
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const phoneDigits = phone.replace(/\D/g, '');
  if (phoneDigits.length < 10 || phoneDigits.length > 15) {
    res.status(400).json({
      error: 'Please enter a valid phone number (at least 10 digits).',
    });
    return;
  }

  // Accept either env name: this is an Angular app, so SUPABASE_URL is the
  // natural name, but NEXT_PUBLIC_SUPABASE_URL was used historically.
  const supabaseUrl =
    process.env['SUPABASE_URL'] || process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const supabaseKey = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  const resendKey = process.env['RESEND_API_KEY'];

  const supabase =
    supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
  const resend = resendKey ? new Resend(resendKey) : null;

  if (!supabase) {
    console.error(
      '[contact] Database not configured: set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.',
    );
  }
  if (!resend) {
    console.error('[contact] RESEND_API_KEY is not set; no emails will be sent.');
  }

  // Attempt the database save and the admin notification independently:
  // neither gates the other, and both are awaited before responding so the
  // serverless function cannot freeze mid-send after the response.
  const saveToDatabase = async (): Promise<{ ok: boolean; id?: string; error?: string }> => {
    if (!supabase) {
      return { ok: false, error: 'Database is not configured.' };
    }
    try {
      const { data, error } = await supabase
        .from('contact_messages')
        .insert([{ name, email, phone, message, status: 'new' }])
        .select('id');
      if (error) {
        console.error('[contact] Supabase insert failed:', error.message);
        return { ok: false, error: error.message };
      }
      return { ok: true, id: data?.[0]?.id as string | undefined };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown database error';
      console.error('[contact] Supabase insert threw:', errorMessage);
      return { ok: false, error: errorMessage };
    }
  };

  const notifyAdmin = async (): Promise<SendOutcome> => {
    if (!resend) {
      return { ok: false, error: 'RESEND_API_KEY is not configured.' };
    }
    return sendEmail(
      resend,
      {
        from: FROM_EMAIL,
        to: ADMIN_EMAIL,
        cc: ADMIN_CC,
        replyTo: email,
        subject: `New Website Query from ${subjectSafe(name)}`,
        html: `
          <h2>New Contact Request</h2>
          <p><strong>Name:</strong> ${escapeHtml(name)}</p>
          <p><strong>Email:</strong> ${escapeHtml(email)}</p>
          <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
          <p><strong>Message:</strong></p>
          <p>${escapeHtmlWithBreaks(message)}</p>
          <hr>
          <p>Login to your dashboard to view this message.</p>
        `,
      },
      'admin notification',
    );
  };

  const [dbResult, adminResult] = await Promise.all([saveToDatabase(), notifyAdmin()]);

  // Only send the customer a receipt once the message has actually reached
  // us through at least one channel, so the receipt never claims otherwise.
  let customerResult: SendOutcome = { ok: false, error: 'Receipt email not attempted.' };
  if (resend && (dbResult.ok || adminResult.ok)) {
    customerResult = await sendEmail(
      resend,
      {
        from: FROM_EMAIL,
        to: email,
        subject: 'We Received Your Message',
        html: `
          <h2>Thank You for Contacting MNA Accounting</h2>
          <p>Hi ${escapeHtml(name)},</p>
          <p>We have received your message and will review it shortly. Our team will get back to you within 24 hours.</p>
          <hr>
          <p><strong>Your Details:</strong></p>
          <p><strong>Name:</strong> ${escapeHtml(name)}</p>
          <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
          <p><strong>Message:</strong></p>
          <p>${escapeHtmlWithBreaks(message)}</p>
          <hr>
          <p>Best regards,<br>MNA Accounting Team</p>
        `,
      },
      'customer receipt',
    );
  } else if (!resend) {
    customerResult = { ok: false, error: 'RESEND_API_KEY is not configured.' };
  }

  // Best-effort bookkeeping on the saved row; never fails the request.
  if (supabase && dbResult.ok && dbResult.id) {
    const emailErrors = [
      !adminResult.ok && `admin: ${adminResult.error ?? 'failed'}`,
      !customerResult.ok && `customer: ${customerResult.error ?? 'failed'}`,
    ].filter(Boolean);
    const { error: updateError } = await supabase
      .from('contact_messages')
      .update({
        email_sent: adminResult.ok && customerResult.ok,
        email_error: emailErrors.length > 0 ? emailErrors.join('; ') : null,
      })
      .eq('id', dbResult.id);
    if (updateError) {
      console.error('[contact] Could not record email outcome:', updateError.message);
    }
  }

  const savedToDatabase = dbResult.ok;
  const adminEmailSent = adminResult.ok;
  const customerEmailSent = customerResult.ok;

  if (!savedToDatabase && !adminEmailSent) {
    console.error('[contact] Both channels failed.', {
      database: dbResult.error,
      email: adminResult.error,
    });
    res.status(500).json({
      success: false,
      savedToDatabase,
      adminEmailSent,
      customerEmailSent,
      emailSent: customerEmailSent,
      error:
        'Sorry, we could not save or email your message, so it has not reached us. ' +
        'Please call us on 07551 551717 or email info@mnaaccounting.co.uk instead.',
    });
    return;
  }

  let responseMessage: string;
  if (customerEmailSent) {
    responseMessage =
      'Your message has been received and a confirmation email has been sent to you. ' +
      'We will get back to you within 24 hours.';
  } else if (!resend) {
    responseMessage =
      'Your message has been received and saved. Email confirmation is currently ' +
      'unavailable, so please do not expect a confirmation email — we will still ' +
      'get back to you within 24 hours.';
  } else {
    responseMessage =
      'Your message has been received. We could not send a confirmation email, ' +
      'but we will still get back to you within 24 hours.';
  }

  res.status(200).json({
    success: true,
    message: responseMessage,
    savedToDatabase,
    adminEmailSent,
    customerEmailSent,
    emailSent: customerEmailSent,
  });
}
