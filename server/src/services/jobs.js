import { mkdir, writeFile } from 'node:fs/promises';
import { processMail as processMailReliable } from './mail-delivery.js';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { Mail, Organization, User } from '../models/index.js';
import { env, root } from '../config/env.js';
import { decrypt } from '../utils/security.js';
import { id, dayEnd } from '../utils/domain.js';
import { repository } from '../repositories/tenant.js';
import { notify } from './notifications.js';
import { contextFor } from './auth.js';
import { overview } from './intelligence.js';
let transport,
  mailRunning = false,
  alertsRunning = false;

const MAIL_BATCH_SIZE = 25;
const MAIL_LOCK_MS = 180000;
const MAIL_RETRY_BASE_MS = 15000;
const MAIL_RETRY_MAX_MS = 120000;
const MAIL_PERMANENT_RETRY_MS = 600000;

function retryDelay(error, attempts) {
  const code = String(error.code || '').toUpperCase();
  const permanent =
    (Number(error.responseCode) >= 500) ||
    ['EAUTH', 'EENVELOPE', 'RECIPIENT_NOT_ACCEPTED', 'EINVALID'].includes(code);

  if (permanent) return MAIL_PERMANENT_RETRY_MS;

  return Math.min(
    MAIL_RETRY_MAX_MS,
    MAIL_RETRY_BASE_MS * (2 ** Math.min(Math.max(0, attempts - 1), 3))
  );
}

function getTransport() {
  transport ||= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === 'true',
    requireTLS: env.SMTP_SECURE !== 'true',
    auth: env.SMTP_USER ? {
      user: env.SMTP_USER,
      pass: env.SMTP_PASSWORD
    } : undefined,
    family: 4,
    connectionTimeout: 120000,
    greetingTimeout: 60000,
    socketTimeout: 180000
  });

  return transport;
}

export async function processMail() { return processMailReliable(); }

