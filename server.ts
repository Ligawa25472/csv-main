import { APP_BASE_HREF } from '@angular/common';
import { CommonEngine } from '@angular/ssr';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import bootstrap from './src/main.server';
import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';
import { compare } from 'bcryptjs';
import { randomBytes } from 'node:crypto';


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
      console.error(`[forms] ${label} email failed:`, error.message);
      return { ok: false, error: error.message };
    }
    console.log(`[forms] ${label} email sent`);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown email error';
    console.error(`[forms] ${label} email threw:`, message);
    return { ok: false, error: message };
  }
}

// The Express app is exported so that it can be used by serverless Functions.
export function app(): express.Express {
  const server = express();
  const serverDistFolder = dirname(fileURLToPath(import.meta.url));
  const browserDistFolder = resolve(serverDistFolder, '../browser');
  const indexHtml = join(serverDistFolder, 'index.server.html');

  const commonEngine = new CommonEngine();

  server.set('view engine', 'html');
  server.set('views', browserDistFolder);

  // Env names: accept SUPABASE_URL as well as the historical
  // NEXT_PUBLIC_SUPABASE_URL. Clients are only created when configured, so
  // a missing key cannot crash the server at startup; the form handlers
  // below then fall back to whichever channel (database / email) works.
  const supabaseUrl =
    process.env['SUPABASE_URL'] || process.env['NEXT_PUBLIC_SUPABASE_URL'];
  const supabaseKey = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  const resendKey = process.env['RESEND_API_KEY'];
  const supabase =
    supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
  const resend = resendKey ? new Resend(resendKey) : null;
  if (!supabase) {
    console.error(
      '[forms] Database not configured: set SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.',
    );
  }
  if (!resend) {
    console.error('[forms] RESEND_API_KEY is not set; no emails will be sent.');
  }

  // Email API endpoint for contact form. Mirrors api/contact.ts (the Vercel
  // function used in production): the database save and the admin email are
  // attempted independently and awaited, Resend's returned { error } is
  // checked, and the request only fails if both channels fail.
  server.post('/api/contact', express.json(), async (req, res): Promise<void> => {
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
        'contact admin notification',
      );
    };

    const [dbResult, adminResult] = await Promise.all([saveToDatabase(), notifyAdmin()]);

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
        'contact customer receipt',
      );
    } else if (!resend) {
      customerResult = { ok: false, error: 'RESEND_API_KEY is not configured.' };
    }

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

    if (!dbResult.ok && !adminResult.ok) {
      console.error('[contact] Both channels failed.', {
        database: dbResult.error,
        email: adminResult.error,
      });
      res.status(500).json({
        success: false,
        savedToDatabase: dbResult.ok,
        adminEmailSent: adminResult.ok,
        customerEmailSent: customerResult.ok,
        emailSent: customerResult.ok,
        error:
          'Sorry, we could not save or email your message, so it has not reached us. ' +
          'Please call us on 07551 551717 or email info@mnaaccounting.co.uk instead.',
      });
      return;
    }

    const responseMessage = customerResult.ok
      ? 'Your message has been received and a confirmation email has been sent to you. ' +
        'We will get back to you within 24 hours.'
      : !resend
        ? 'Your message has been received and saved. Email confirmation is currently ' +
          'unavailable, so please do not expect a confirmation email — we will still ' +
          'get back to you within 24 hours.'
        : 'Your message has been received. We could not send a confirmation email, ' +
          'but we will still get back to you within 24 hours.';

    res.status(200).json({
      success: true,
      message: responseMessage,
      savedToDatabase: dbResult.ok,
      adminEmailSent: adminResult.ok,
      customerEmailSent: customerResult.ok,
      emailSent: customerResult.ok,
    });
  });

  // Email API endpoint for booking form. Mirrors api/booking.ts; see the
  // contact handler above for the shared behaviour.
  server.post('/api/booking', express.json(), async (req, res): Promise<void> => {
    const body = req.body ?? {};
    const name = clean(body.name);
    const email = clean(body.email).toLowerCase();
    const phone = clean(body.phone);
    const businessType = clean(body.businessType ?? body.business_type);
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
        'booking admin notification',
      );
    };

    const [dbResult, adminResult] = await Promise.all([saveToDatabase(), notifyAdmin()]);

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
        'booking customer receipt',
      );
    } else if (!resend) {
      customerResult = { ok: false, error: 'RESEND_API_KEY is not configured.' };
    }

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

    if (!dbResult.ok && !adminResult.ok) {
      console.error('[booking] Both channels failed.', {
        database: dbResult.error,
        email: adminResult.error,
      });
      res.status(500).json({
        success: false,
        savedToDatabase: dbResult.ok,
        adminEmailSent: adminResult.ok,
        customerEmailSent: customerResult.ok,
        emailSent: customerResult.ok,
        error:
          'Sorry, we could not save or email your booking request, so it has not reached us. ' +
          'Please call us on 07551 551717 or email info@mnaaccounting.co.uk instead.',
      });
      return;
    }

    const responseMessage = customerResult.ok
      ? 'Your booking request has been received and a confirmation email has been sent to you. ' +
        'We will contact you within 24 hours to confirm your appointment.'
      : !resend
        ? 'Your booking request has been received and saved. Email confirmation is currently ' +
          'unavailable, so please do not expect a confirmation email — we will still ' +
          'contact you within 24 hours to confirm your appointment.'
        : 'Your booking request has been received. We could not send a confirmation email, ' +
          'but we will still contact you within 24 hours to confirm your appointment.';

    res.status(200).json({
      success: true,
      message: responseMessage,
      savedToDatabase: dbResult.ok,
      adminEmailSent: adminResult.ok,
      customerEmailSent: customerResult.ok,
      emailSent: customerResult.ok,
    });
  });

  // Admin login endpoint
  server.post('/api/admin/login', express.json(), async (req, res): Promise<void> => {
    console.log('[v0] Admin login attempt');
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    if (!supabase) {
      res.status(500).json({ error: 'Database is not configured.' });
      return;
    }

    try {
      const emailLower = String(email).trim().toLowerCase();
      
      // Get user by email
      const { data: users, error: queryError } = await supabase
        .from('admin_users')
        .select('id, email, password_hash, full_name, is_active')
        .eq('email', emailLower)
        .single();

      if (queryError) {
        console.error('[v0] Admin user query error:', queryError);
        if (queryError.code === 'PGRST116') {
          res.status(401).json({ error: 'Invalid email or password.' });
          return;
        }
        res.status(500).json({ error: 'Database error.' });
        return;
      }

      if (!users) {
        console.log('[v0] User not found for email:', emailLower);
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      // Verify password
      const passwordMatch = await compare(String(password), users.password_hash);
      console.log('[v0] Password match result:', passwordMatch);
      if (!passwordMatch) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      // Generate session token
      const token = randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      // Store session in database
      const { error: sessionError } = await supabase
        .from('admin_sessions')
        .insert([{ user_id: users.id, token, expires_at: expiresAt.toISOString() }]);

      if (sessionError) {
        console.error('[v0] Session creation error:', sessionError);
        res.status(500).json({ error: 'Failed to create session.' });
        return;
      }

      console.log('[v0] Admin login successful for:', emailLower);
      res.status(200).json({
        success: true,
        token,
        user: {
          id: users.id,
          email: users.email,
          full_name: users.full_name,
          is_active: users.is_active,
        },
      });
    } catch (error: any) {
      console.error('[v0] Login error - Full error object:', error);
      console.error('[v0] Error message:', error?.message);
      console.error('[v0] Error stack:', error?.stack);
      res.status(500).json({ error: 'An error occurred during login.', details: error?.message });
    }
  });

  // Example Express Rest API endpoints
  // server.get('/api/**', (req, res) => { });
  // Serve static files from /browser
  server.get('**', express.static(browserDistFolder, {
    maxAge: '1y',
    index: 'index.html',
  }));

  // Skip SSR for admin routes - serve client-side only
  server.get('/admin/**', (req, res) => {
    const indexPath = join(browserDistFolder, 'index.html');
    res.sendFile(indexPath);
  });

  // All regular routes use the Angular engine
  server.get('**', (req, res, next) => {
    const { protocol, originalUrl, baseUrl, headers } = req;

    commonEngine
      .render({
        bootstrap,
        documentFilePath: indexHtml,
        url: `${protocol}://${headers.host}${originalUrl}`,
        publicPath: browserDistFolder,
        providers: [{ provide: APP_BASE_HREF, useValue: baseUrl }],
      })
      .then((html) => res.send(html))
      .catch((err) => next(err));
  });

  return server;
}

function run(): void {
  const port = process.env['PORT'] || 4000;

  // Start up the Node server
  const server = app();
  server.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

run();
