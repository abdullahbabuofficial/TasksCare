# TasksCare Email Worker

Receives Cloudflare Email Routing messages for:

- `contacts@taskscare.com`
- `info@taskscare.com`

The Worker stores raw email and attachments in the private Supabase Storage bucket `mailbox-emails`, then inserts normalized rows into `mailbox_messages` and `mailbox_attachments`.

## Required Worker Secrets

Set these with Wrangler before deploying:

```bash
npx wrangler@latest secret put SUPABASE_URL --config cloudflare/email-worker/wrangler.jsonc
npx wrangler@latest secret put SUPABASE_SERVICE_ROLE_KEY --config cloudflare/email-worker/wrangler.jsonc
```

Optional forwarding copy:

```bash
npx wrangler@latest secret put MAILBOX_FORWARD_TO --config cloudflare/email-worker/wrangler.jsonc
```

## Deploy

```bash
npm run cf:email-worker:deploy
```

After deploy, open Cloudflare Email Routing for the verified `taskscare.com` zone and create two routing rules:

- Custom address `contacts` -> Send to Worker `taskscare-mailbox-email`
- Custom address `info` -> Send to Worker `taskscare-mailbox-email`
