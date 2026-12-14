# Issues for businesses that aren't Junior Jobs

An audit of the Hub and its tools (sign up, log in, business setup, website sign-ins, Support AI, Tutorial AI, Visitor Pulse AI and the Refining AI managers), looking for anything that only works for Junior Jobs or breaks on other kinds of websites.

Every item below is a real problem found in the code, not a guess. Status:
- **Fixed now**: fixed in this update (0.9.52).
- **Fixed before**: fixed in 0.9.48 to 0.9.51 after the Monee test, and still holds.
- **Not fixed**: left for later, with the reason.

## 1. Creating an account and logging in

1. Signing up on a computer that already has someone else's Hub kept the old business, its trials, pinned widgets and its tools' saved sign-ins (breaks the "each business only knows its own info" rule). **Fixed now**: it warns first, then starts completely fresh.
2. No way back in after forgetting the password, except deleting everything. **Fixed now**: "Forgot password?" sets a new one for this computer's account.
3. The Hub account is only saved on one computer, so it can't be used on a second PC. **Not fixed**: needs real online accounts (a bigger job, its own project).
4. The password check is a simple stand-in, not real security. **Not fixed**: same reason as 3.

## 2. Business setup: reading the website

5. Websites built with JavaScript (Lovable, Bolt, React, Wix) were read a second after loading, often before any words appeared, so they looked empty. **Fixed now**: waits until real words show.
6. A slow page (adverts, chat scripts) that never finished loading made the whole read fail. **Fixed now**: keeps what's already on screen.
7. The "Edit with Lovable" badge, "Made with Wix" bars and Framer/Webflow badges were read as the business's brand colours and logo. **Fixed now**: taken out before reading.
8. Cookie banners covered the page and their buttons' colours counted as brand colours. **Fixed now** (a bakery's "Our cookies" section is kept; only floating banners go).
9. Chat bubbles (Intercom, HubSpot, Tawk, our own Support AI) were read as part of the design. **Fixed now**.
10. Business name came out as "Home" for titles like "Home | Acme Homes". **Fixed now**: picks the real name.
11. Builder starter titles ("Lovable App", "Vite + React + TS", "React App") became the business name. **Fixed now**: uses the web address instead ("Monee").
12. Builder starter descriptions ("Lovable Generated Project") became "What does your business do". **Fixed now**: ignored.
13. A slogan title ("Build your dream home - Smith Builders") gave the slogan as the name. **Fixed now**: prefers the part that matches the web address.
14. Builder default icons (Lovable, Webflow, Wix, Squarespace, WordPress, Vite) could be picked as the logo. **Fixed now**: skipped.
15. Parked or for-sale domains were "read" as the business. **Fixed now**: says so plainly.
16. Host error pages ("404 Not Found", "Application error", "There isn't a GitHub Pages site here") were read as the business. **Fixed now**.
17. Cloudflare "Just a moment / verify you are human" pages were read as the business. **Fixed now**: says the site has a robot check and lets them skip.
18. Shopify "Enter store using password", Squarespace/Wix "This site is private" and "maintenance mode" pages weren't treated as locked. **Fixed now**: treated like a sign-in wall (colours come from the logo).
19. Lovable/Vercel/Netlify and other platform sign-in pages were read as the business's brand. **Fixed before** (0.9.48, 0.9.50).
20. Every failure showed "We couldn't open that website". **Fixed now**: says whether the address doesn't exist, timed out, has a certificate problem, or there's no internet.
21. Pasted addresses with spaces, angle brackets or capitals, or with only a "?" part, were refused. **Fixed now**.
22. Addresses with non-English letters (é, ü) were refused. **Fixed now**.
23. The reader followed links that act or don't help (log out, cart, checkout, wp-admin, tag and date archives, search). **Fixed now**: skipped.
24. Sites that use #/ page addresses (hash routing) were read as just one page. **Fixed now**.
25. "Change" after reading a website kept the old site's name, about text, industry, state and logo. **Fixed now**: clears what the old site filled in (your own answers stay).
26. The "Where are you based?" step only had Australian states. **Fixed now**: "Outside Australia" option.
27. An HEIC or broken logo image was saved anyway and showed as a broken picture. **Fixed now**: asks for a PNG or JPG.
28. Very large logo files (over 15 MB) froze the screen. **Fixed now**: asks for a smaller one.
29. Logos didn't fit the round and square spots, or vanished on dark backgrounds. **Fixed before** (0.9.48).
30. A business behind a sign-in got no colours. **Fixed before**: colours come from the logo (0.9.48, 0.9.50).
31. Whether the website was behind a sign-in wasn't saved, so later tools couldn't tell. **Fixed now**.
32. Settings → "Read again" lost the "behind a sign-in" fact and showed a vague error. **Fixed now**.
33. ABN and state are only looked for in Australian formats. **Not fixed**: harmless for others (they're just left blank).
34. The reader reads up to 10 pages; very big sites only get part of their info. **Not fixed**: on purpose, to keep it under a minute. The owner can add more pages in Support AI → Knowledge.

## 3. Shared tool setup: finding user types and signing in

35. Sites with one kind of user were shown 3 made-up types. **Fixed before** (0.9.49, 0.9.50).
36. No way back to change a wrong email. **Fixed before** (0.9.49, 0.9.50).
37. The site's own "finish setting up your account" screens stopped the setup. **Fixed before** (0.9.49).
38. Sites that sign in with an emailed link ("Check your email for a magic link", used by many Lovable/Supabase apps) got stuck. **Fixed now**: asks the owner to paste the link from the email.
39. Sign-in with a phone number (text message code) wasn't recognised. **Fixed now**.
40. Sign-in with a username (not an email) was blocked because the box only took emails. **Fixed now**.
41. The code screen always said "we emailed a code", even for text messages and authenticator apps. **Fixed now**.
42. Sign-in pages that open on the "Sign up" tab could have filled in the sign-up form. **Fixed now**: switches to the Sign in tab first, so no new account is made by mistake.
43. "Stay signed in?" (Microsoft) and "Save a passkey" / "Remember this device" screens stopped the setup. **Fixed now**: answered automatically.
44. A signed-in app with an "Account" link was never counted as signed in. **Fixed now**.
45. Apps that move to app.yoursite.com after signing in (from www.yoursite.com) were never counted as signed in, and none of their pages were read. **Fixed now**.
46. Web apps where the sign-in form at "/" turns into the app at the same address were never counted as signed in. **Fixed now**.
47. Signed-in pages at /account or /welcome were treated as sign-in pages. **Fixed now** (when the page clearly has content and no sign-in boxes).
48. "Login / Register", "Client login", "Members area", "Sign in to your account" buttons weren't found. **Fixed now**.
49. Many common sign-in addresses weren't tried (/auth, /my-account, /user/login, /users/sign_in, /wp-login.php, /dashboard, /app). **Fixed now**.
50. A web app whose signed-in home is "/" had that page thrown away as "public", so it said "couldn't see any pages". **Fixed now**.
51. Two different apps on lovable.app (or vercel.app, netlify.app...) could be treated as the same site. **Fixed now**.
52. Wording for one-type sites read "Looking at every page Everyone see", "Signed in as Everyone", "Skip Everyone", "everyone@example.com". **Fixed now**.
53. "a Admin", "a Owner" style wording. **Fixed now** ("an Admin").
54. "1 of 1" counter shown when there's only one type. **Fixed now**: hidden.
55. Support AI was told the site's user type is "Everyone". **Fixed now**: one-type sites send none.
56. Support AI knowledge said "What a signed-in Everyone sees". **Fixed now**.
57. Old "what signed-in users see" knowledge stayed after a type was removed or renamed. **Fixed now**: removed.
58. Google-only sign-in: Google often blocks sign-in inside apps like the Hub ("This browser or app may not be secure"). **Not fixed**: Google's rule. The Hub tells the owner to finish in the window; a test account with email sign-in works best.
59. Robot checks (captcha) on the sign-in page need a person. **Not fixed on purpose**: the Hub opens the window for the owner.
60. Sites that ask for payment details to finish setting up an account. **Not fixed on purpose**: the owner does that part (we never pay).

## 4. Support AI (chatbot)

61. Any business whose name contains "Junior Jobs" (e.g. "Junior Jobs Cleaning") would have been given Junior Jobs' own pre-loaded knowledge. **Fixed now in the app**: only the real juniorjobs.au gets it. The online service has the same check written, ready to switch on (see "Needs you" below).
62. The AI could only look up juniorjobs.au as a business's own website; other businesses' sites weren't used. **Fixed now (online service)**: uses where each business's chat bubble runs.
63. The AI was told to use "Australian English" and "call 000" for every business. **Fixed now (online service)**: Australian by default, but follows the business's country; emergency wording is general.
64. AI rules used Junior Jobs examples (posters, parents checking who their child works for). **Fixed now (online service)**: general examples.
65. Knowledge → Website couldn't read JavaScript websites (Lovable, Wix, React): "no readable text". **Fixed now**: the desktop app reads it in a real browser.
66. Knowledge → Website could be pointed at private network addresses on the server. **Fixed now (online service)**.
67. Install steps only covered WordPress, Wix/Squarespace and Shopify. **Fixed now**: also Lovable/Bolt/Base44/Replit, Webflow, Framer, Bubble, GoDaddy/Weebly/Square/Carrd, and Google Sites (which can't take it), with plan limits noted, and the business's own builder shown first.
68. Free Q&A list: few or repeated questions on sites with little text. **Fixed before** (0.9.51). Not re-tested in this update.
69. Q&A manager could write "set by the You" when the info says "You set the price". **Fixed now**.

## 5. Tutorial AI

70. On apps where everyone's home is "/" and the site doesn't tell the script who's signed in, "first time they sign in" tours never started. **Fixed now**: notices a sign-in from Supabase (Lovable), Firebase, Auth0 or Cognito, or a Log out button.
71. Install steps limited to 4 builders. **Fixed now** (same as 67).
72. Tours for a type nobody can tell apart by address (no data-type, same pages) start for everyone. **Not fixed**: needs the site to say who's signed in (the one optional line on the Install page).

## 6. Visitor Pulse AI

73. The pop-up's logo was read from the live front page, so a site behind Lovable's sign-in showed Lovable's logo. **Fixed now**: uses the owner's logo for sites behind a sign-in.
74. The website "Become a..." button reader could read a platform's sign-in page. **Fixed now**.
75. A shop whose user type is "Customer" or "Client" got "Post a job" and "Sign up as a Customer and post your first job". **Fixed now**: those job choices only appear on job sites.
76. Sites with nothing readable (behind a sign-in) got choices like "See prices" that led nowhere. **Fixed now**: "Create an account", "I already have an account", "Just looking".
77. Choices that promised a page ("Here's our menu") when no such page was found. **Fixed now**: points them to the team instead.
78. "Front page only" missed language home pages (/en, /en-au). **Fixed now**.
79. Web apps that change page without reloading never showed the pop-up after moving to the home page, and didn't count "arrived" visits. **Fixed now**.
80. Pop-up colours, fonts and logo band from the site. **Fixed before** (Visitor Pulse v3-v4).

## 7. Refining AI managers

81. All managers are free (no AI), per business. Checked: no Junior Jobs facts are built in; they only use each business's own info. No changes needed apart from 69.

## Needs you

- **Online services**: the Support AI, Tutorial AI and Visitor Pulse online functions changed (items 61 to 64, 66, and the new pop-up and tour script versions). They go live when the functions are redeployed in Supabase.
- **jsDelivr refresh**: after release, refresh the tutorial-ai.js and visitor-pulse.js copies on jsDelivr so existing sites get the new scripts.
