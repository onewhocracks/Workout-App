import { DurableObject } from 'cloudflare:workers';
import { timingSafeEqual } from 'node:crypto';
import webPush from 'web-push';
import { reminderEvents, reminderMessage } from './schedule.mjs';

const MINUTE = 60_000;
const TOKEN = /^[a-f0-9]{64}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TYPES = ['rest', 'weights', 'cardio'];
const json = (data, status = 200) => Response.json(data, { status });

function validate(input) {
  const { subscription, plan, zone, logged, lead } = input ?? {};
  if (!Array.isArray(plan?.days) || plan.days.length !== 7 || !plan.days.every(type => TYPES.includes(type)) ||
      !TIME.test(plan.start) || !TIME.test(plan.end) || plan.start >= plan.end || !Number.isInteger(lead) || lead < 5 || lead > 120 ||
      !Array.isArray(logged) || logged.length > 20 || !logged.every(item => typeof item === 'string' && /^\d{4}-\d{2}-\d{2}:(cardio|weights)$/.test(item)) ||
      typeof zone !== 'string' || zone.length > 80) throw Error('Invalid schedule.');
  new Intl.DateTimeFormat('en', { timeZone: zone });
  if (typeof subscription?.endpoint !== 'string' || subscription.endpoint.length > 2048 ||
      !/^[\w-]{87}$/.test(subscription.keys?.p256dh) || !/^[\w-]{22}$/.test(subscription.keys?.auth)) throw Error('Invalid phone subscription.');
  const url = new URL(subscription.endpoint);
  const allowed = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'];
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !allowed.some(host => url.hostname === host || (host === 'web.push.apple.com' && url.hostname.endsWith('.' + host)))) throw Error('Unsupported push service.');
  return { subscription, plan: { days: plan.days, start: plan.start, end: plan.end }, zone, logged, lead };
}

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) throw Error('Missing request.');
  const decoder = new TextDecoder();
  let result = '', size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) { await reader.cancel(); throw Error('Request too large.'); }
    result += decoder.decode(value, { stream: true });
  }
  return JSON.parse(result + decoder.decode());
}

async function authorized(code, configured) {
  if (typeof code !== 'string' || code.length > 128 || !configured) return false;
  const hash = value => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  const [given, expected] = await Promise.all([hash(code), hash(configured)]);
  return timingSafeEqual(new Uint8Array(given), new Uint8Array(expected));
}

export default {
  async fetch(request, env) {
    const requestOrigin = request.headers.get('Origin');
    const path = new URL(request.url).pathname;
    if (request.method === 'GET' && path === '/health') return json({ configured: !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.ENROLLMENT_CODE) });
    if (requestOrigin !== env.APP_ORIGIN) return json({ error: 'Origin not allowed.' }, 403);
    const headers = { 'Access-Control-Allow-Origin': env.APP_ORIGIN, 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS', 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    let response;
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.ENROLLMENT_CODE) response = json({ error: 'The reminder service needs setup.' }, 503);
    else if (request.method === 'GET' && path === '/key') response = json({ key: env.VAPID_PUBLIC_KEY });
    else {
      const token = request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      if (!token || !TOKEN.test(token) || !(['/device', '/test'].includes(path))) response = json({ error: 'Invalid reminder request.' }, 400);
      else {
        try {
          response = await env.REMINDERS.get(env.REMINDERS.idFromName(token)).fetch(request);
        } catch (error) {
          console.error('Reminder storage request failed', error.name);
          response = json({ error: 'The reminder service is temporarily unavailable.' }, 503);
        }
      }
    }
    const responseHeaders = new Headers(response.headers);
    for (const [key, value] of Object.entries(headers)) responseHeaders.set(key, value);
    return new Response(response.body, { status: response.status, headers: responseHeaders });
  }
};

