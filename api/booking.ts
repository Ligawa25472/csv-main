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

/**
 * Convert a form time slot such as "09:00 AM" / "02:30 PM" (or an already
 * 24-hour "14:30") to the HH:MM:SS shape the `preferred_time` TIME column
 * expects. Returns null for anything unrecognisable.
 */
function toSqlTime(value: string): string | null {
  const match = value.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) {
    return null;
  }
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3] ?? '0');
  const meridiem = match[4]?.toUpperCase();
  if (minutes > 59 || seconds > 59) {
    return null;
  }
  if (meridiem) {
    if (hours < 1 || hours > 12) {
      return null;
    }
    if (meridiem === 'PM' && hours !== 12) {
      hours += 12;
    } else if (meridiem === 'AM' && hours === 12) {
      hours = 0;
    }
  } else if (hours > 23) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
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
      console.error(`[booking] ${label} email failed:`, error.message);
      return { ok: false, error: error.message };
    }
    console.log(`[booking] ${label} email sent`);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown email error';
    console.error(`[booking] ${label} email threw:`, message);
    return { ok: false, error: message };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Content-Type', 'application/json');

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  const body = req.body ?? {};
  const name = clean(body.name);
  const email = clean(body.email).toLowerCase();
  const phone = clean(body.phone);
  const businessType = clean(body.businessType ?? body.business_type);
  // The booking form's "consultationType" is stored/emailed as the topic,
  // and its "message" as the notes; accept either naming.
  const topic = clean(body.topic ?? body.consultationType);
  const preferredDate = clean(body.preferredDate ?? body.preferred_date);
  const preferredTime = clean(body.preferredTime ?? body.preferred_time);
  const format = clean(body.format);
  const notes = clean(body.notes ?? body.message);

  const missing = [
    !name && 'name',
    !email && 'email',
    !phone && 'phone',
    !businessType && 'business type',
    !topic && 'consultation type',
    !preferredDate && 'preferred date',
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

  if (!isValidDateString(preferredDate)) {
    res.status(400).json({ error: 'Please choose a valid preferred date.' });
    return;
  }

  const sqlPreferredTime = preferredTime ? toSqlTime(preferredTime) : null;
  if (preferredTime && !sqlPreferredTime) {
    res.status(400).json({ error: 'Please choose a valid preferred time.' });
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
      '[booking] Database not configured: set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.',
    );
  }
  if (!resend) {
    console.error('[booking] RESEND_API_KEY is not set; no emails will be sent.');
  }

  const detailsHtml = `
          <p><strong>Name:</strong> ${escapeHtml(name)}</p>
          <p><strong>Phone:</strong> ${escapeHtml(phone)}</p>
          <p><strong>Business Type:</strong> ${escapeHtml(businessType)}</p>
          <p><strong>Topic:</strong> ${escapeHtml(topic)}</p>
          <p><strong>Preferred Date:</strong> ${escapeHtml(preferredDate)}</p>
          <p><strong>Preferred Time:</strong> ${escapeHtml(preferredTime || 'Not specified')}</p>
          <p><strong>Meeting Format:</strong> ${escapeHtml(format || 'Not specified')}</p>
          <p><strong>Additional Notes:</strong></p>
          <p>${notes ? escapeHtmlWithBreaks(notes) : 'None'}</p>`;

  // Attempt the database save and the admin notification independently:
  // neither gates the other, and both are awaited before responding so the
  // serverless function cannot freeze mid-send after the response.
  const saveToDatabase = async (): Promise<{ ok: boolean; id?: string; error?: string }> => {
    if (!supabase) {
      return { ok: false, error: 'Database is not configured.' };
    }
    try {
      const { data, error } = await supabase
        .from('appointment_bookings')
        .insert([
          {
            name,
            email,
            phone,
            business_type: businessType,
            topic,
            preferred_date: preferredDate,
            preferred_time: sqlPreferredTime,
            format: format || null,
            notes: notes || null,
            status: 'pending',
          },
        ])
        .select('id');
      if (error) {
        console.error('[booking] Supabase insert failed:', error.message);
        return { ok: false, error: error.message };
      }
      return { ok: true, id: data?.[0]?.id as string | undefined };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown database error';
      console.error('[booking] Supabase insert threw:', errorMessage);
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
        subject: `New Booking Request from ${subjectSafe(name)}`,
        html: `
          <h2>New Appointment Booking</h2>
          <p><strong>Email:</strong> ${escapeHtml(email)}</p>${detailsHtml}
          <hr>
          <p>Login to your dashboard to view and manage this booking.</p>
        `,
      },
      'admin notification',
    );
  };

  const [dbResult, adminResult] = await Promise.all([saveToDatabase(), notifyAdmin()]);

  // Only send the customer a receipt once the request has actually reached
  // us through at least one channel, so the receipt never claims otherwise.
  // It is a request receipt, not a confirmation of the appointment.
  let customerResult: SendOutcome = { ok: false, error: 'Receipt email not attempted.' };
  if (resend && (dbResult.ok || adminResult.ok)) {
    customerResult = await sendEmail(
      resend,
      {
        from: FROM_EMAIL,
        to: email,
        subject: 'Your Booking Request Has Been Received',
        html: `
          <h2>Thank You for Your Booking Request</h2>
          <p>Hi ${escapeHtml(name)},</p>
          <p>We have received your appointment booking request and will review your details shortly. Our team will contact you within 24 hours to confirm your appointment.</p>
          <hr>
          <p><strong>Booking Details:</strong></p>${detailsHtml}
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
      .from('appointment_bookings')
      .update({
        email_sent: adminResult.ok && customerResult.ok,
        email_error: emailErrors.length > 0 ? emailErrors.join('; ') : null,
      })
      .eq('id', dbResult.id);
    if (updateError) {
      console.error('[booking] Could not record email outcome:', updateError.message);
    }
  }

  const savedToDatabase = dbResult.ok;
  const adminEmailSent = adminResult.ok;
  const customerEmailSent = customerResult.ok;

  if (!savedToDatabase && !adminEmailSent) {
    console.error('[booking] Both channels failed.', {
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
        'Sorry, we could not save or email your booking request, so it has not reached us. ' +
        'Please call us on 07551 551717 or email info@mnaaccounting.co.uk instead.',
    });
    return;
  }

  let responseMessage: string;
  if (customerEmailSent) {
    responseMessage =
      'Your booking request has been received and a confirmation email has been sent to you. ' +
      'We will contact you within 24 hours to confirm your appointment.';
  } else if (!resend) {
    responseMessage =
      'Your booking request has been received and saved. Email confirmation is currently ' +
      'unavailable, so please do not expect a confirmation email — we will still ' +
      'contact you within 24 hours to confirm your appointment.';
  } else {
    responseMessage =
      'Your booking request has been received. We could not send a confirmation email, ' +
      'but we will still contact you within 24 hours to confirm your appointment.';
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
