# Truth Slayer Live — Bigg Boss Fan Arena

A responsive fan-community starter with an arena homepage, YouTube embed, independent fan voting, leaderboard, realtime chat, authentication and a protected admin area.

> This is an independent fan poll/community project. It is not affiliated with, endorsed by, or an official voting channel for Bigg Boss, its broadcaster, production company or rights holders. Use only authorized video embeds and properly licensed imagery.

## 1. Requirements
- Node.js 20 LTS or newer
- npm
- GitHub account
- Supabase free account
- Cloudflare account

## 2. Run locally
```bash
npm install
cp .env.example .env.local
npm run dev
```
Open the local URL printed by Vite. The interface works in demo mode without Supabase, but demo votes/chat are local-only and are not shared or persistent.

## 3. Configure Supabase
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/migrations/0001_initial_schema.sql`.
3. In Project Settings → API, copy the Project URL and publishable/anon key.
4. Put them in `.env.local`:
   ```
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
   ```
5. In Authentication → URL Configuration, set your local and deployed redirect URLs.
6. Enable email confirmation or configure the sign-in method you want.
7. Create your own account through `/register`.
8. Promote your account to admin using SQL Editor:
   ```sql
   insert into public.admin_roles(user_id, role)
   select id, 'admin' from auth.users where email = 'YOUR-EMAIL@example.com'
   on conflict (user_id) do update set role='admin';
   ```
9. Create a voting round:
   ```sql
   insert into public.vote_rounds(title,status,votes_per_user)
   values ('Opening fan poll','open',1);
   ```
10. Replace demo contestants in `public.contestants` with the actual contestant names and licensed image URLs.

## 4. Admin area
Sign in with the account promoted in `admin_roles`, then visit `/admin`.
The current admin UI supports publishing a live stream and adding contestants. Further moderation, episode, nomination and round management can be performed through the Supabase Table Editor/SQL Editor; extend the admin screens before opening the platform to a large public audience.

## 5. Voting behaviour
- Votes require a signed-in user.
- Vote limits are enforced in the `cast_fan_vote` PostgreSQL function.
- Browser clients cannot directly insert vote records.
- Voting requires an open `vote_rounds` record.
- Voting is independent fan participation, not official broadcaster voting.
- The included demo interface has local-only sample votes until Supabase is configured.

## 6. Live stream
Use a YouTube video ID, not a full URL, in the admin form. For example, for `https://www.youtube.com/watch?v=abc123`, the ID is `abc123`.
Only embed streams you own or are authorized to display. Some videos may disallow embedding.

## 7. Deploy to Cloudflare Pages
1. Push this repository to GitHub.
2. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
3. Select the repository.
4. Framework preset: Vite.
5. Build command: `npm run build`.
6. Build output directory: `dist`.
7. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under Settings → Environment variables.
8. Deploy.
9. Add the deployed URL to Supabase Authentication → URL Configuration and allowed redirect URLs.
10. Test sign-up, sign-in, chat, voting, stream display and admin restrictions.

## 8. Custom brand name
Set `VITE_BRAND_NAME` in `.env.local` and Cloudflare environment variables. The current placeholder is **Truth Slayer Live**. Update the title/description in `index.html` as well.

## 9. Free-tier caveats
Free plans have quotas, fair-use limits and provider terms. Supabase free projects may pause after inactivity; database, storage, egress and realtime quotas are finite. Cloudflare build and request quotas also apply. No provider guarantees unlimited traffic or permanent free service. Keep database backups and monitor usage.

## 10. Before public launch
- Add privacy policy, terms, community guidelines and contact details.
- Add CAPTCHA/anti-bot protection to registration and chat.
- Add moderation queue and rate limiting for chat.
- Add abuse-resistant voting controls and audit logs.
- Add database backups and a restore test.
- Test RLS policies with a non-admin account.
- Add proper image licensing and copyright takedown contact.
- Add analytics only with suitable privacy disclosure/consent.
- Review applicable Indian privacy, consumer and tax obligations if monetizing.
- Do not implement paid coins, gifts or cash prizes until legal, payment-provider and fraud controls are reviewed.

## 11. Current implementation status
Included: React/TypeScript app, responsive visual system, homepage/live player shell, contestant leaderboard, sign-up/sign-in, Supabase integration points, chat integration, secure vote RPC, schema/RLS migration, simple admin stream and contestant management, Cloudflare deployment guide.

Not yet included as complete production features: payment processing, virtual wallet, paid supporter gifts, full admin CRUD for all tables, advanced analytics dashboard, dedicated OBS overlay routes, comprehensive moderation tools, CAPTCHA, automated tests and production-grade rate limiting. These are deliberately not represented as finished functionality.