export class PhoneReminders extends DurableObject {
  async fetch(request) {
    const storage = this.ctx.storage;
    if (request.method === 'PUT' && new URL(request.url).pathname === '/device') {
      let data, next;
      try {
        data = await readBody(request);
        next = validate(data);
      } catch { return json({ error: 'Invalid schedule or push subscription.' }, 400); }
      const now = Date.now();
      // Keep write and alarm order consistent with other requests for this phone.
      return this.ctx.blockConcurrencyWhile(async () => {
        const prior = await storage.get('config');
        if (!prior && !await authorized(data.code, this.env.ENROLLMENT_CODE)) return json({ error: 'Enter the reminder setup code.' }, 401);
        next.enrolledAt = prior?.enrolledAt ?? now;
        next.sent = prior?.sent ?? [];
        next.lastTest = prior?.lastTest ?? 0;
        await storage.put('config', next);
        await this.reschedule(next, now);
        return json({ enabled: true });
      });
    }
    if (request.method === 'DELETE' && new URL(request.url).pathname === '/device') {
      await this.ctx.blockConcurrencyWhile(async () => { await storage.delete('config'); await storage.deleteAlarm(); });
      return json({ enabled: false });
    }
    if (request.method === 'POST' && new URL(request.url).pathname === '/test') {
      const prior = await this.ctx.blockConcurrencyWhile(async () => {
        const config = await storage.get('config');
        if (!config || Date.now() - config.lastTest < MINUTE) return config;
        await storage.put('config', { ...config, lastTest: Date.now() });
        return config;
      });
      if (!prior) return json({ error: 'Set up reminders again on this phone.' }, 404);
      if (Date.now() - prior.lastTest < MINUTE) return json({ error: 'Wait a minute before sending another test.' }, 429);
      try {
        const status = await this.push(prior, { title: 'Gym Companion reminders', body: 'Your phone can receive workout reminders.' }, 'test', 60);
        return status >= 200 && status < 300 ? json({ sent: true }) : json({ error: 'The phone’s push service did not accept the test.' }, 502);
      } catch (error) {
        console.error('Test push failed', error.name);
        return json({ error: 'Could not send a test notification.' }, 502);
      }
    }
    return json({ error: 'Unknown reminder request.' }, 405);
  }

  async reschedule(config, now) {
    const next = reminderEvents(config, now)[0];
    if (next) await this.ctx.storage.setAlarm(Math.max(now + 100, next.at));
    else await this.ctx.storage.deleteAlarm();
  }

  async push(config, message, tag, ttl) {
    const details = webPush.generateRequestDetails(config.subscription, JSON.stringify({ ...message, tag }), {
      vapidDetails: { subject: this.env.VAPID_SUBJECT, publicKey: this.env.VAPID_PUBLIC_KEY, privateKey: this.env.VAPID_PRIVATE_KEY },
      TTL: ttl, contentEncoding: 'aes128gcm', urgency: 'high', topic: tag.replace(/[^\w-]/g, '_')
    });
    const response = await fetch(details.endpoint, { method: details.method, headers: details.headers, body: details.body, redirect: 'manual', signal: AbortSignal.timeout(8000) });
    await response.body?.cancel();
    return response.status;
  }

  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const storage = this.ctx.storage;
      const config = await storage.get('config');
      if (!config) return;
      const now = Date.now();
      const due = reminderEvents(config, now).find(event => event.at <= now);
      if (due) {
        const status = await this.push(config, reminderMessage(due, now), due.id, Math.max(1, Math.min(300, Math.floor((due.closes - now) / 1000)))).catch(() => 503);
        if (status === 404 || status === 410) { await storage.delete('config'); return; }
        if (status === 429 || status >= 500) {
          // Retry briefly, then advance to the next scheduled reminder.
          await storage.setAlarm(now + MINUTE);
          return;
        }
        config.sent = [...config.sent.slice(-29), due.id];
        await storage.put('config', config);
      }
      await this.reschedule(config, Date.now());
    });
  }
}
