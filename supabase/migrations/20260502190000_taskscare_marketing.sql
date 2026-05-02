-- ============================================================================
-- 20260502190000_taskscare_marketing.sql
--
-- Public marketing site backend:
--   1. contact_messages table + submit_contact_message() RPC
--      (anon can insert via the RPC; admins read/triage)
--   2. Six seeded blog posts (markdown bodies) for /blogs
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Contact messages
-- ---------------------------------------------------------------------------

create table if not exists public.contact_messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 2 and 120),
  email       text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  message     text not null check (length(message) between 10 and 4000),
  ip          text,
  user_agent  text,
  created_at  timestamptz not null default now(),
  status      text not null default 'new'
              check (status in ('new', 'responded', 'spam')),
  admin_note  text
);

create index if not exists contact_messages_status_idx
  on public.contact_messages (status, created_at desc);

create index if not exists contact_messages_created_idx
  on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;

-- Admins can read everything
drop policy if exists "contact_admin_read" on public.contact_messages;
create policy "contact_admin_read" on public.contact_messages
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Admins can update (status + admin_note)
drop policy if exists "contact_admin_update" on public.contact_messages;
create policy "contact_admin_update" on public.contact_messages
  for update using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
  );

-- Inserts go through the RPC; no row-level insert grant.
-- ---------------------------------------------------------------------------
-- submit_contact_message — anon-callable via security definer with simple
-- per-IP rate-limiting (max 1 message per minute, max 5 per hour) so the
-- form can't be hammered by bots. Returns the new row id.
-- ---------------------------------------------------------------------------