async function legacyProcessMail() {
  if (mailRunning) return;
  mailRunning = true;

  try {
    for (let i = 0; i < MAIL_BATCH_SIZE; i++) {
      const now = new Date();

      const mail = await Mail.findOneAndUpdate({
        sentAt: null,
        availableAt: { $lte: now },
        $and: [
          {
            $or: [
              { lockedUntil: null },
              { lockedUntil: { $exists: false } },
              { lockedUntil: { $lt: now } }
            ]
          },
          {
            $or: [
              { status: { $in: ['PENDING', 'FAILED', 'PROCESSING'] } },
              { status: { $exists: false } }
            ]
          }
        ]
      }, {
        $set: {
          status: 'PROCESSING',
          lockedUntil: new Date(Date.now() + MAIL_LOCK_MS)
        },
        $inc: {
          attempts: 1
        }
      }, {
        new: true,
        sort: { createdAt: 1 }
      }).lean();

      if (!mail) break;

      const attempt = Number(mail.attempts || 1);
      let smtpAttempt = false;

      try {
        const text = decrypt(mail.encryptedBody, env.APP_SECRET);
        let messageId = null;
        let response = 'LOCAL_FILE_WRITTEN';

        if (env.MAIL_TRANSPORT === 'file') {
          const dir = path.join(root, '.local-mail');
          await mkdir(dir, {
            recursive: true,
            mode: 0o700
          });

          await writeFile(
            path.join(dir, `${id(mail)}.eml`),
            `To: ${mail.to}\nSubject: ${mail.subject}\n\n${text}`,
            { mode: 0o600 }
          );
        } else {
          smtpAttempt = true;

          const info = await getTransport().sendMail({
            from: env.MAIL_FROM,
            to: mail.to,
            subject: mail.subject,
            text
          });

          const accepted = (info.accepted || []).some(
            address => String(address).toLowerCase() === mail.to.toLowerCase()
          );

          if (!accepted) {
            const error = new Error('SMTP server did not accept the recipient.');
            error.code = 'RECIPIENT_NOT_ACCEPTED';
            throw error;
          }

          messageId = info.messageId || null;
          response = info.response || '';

          console.info(JSON.stringify({
            event: 'mail_smtp_accepted',
            mailId: id(mail),
            recipient: mail.to,
            attempt,
            messageId,
            response
          }));
        }

        const acceptedAt = new Date();

        await Mail.updateOne({
          _id: mail._id,
          sentAt: null
        }, {
          $set: {
            status: 'ACCEPTED',
            sentAt: acceptedAt,
            acceptedAt,
            lockedUntil: null,
            lastError: '',
            lastErrorAt: null
          },
          $unset: {
            failedAt: 1
          }
        });

        console.info(JSON.stringify({
          event: 'mail_queue_accepted',
          mailId: id(mail),
          recipient: mail.to,
          attempt,
          messageId,
          response
        }));
      } catch (error) {
        if (smtpAttempt) {
          try {
            transport?.close();
          } catch {}
          transport = undefined;
        }

        const failedAt = new Date();
        const delay = retryDelay(error, attempt);
        const nextAttemptAt = new Date(failedAt.getTime() + delay);
        const errorCode = String(error.code || 'DELIVERY_FAILED').slice(0, 100);
        const errorMessage = String(error.message || 'Mail delivery failed').slice(0, 300);

        console.error(JSON.stringify({
          event: 'mail_delivery_failed',
          mailId: id(mail),
          recipient: mail.to,
          subject: mail.subject,
          attempt,
          errorCode,
          errorMessage,
          responseCode: error.responseCode || null,
          command: error.command || null,
          retryAt: nextAttemptAt.toISOString(),
          retryDelayMs: delay
        }));

        await Mail.updateOne({
          _id: mail._id,
          sentAt: null
        }, {
          $set: {
            status: 'FAILED',
            lockedUntil: null,
            availableAt: nextAttemptAt,
            lastError: `${errorCode}: ${errorMessage}`.slice(0, 300),
            lastErrorAt: failedAt,
            failedAt
          }
        });

        console.warn(JSON.stringify({
          event: 'mail_retry_scheduled',
          mailId: id(mail),
          attempt,
          nextAttemptAt: nextAttemptAt.toISOString()
        }));
      }
    }
  } finally {
    mailRunning = false;
  }
}export async function sendAlerts() {
  if (alertsRunning) return;
  alertsRunning = true;
  try {
    const day = new Date().toISOString().slice(0, 10);
    for await (const org of Organization.find({
      active: true
    }).select('_id').cursor({
      batchSize: 10
    })) {
      const user = await User.findOne({
        organizationId: org._id,
        role: 'ORGANIZATION_ADMIN',
        status: 'ACTIVE'
      }).lean();
      if (!user) continue;
      try {
        const ctx = await contextFor(user),
          limit = 200;
        let last;
        const inactive = await repository(ctx, 'Project').find({
          $or: [{
            archived: true
          }, {
            status: 'CANCELLED'
          }]
        }, {
          limit: 10001,
          projection: '_id'
        });
        if (inactive.length > 10000) continue;
        for (;;) {
          const query = {
            status: {
              $ne: 'DONE'
            },
            projectId: {
              $nin: inactive.map(p => p._id)
            },
            assigneeId: {
              $ne: null
            },
            dueDate: {
              $lte: new Date(Date.now() + 2 * 86400000)
            }
          };
          if (last) query._id = {
            $gt: last
          };
          const tasks = await repository(ctx, 'Task').find(query, {
            limit,
            sort: {
              _id: 1
            }
          });
          for (const task of tasks) {
            const title = dayEnd(task.dueDate) < new Date() ? 'Task overdue' : 'Task deadline approaching';
            await notify(ctx, [task.assigneeId], {
              title,
              message: task.title,
              path: `/app/tasks?task=${id(task)}`,
              eventKey: `deadline:${id(task)}:${day}`
            });
          }
          if (tasks.length < limit) break;
          last = tasks.at(-1)._id;
        }
        const data = await overview(ctx);
        for (const load of data.workload.filter(x => x.overloaded)) await notify(ctx, [load.employeeId], {
          title: 'Capacity needs attention',
          message: `Planned work is ${load.usage}% of your available capacity in the next 14 days.`,
          path: '/app/workload',
          eventKey: `load:${load.employeeId}:${day}`
        });
        for (const risk of data.health.filter(x => x.level === 'HIGH_RISK')) {
          const project = await repository(ctx, 'Project').get(risk.projectId);
          await notify(ctx, [project.managerId], {
            title: 'Project risk warning',
            message: `${project.name}: ${risk.reasons.join(' ')}`.slice(0, 1000),
            path: `/app/projects/${risk.projectId}`,
            eventKey: `risk:${risk.projectId}:${day}`
          });
        }
      } catch (error) {
        console.error(JSON.stringify({
          event: 'alert_job_failed',
          organizationId: id(org),
          code: error.code || 'JOB_FAILED'
        }));
      }
    }
  } finally {
    alertsRunning = false;
  }
}
export function startJobs() {
  if (env.JOBS_ENABLED !== 'true') return () => {};
  const safely = (name, fn) => fn().catch(error => console.error(JSON.stringify({
    event: 'background_job_failed',
    job: name,
    name: error.name,
    code: error.code,
    message: error.message,
    stack: error.stack
  })));
  const mail = setInterval(() => safely('mail', processMail), 10000),
    alerts = setInterval(() => safely('alerts', sendAlerts), 3600000);
  const initial = setTimeout(() => {
    safely('mail', processMail);
    safely('alerts', sendAlerts);
  }, 3000);
  return () => {
    clearInterval(mail);
    clearInterval(alerts);
    clearTimeout(initial);
    transport?.close();
  };
}
