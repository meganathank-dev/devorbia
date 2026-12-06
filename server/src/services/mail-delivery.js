import nodemailer from 'nodemailer';
import { Mail } from '../models/index.js';
import { env } from '../config/env.js';
import { decrypt } from '../utils/security.js';

const LOCK_MS = 5 * 60 * 1000;
const RETRY_BASE_MS = 15000;
const RETRY_MAX_MS = 15 * 60 * 1000;

let transport;

function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === 'true',
      requireTLS: env.SMTP_SECURE !== 'true',
      family: 4,
      auth: env.SMTP_USER
        ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
        : undefined,
      connectionTimeout: 120000,
      greetingTimeout: 60000,
      socketTimeout: 180000,
      pool: false
    });
  }

  return transport;
}

function retryDelay(attempts) {
  const exponent = Math.min(Math.max(attempts - 1, 0), 6);
  return Math.min(RETRY_BASE_MS * (2 ** exponent), RETRY_MAX_MS);
}

async function releaseForRetry(mail, error) {
  const now = new Date();
  const delay = retryDelay(mail.attempts);
  const message = String(error?.message || 'SMTP delivery failed').slice(0, 300);
  const code = String(error?.code || 'DELIVERY_FAILED').slice(0, 100);

  await Mail.updateOne(
    { _id: mail._id, status: 'PROCESSING', sentAt: null },
    {
      $set: {
        status: 'PENDING',
        availableAt: new Date(now.getTime() + delay),
        lockedUntil: null,
        lastError: `${code}: ${message}`,
        lastErrorAt: now
      }
    }
  );
}

export async function processMail() {
  let mail;

  try {
    const now = new Date();

    mail = await Mail.findOneAndUpdate(
      {
        status: { $in: ['PENDING', 'PROCESSING'] },
        sentAt: null,
        availableAt: { $lte: now },
        $or: [
          { lockedUntil: null },
          { lockedUntil: { $lte: now } }
        ]
      },
      {
        $set: {
          status: 'PROCESSING',
          lockedUntil: new Date(now.getTime() + LOCK_MS)
        },
        $inc: { attempts: 1 }
      },
      {
        sort: { availableAt: 1, createdAt: 1 },
        new: true
      }
    );

    if (!mail) return false;

    const text = decrypt(mail.encryptedBody, env.APP_SECRET);

    let info;

    try {
      info = await getTransport().sendMail({
        from: env.MAIL_FROM,
        to: mail.to,
        subject: mail.subject,
        text,
        messageId: `<devorbia-${mail._id}@devorbia.team>`,
        headers: {
          'X-DevOrbia-Mail-ID': String(mail._id)
        }
      });
    } catch (error) {
      try {
        transport?.close();
      } catch {}

      transport = undefined;
      await releaseForRetry(mail, error);
      return false;
    }

    const accepted = (info.accepted || []).some(
      recipient => String(recipient).toLowerCase() === String(mail.to).toLowerCase()
    );

    if (!accepted) {
      const error = new Error('SMTP server did not confirm recipient acceptance');
      error.code = 'RECIPIENT_NOT_ACCEPTED';
      await releaseForRetry(mail, error);
      return false;
    }

    const acceptedAt = new Date();

    const result = await Mail.updateOne(
      { _id: mail._id, status: 'PROCESSING', sentAt: null },
      {
        $set: {
          status: 'ACCEPTED',
          sentAt: acceptedAt,
          acceptedAt,
          lockedUntil: null,
          lastError: ''
        },
        $unset: {
          failedAt: 1
        }
      }
    );

    if (result.modifiedCount !== 1) {
      throw new Error(
        `SMTP accepted mail ${mail._id}, but its queue state could not be confirmed`
      );
    }

    return true;
  } catch (error) {
    if (mail) {
      try {
        await releaseForRetry(mail, error);
      } catch {
        // Leave the processing lease to expire if MongoDB is unavailable.
      }
    }

    return false;
  }
}