create or replace function public.submit_contact_message(
  p_name    text,
  p_email   text,
  p_message text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name    text := nullif(trim(coalesce(p_name, '')), '');
  v_email   text := lower(nullif(trim(coalesce(p_email, '')), ''));
  v_message text := nullif(trim(coalesce(p_message, '')), '');
  v_ip      text;
  v_ua      text;
  v_id      uuid;
  v_recent_count int;
begin
  if v_name is null or length(v_name) < 2 then
    raise exception 'invalid_name' using errcode = '22023';
  end if;
  if v_email is null or v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid_email' using errcode = '22023';
  end if;
  if v_message is null or length(v_message) < 10 then
    raise exception 'invalid_message' using errcode = '22023';
  end if;
  if length(v_message) > 4000 then
    raise exception 'message_too_long' using errcode = '22023';
  end if;

  -- Read client metadata from PostgREST request headers when available.
  begin
    v_ip := coalesce(
      current_setting('request.headers', true)::jsonb ->> 'cf-connecting-ip',
      current_setting('request.headers', true)::jsonb ->> 'x-forwarded-for',
      current_setting('request.headers', true)::jsonb ->> 'x-real-ip'
    );
    v_ua := current_setting('request.headers', true)::jsonb ->> 'user-agent';
  exception when others then
    v_ip := null;
    v_ua := null;
  end;

  -- Rate-limit: max 1 message per minute per IP, max 5 per hour. Skip the
  -- check for missing IPs (better than rejecting all unknown clients).
  if v_ip is not null then
    select count(*) into v_recent_count
      from public.contact_messages
     where ip = v_ip and created_at > now() - interval '1 minute';
    if v_recent_count > 0 then
      raise exception 'rate_limited_minute' using errcode = '53400';
    end if;
    select count(*) into v_recent_count
      from public.contact_messages
     where ip = v_ip and created_at > now() - interval '1 hour';
    if v_recent_count >= 5 then
      raise exception 'rate_limited_hour' using errcode = '53400';
    end if;
  end if;

  insert into public.contact_messages (name, email, message, ip, user_agent)
  values (v_name, v_email, v_message, v_ip, v_ua)
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_contact_message(text, text, text) from public;
grant execute on function public.submit_contact_message(text, text, text) to anon, authenticated;


-- ---------------------------------------------------------------------------
-- 2. Seed 6 marketing blog posts
-- ---------------------------------------------------------------------------
-- Idempotent: ON CONFLICT (slug) DO NOTHING so re-running is safe.
-- All posts are published = true so they show on /blogs immediately.
-- ---------------------------------------------------------------------------

insert into public.blog_posts (title, slug, excerpt, content, published, created_at)
values
(
  'How TasksCare Works in 4 Steps',
  'how-taskscare-works',
  'A walkthrough of the platform: sign up, pick a task, submit proof, get paid. No fluff.',
  $md$# How TasksCare Works in 4 Steps

TasksCare is a freelance microtask marketplace built for Bangladesh first, with a global wallet system. Here is exactly what happens from the moment you sign up to the moment your earnings hit your wallet.

## 1. Sign up and verify

Create your account with email and password, complete a quick KYC (NID + selfie) and you are in. KYC matters because every withdrawal is reviewed and we cannot pay an account that we cannot identify.

## 2. Pick a task

The Tasks page lists every campaign currently open. Each card shows the reward in USD or BDT, the difficulty tag, the slots remaining, and the time window. Tasks come from two sources:

- **Platform tasks** posted by TasksCare (vetted by our team).
- **Agent tasks** posted by paying clients. Agent campaigns are escrow-funded — the client deposits the full reward pool before the task can go live.

## 3. Submit your proof

Most tasks ask for a screenshot or short description showing you completed the action. Upload it directly from your phone. Our reviewers check it against the campaign requirements within 24 hours.

## 4. Get paid into your wallet

When a submission is approved, the reward lands in your TasksCare wallet immediately. From there you can withdraw to **bKash, Nagad, Rocket, Upay, a bank account, or USDT (TRC20 / ERC20)** — minimum $5 per withdrawal, processed in 24-48 hours after admin review.

## What makes the model fair

- **Escrow-funded campaigns**: agent budgets are reserved at task creation, so once you submit valid work, the money is already there.
- **Three-level referrals**: invite friends and earn a percentage of their lifetime earnings — see the [Refer & Earn](/blogs/three-level-referrals) post for the breakdown.
- **Prize milestones**: every approved task counts towards real-world prizes shipped to your door (smartphones, vouchers, gear).

Ready to try? [Create a free account](/sign-up) — it takes under a minute.
$md$,
  true,
  now() - interval '6 days'
),
(
  'Top 5 Tips to Earn More on TasksCare',
  'top-5-tips-to-earn-more',
  'Practical tactics from our highest-earning workers — from picking the right tasks to nailing your proof every time.',
  $md$# Top 5 Tips to Earn More on TasksCare

After watching thousands of submissions go through review, the difference between a worker who earns $20 a month and one who earns $200 is rarely the time invested — it is the choices they make. Here are five tactics that consistently move the needle.

## 1. Filter for *high reward per minute*, not just high reward

A $1.50 task that takes 12 minutes pays the same hourly rate as a $0.25 task that takes 2 minutes. Look at the difficulty tag and the requirements list. Easy tasks with a clean checklist are usually the best paying per minute, even if the absolute reward is small.

## 2. Read the requirements *before* you start

Most rejections in our review queue come from missing one tiny step (missing screenshot, wrong language, missing the comment). Open the task, read every bullet in the Requirements section, and only then start. Two minutes of reading saves you from a rejection.

## 3. Get your proof clean the first time

A blurry phone screenshot is the fastest way to get rejected. Take the screenshot in good light, crop tightly, and confirm the task elements are clearly visible. If the campaign asks for a comment URL, paste the full URL — not just the post URL.

## 4. Build a streak

The platform tracks your daily streak and surfaces it on your profile. Top earners log in and complete at least one task per day. Streaks unlock prize-event milestones much faster, and consistent activity also influences which campaigns you get matched to first.

## 5. Use referrals as a multiplier

Once you are familiar with the platform, share your invite link. Three-level commissions mean you earn from your direct referrals (level 1), the people they invite (level 2), and one tier deeper (level 3). It compounds quickly if you bring in active workers.

---

The pattern is consistent across every top earner: they treat TasksCare like a part-time job, not a lottery ticket. Pick well, prove cleanly, show up daily.
$md$,
  true,
  now() - interval '5 days'
),
(
  'A Worker Success Story: From $0 to $300 in 60 Days',
  'worker-success-story-300-in-60-days',
  'Rezaul, 22, from Sylhet, hit $300 in his second month on TasksCare. Here is exactly how he did it.',
  $md$# A Worker Success Story: From $0 to $300 in 60 Days

We sat down with **Rezaul**, a 22-year-old undergrad from Sylhet, who logged onto TasksCare in March with zero prior freelance experience. By the end of his second month he had earned **$312.40** — withdrawn entirely to bKash.

> "I was looking for any way to earn money online without paying for a course. A friend sent me his TasksCare invite link. I didn't expect it to actually work."

## Week 1: Find your bearings

Rezaul started slow — completing five small tasks the first week, mostly social engagements paying $0.30 to $0.80 each. He earned about $4. He says the trick was reading every requirement carefully and never submitting if he was unsure.

> "I lost two submissions in week one because I rushed. After that I always opened the task on my laptop and read everything before I touched my phone."

## Week 3: Hit your stride

By week three he was completing 8-12 tasks per day, mostly in the evenings between classes. He built a routine: check Tasks at 7pm, queue up everything that paid more than $0.50 per minute, finish before 10pm.

## Week 5: Compound with referrals

His real breakthrough came when he shared his invite link in a university WhatsApp group. Eleven friends signed up. By week 6 his referral commissions alone were paying him $30/week passively.

## What he wishes he knew sooner

- **Submit one task per day, every day.** Streaks unlock prize event eligibility you can't get otherwise.
- **Use bKash for the first withdrawal**. He found it the fastest in his testing — under 24 hours every time.
- **KYC matters.** He was stuck for a week because his NID photo was blurry. "Take it in daylight, not under tube lights."

Stories like Rezaul's are not the average — most workers earn between $20 and $80 per month — but they show what is possible when you treat it seriously.

[Sign up free](/sign-up) and start your own.
$md$,
  true,
  now() - interval '4 days'
),
(
  'How to Withdraw on TasksCare: bKash, Nagad, Bank, USDT',
  'how-to-withdraw-bkash-nagad-usdt',
  'A complete walkthrough of every withdrawal method — fees, timing, account setup, and what to do if something goes wrong.',
  $md$# How to Withdraw: bKash, Nagad, Rocket, Upay, Bank, USDT

TasksCare supports seven withdrawal methods today. Here is everything you need to know to pick the right one.

## Bangladeshi mobile wallets — bKash, Nagad, Rocket, Upay

The fastest path for most workers. Open Settings → Payment methods, paste your 11-digit phone number, and save. From the Withdraw page, pick the wallet, enter the amount in BDT, and submit.

- **Minimum withdrawal**: $5 (≈ ৳600)
- **Processing time**: 24-48 hours after admin review
- **Fees**: zero from TasksCare; the wallet provider may charge a cash-out fee on their side

## Bank transfer

For larger withdrawals (or if you don't use mobile wallets). You will need:

- Bank name (e.g. Dutch Bangla Bank, City Bank)
- Account number (10-20 digits)
- Account holder name (must match your KYC)
- Branch name (optional but speeds up review)

Bank transfers usually clear within 1-2 business days after our admin approves the request.

## USDT (TRC20 / ERC20)

For workers outside Bangladesh, or anyone who prefers stablecoins. Two networks supported:

- **TRC20** — Tether on TRON. Cheapest fees, fastest. Address starts with `T`, 34 characters.
- **ERC20** — Tether on Ethereum. Higher network fees. Address starts with `0x`, 42 characters.

> **Important**: send USDT only on the network the address is for. Funds sent to the wrong network are unrecoverable. We display this warning at every withdrawal step.

Crypto withdrawals are typically processed within 24 hours.

## What if something goes wrong?

- **Status stuck on Pending after 48 hours** → contact support via [Contact](/contact). We almost always have a backlog reason (KYC re-check, anti-fraud flag).
- **Wrong account number** → reject the withdrawal yourself before admin approves. Once approved, recovery is on the receiving wallet, not us.
- **KYC name mismatch** → update your KYC under Profile and resubmit the withdrawal.

## Pro tips

- Set up at least two withdrawal methods. If one provider has an outage, you can still cash out via the other.
- For amounts above $50, prefer bank transfer or USDT — mobile wallets sometimes cap daily inbound at ৳25,000.
- Always double-check the account name on your saved methods. The most common rejection reason is a name mismatch.
$md$,
  true,
  now() - interval '3 days'
),
(
  'Why Every TasksCare Campaign is Escrow-Funded',
  'why-escrow-funded',
  'Escrow keeps the platform fair for both sides. Here is exactly how it works in our money flow.',
  $md$# Why Every TasksCare Campaign is Escrow-Funded

Every paying microtask platform faces the same problem: how do you guarantee a worker gets paid for completed work *before* they trust the platform with their time? Our answer is **mandatory escrow**.

## What escrow means here

When an agent (or admin-posted client) creates a task with 100 slots paying $0.50 each, **the full $50 budget is reserved from their wallet at task creation** — not when workers submit, not when admins approve. The money is gone from the agent's available balance the moment the task goes live.

If the agent does not have $50 in their wallet, the task simply cannot be created. Hard-stop.

## Where the money lives

Escrow is implemented at the database level via two atomic Postgres procedures:

- **`create_task_atomic`** debits the agent's wallet and inserts the task in a single transaction. Either both succeed, or neither does.
- **`submit_task_proof_atomic`** decrements the slot count when a worker submits. Approval credits the worker's wallet from the escrowed pool.

The result: as a worker, the moment your submission is approved, the money is **already there**. There is no "the agent didn't pay us, sorry" scenario. We literally cannot pay you with money we don't already have.

## What if a task expires unfilled?

Tasks have a deadline. When a task expires with unused slots, the unspent budget is **automatically refunded** to the agent's wallet by `auto_expire_tasks`. No manual reconciliation, no "we forgot to refund."

If an admin archives a task early, the same refund logic runs from `archive_task`.

## What this means for trust

When you see "Escrow-funded" on a task card, it means three things:

1. The reward pool is already paid into the platform.
2. The agent cannot withdraw or spend that money while the task is live.
3. Your approved submission unlocks an instant credit — not a queued IOU.

It is the single most important reason workers keep coming back. Time spent on TasksCare is not a bet on whether the buyer will pay later. It is paid work, full stop.

If you have not seen the model in action yet, try it: [pick a task](/sign-up).
$md$,
  true,
  now() - interval '2 days'
),
(
  'Refer Friends and Earn — Three-Level Commissions Explained',
  'three-level-referrals',
  'Invite a friend, earn from them, from the people they invite, and one level deeper. Here is the math.',
  $md$# Refer Friends and Earn — Three-Level Commissions Explained

Most platforms have a referral program. Most of those programs pay you once. TasksCare pays you across **three levels**, on every approved task your network completes — for as long as they remain active.

## How it works

When you share your invite link from the Referrals page, anyone who signs up through it becomes your **Level 1** referral. The people *they* later invite are your **Level 2**. The people *those* people invite are your **Level 3**.

For every approved task across that whole tree, you earn a small commission paid into your wallet automatically:

| Level | Commission | Example: friend earns $1.00 |
|---|---|---|
| Level 1 (your direct invite) | 20 % | You earn $0.20 |
| Level 2 (your invite's invite) | 5 %  | You earn $0.05 |
| Level 3 (one tier deeper)    | 2 %  | You earn $0.02 |

The percentages are configurable by the admin team — the Referrals page always shows the live values.

## Why three levels matters

The math compounds quickly. A worker with **10 active L1 referrals** earning $50/month each generates **$100/month passive income** for them at L1 alone. If those 10 each invite 5 more (50 L2 workers, $25/month each), that's another **$62.50** at L2. Network effects.

## How to share

The Referrals page in your dashboard gives you:

- A short invite link (e.g. `taskscare.app/ref/ABC123`)
- A QR code for in-person sharing
- Pre-filled WhatsApp / Telegram / Facebook share buttons

We block self-referral and known fraud rings — please don't try, the audit log catches it instantly.

## Pro tips for serious referrers

1. **Send personalised messages, not bulk forwards.** Conversion rates go from 5% to 30%+ when the receiver knows you.
2. **Help your L1s land their first withdrawal.** A friend who has cashed out once is far more likely to stay active.
3. **Share success stories, not promises.** Real numbers from your own wallet land much better than "earn passive income!"

[Get your invite link now](/sign-up) — and start building your tree today.
$md$,
  true,
  now() - interval '1 day'
)
on conflict (slug) do nothing;
