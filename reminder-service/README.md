# Gym Companion phone reminders

The workout app stays on GitHub Pages. A separate Cloudflare Worker sends Web Push. The Worker uses one SQLite Durable Object and alarm per enrolled device, supported by Workers Free. It stores the device's push subscription, weekly schedule, time zone, alert timing and current-day completion flags. The workout history stays on the device.

## Deploy

1. Sign in to a Cloudflare Workers account with Wrangler. From this directory run `pnpm install --frozen-lockfile`, then `pnpm exec wrangler login`.
2. Generate one VAPID key pair with `pnpm run keys`. Keep the private key out of Git and logs. Save the keys as Worker secrets named `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`. Set `ENROLLMENT_CODE` to a long random code as another Worker secret. `wrangler secret put` accepts secret values via stdin or a hidden prompt.
3. Run `pnpm run deploy`. Verify that `/health` on the deployed URL reports `configured: true`.
4. Open Gym Companion on the phone. On iPhone, add it to the Home Screen and launch it from there. Go to **Today → Reminders**, enter the Worker HTTPS origin and enrollment code, tap **Enable phone reminders**, and allow notifications. Use **Send a test** to confirm delivery.

The default closing warning is 30 minutes before the end. For shorter windows, the warning is capped at half the window. The matching finished workout suppresses any pending reminders for that day once the phone syncs online. A different workout type does not count. Set the schedule and log completed workouts on the enrolled device. Select **Turn off** while online to delete the device's server record and cancel its alarms.
