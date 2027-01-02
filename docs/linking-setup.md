# Linking social accounts and Canva: what to set up

The Hub links accounts through one Supabase function called `social`. Each platform's app secrets live only as
Supabase secrets, never in this repo. Until a platform is set up, the Hub shows "Post it yourself" for it.

Linking opens in the person's own web browser (Google refuses sign-ins inside an app's window). It works the same on
every team member's computer: each person links their own accounts, and the links stay on their own computer.

Redirect address to register in every app (except Meta and Canva): `http://127.0.0.1:53682/callback`

## 0. Deploy the `social` function (needed for everything below)
1. supabase.com/dashboard → your project → **Edge Functions** → **Deploy a new function** → **Via editor**.
2. Name it `social`. Paste the whole of `supabase/functions/social/index.ts`.
3. Turn **Verify JWT** OFF. Deploy.
4. Secrets go in **Edge Functions → Secrets**. After adding secrets, nothing else needs redeploying.

## 1. Canva (works for your own Canva straight away)
1. canva.com/developers → **Your integrations** → **Create an integration** → Public (turn on two-step sign-in if asked).
2. Scopes: profile read; design meta read; design content read and write; asset read and write.
3. Authentication → add this redirect address (Canva doesn't approve local ones, so the `social` function passes people on):
   `https://jclxybujlsmbaevxpdim.supabase.co/functions/v1/social/callback`
4. Copy the Client ID and generate a Client secret → Supabase secrets `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET`.
5. Other businesses can link once Canva approves the integration (Submit for review).

## 2. Facebook and Instagram (works for your own Pages straight away)
1. developers.facebook.com → **My Apps** → **Create app** → Business type.
2. Add **Facebook Login for Business**. Valid redirect: `https://www.facebook.com/connect/login_success.html`.
3. App settings → Basic → copy App ID and App secret → `META_APP_ID`, `META_APP_SECRET`.
4. In Development mode it works for you (an app admin) and your own Pages and linked Instagram business account.
5. For other businesses: business verification + App Review for pages_manage_posts, instagram_content_publish.

## 3. X (Twitter): small pay-per-use cost
1. developer.x.com → create a Project and App → User authentication: OAuth 2.0, Native app, read and write.
2. Callback: the redirect address above. Copy Client ID and secret → `X_CLIENT_ID`, `X_CLIENT_SECRET`.
3. X now charges per post through API credits: add a small amount of credit in the developer console.

## 4. YouTube and Google Business Profile (one Google Cloud app)
1. console.cloud.google.com → new project → enable **YouTube Data API v3** and the **Business Profile** APIs.
2. OAuth consent screen: External. Then press **Publish app** ("In production"): while it's in Testing, every link stops
   working after 7 days. Until Google verifies the app, people see a warning first: Advanced → go on. Up to 100 people.
3. Credentials → OAuth client ID → **Desktop app** → `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
4. YouTube then works at once, for you and your team. Uploads are public (Google dropped the private-only rule on 2 Nov 2026).
5. Business Profile needs Google to approve API access (request form, profile must be 60+ days old).

## 5. TikTok
1. developers.tiktok.com → create an app → add **Login Kit** and **Content Posting API**.
2. Redirect: the address above. `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`.
3. Until TikTok audits the app, posts can only be private.

## 6. Reddit (slowest)
Reddit no longer gives out API keys on its own: apps need approval under its Responsible Builder Policy.
Apply at reddit.com/prefs/apps (installed app, redirect above), then set `REDDIT_CLIENT_ID` once approved.
