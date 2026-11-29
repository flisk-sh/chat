# Free no-card VPS, shell, bot-host, OSS programs and edge platforms (checked 2026-12-17)

Scope note: read-only research, about 35 tool calls (more than the usual budget because the scope was wide). All "checked" dates are 2026-12-17 unless stated. WebFetch summaries were produced by a small model, so quotes are the fetcher's, not verbatim page copies, unless marked. "Not stated" means the page fetched did not say it.

## 1. Free VPS / VM providers (Woiden/hax, EUserv, GratisVPS, VPSWala, forums, exe.dev, Segfault)

### Takeaway
No free VPS found gives a verified, always-on, no-card, indefinite server from an operator with a clear track record. Two candidates (VPSWala Starter, GratisVPS 1-year) say no card, but both are small or unproven operators with only their own marketing page as source. Woiden/hax is old (2022) evidence only, with a 24-hour-style or 7-day renewal model and discontinuations.

### Cited Findings
- VPSWala "Starter": 1 vCPU ARM64, 2 GB RAM, 500 MB NVMe, 10 GB bandwidth, "$0.00 Always Free", FAQ says "no expiry", no credit card; verification by .edu/.ac email, GitHub profile/portfolio, or company email/domain. Operator "VPSWala LLP", claims provider "since 2013". Terms on proxies/tunnels: not stated on the page (links to Terms, not read). 500 MB disk is tight for Bun plus cloudflared but possible. — [vpswala.org](https://vpswala.org/), checked 2026-12-17
- A search result describing VPSWala's own pages has inconsistent dates, so the "forever" claim should be checked live — [servernewshub.com roundup](https://servernewshub.com/free-vps-no-credit-card-2026/) (affiliate-style, low trust), checked 2026-12-17
- GratisVPS free plan: 2 vCPU, 2 GB RAM, 40 GB NVMe, 5 TB/month, KVM, root SSH, free for 1 year only, "deleted automatically when the term ends", no card/PayPal/phone, email only; no free renewal described (paid from $4.99/month). Banned: crypto mining, DDoS/scanning/brute force, bulk mail, illegal content, reselling. Tunnels/proxies: not stated (AUP linked, not read). Says online since 2013, funded by ads and spare capacity, no legal entity named. — [gratisvps.net](https://gratisvps.net/), checked 2026-12-17
- Woiden / hax.co.id: Telegram channel says Woiden "NAT VPS EU-1" was discontinued and replaced; CA-STORAGE location terminated 2022-11-06 and later replaced "due to creation issues"; HAX EU-6 to EU-10 terminated 2023-01-10 "due to inflation"; an EU-4 IPv6 outage reported. Post dates are 2022-2023; no 2026 post found. Renewal rules not on that channel. — [t.me/s/haxserver/124](https://t.me/s/haxserver/124), checked 2026-12-17
- Hax/Woiden renewal: a 2022 LowEndSpirit post complains the renewal window is seven days; Woiden is OpenVZ only (NAT IPv4 + IPv6), hax has OpenVZ or KVM. User report, 2022. — [LowEndSpirit discussion 4045](https://dev.lowendspirit.com/discussion/4045), via search snippet, checked 2026-12-17
- A Hax Telegram post describes hosting "your bot or script for 24 hours" (suggests short-lived free tier). — search snippet, [t.me/s/joinfastssh](https://t.me/s/joinfastssh?before=345), low confidence
- exe.dev: sells VMs ("private computer for your agents"), pay for CPU/RAM, root SSH, example reserved plan 2 vCPU / 4 GiB, 25 GB NVMe; no price list and no free tier on the landing page; only a "Try free with ChatGPT" button; card: not stated. — [exe.dev](https://exe.dev/), checked 2026-12-17
- Segfault.net (THC): the fetch failed (TLS error), so no facts. EUserv free VPS page: fetch timed out, no facts.
- A search roundup says a RackNerd/AdminBolt promotion offered free 3 vCPU / 4 GB / 60 GB / 7 TB VPS for 12 months, no card, called "a lottery" — [hostadvice free VPS list](https://hostadvice.com/vps/free-vps-no-credit-card/), search snippet only, affiliate site, unverified.
- Generic search roundups warn that Oracle and Google permanent free tiers require a card; "forever free no card" claims come from small sites. — [servernewshub.com](https://servernewshub.com/free-vps-no-credit-card-2026/), low trust.

### Inferences
- Of this group only VPSWala claims no expiry and no card, but with 500 MB disk, 10 GB traffic and verification by a profile or edu mail. Needs a live look at terms before use. Traffic 10 GB covers the 2-5 GB need.
- GratisVPS fits the resources but expires after 1 year with automatic deletion, so it is not "free every month" for a production connector.
- Woiden/hax is NAT-only and has a history of closures; poor fit for production.

### Gaps
- No official 2026 page for hax.co.id/Woiden rules (renewal clicks, forum-post rules, proxy bans); not found.
- EUserv free VPS, Segfault.net, tilde/pubnix servers, GratisVPS/VPSWala terms text, outage/scam reports for VPSWala and GratisVPS: not retrieved. FreeVPS-style forums: only the roundup above.

## 2. Shell accounts and always-on small hosts (Serv00/CT8, Alwaysdata, Google Cloud Shell, GitHub Codespaces and Actions)

### Takeaway
Serv00 is the best free fit on paper (512 MB, own software, 3 ports, unlimited transfer) but outbound-port and tunnel rules and reliability could not be verified. Alwaysdata free is 256 MB but its page does not confirm background services. GitHub Actions, Codespaces and Cloud Shell are explicitly unsuitable for an always-on production server.

### Cited Findings
- Serv00 free account: 512 MB RAM, 3 GB SSD, up to 15 processes, 3 TCP/UDP ports, "ability to run your own software", cron tasks, unlimited data transfer, daily backups kept 7 days, EU location, support via forum only. CPU: not stated. Operator: ADMIN.NET.PL S.C., Tarnow, Poland; hosting by hostUNO.com. Registration said to be "very simple and free", requirements not listed. — [serv00.com](https://serv00.com/), checked 2026-12-17
- Serv00 inactivity deletion, tunnel/proxy rules, outbound ports 443/7844: not stated on the page fetched; the search found nothing on Serv00 terms (only unrelated InfinityFree results). CT8: not checked.
- Alwaysdata free plan: 1 GB SSD, 256 MB RAM, 1/4 CPU "also for life", 0 EUR/month, described as for "personal needs"; background processes, outbound connections, traffic, card: not stated on the pricing page. Has a documented profile suspension page. — [alwaysdata.com/en/pricing](https://www.alwaysdata.com/en/pricing/), [help.alwaysdata.com suspension](https://help.alwaysdata.com/en/docs/admin-billing/profile/suspension/) (appeared in search, not read)
- Google Cloud Shell: 50 hours/week quota, sessions end after 12 h, non-interactive sessions end after 40 min, "intended for interactive use only", VM shuts down after 40 min inactivity, $HOME deleted after 120 days unused, coin mining and scanning prohibited. Billing account requirement: not stated. — [Cloud Shell limitations](https://docs.cloud.google.com/shell/docs/limitations), checked 2026-12-17
- GitHub Actions terms: cryptomining prohibited; "don't use Actions as a content delivery network or as part of a serverless application". Codespaces: no CDN use, no serverless apps, and not to "host any kind of production-facing application". Proxies not addressed. — [GitHub additional product terms](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features), checked 2026-12-17
- Codespaces free quota: 120 compute hours/month on GitHub Free (2-core uses 2x, so about 60 wall hours), 15 GB-month storage; no payment method needed to start, but usage is blocked once the quota is used up when no payment method is on file. — [GitHub billing docs](https://docs.github.com/en/billing/managing-billing-for-your-products/about-billing-for-github-codespaces), checked 2026-12-17

### Inferences
- Codespaces (about 60-120 hours of 730 in a month) and Cloud Shell (50 h/week of 168) cannot be always on, and GitHub terms forbid production hosting. Actions jobs have no persistent process and are barred for serverless use.
- Serv00's 3 allowed ports are probably inbound listening ports; whether outbound 7844 is open is unverified. cloudflared needs outbound only, so it may work, but test is needed (a read-only agent cannot).

### Gaps
- Serv00/CT8 outage, mass-deletion and ban reports (user reports) were not found by search; reliability unknown. Alwaysdata service/background process support unknown from the pricing page. tilde/pubnix: not covered.

## 3. Hyperscaler card rules, Student Pack, Discord-bot hosts

### Takeaway
Big clouds either require a card or give time-limited credits. The AWS free plan expires after 6 months. Student Pack cloud credits shrank in 2026. Discord-bot hosts' free terms were not found.

### Cited Findings
- AWS: Free plan gives up to $200 credits ($100 at signup + up to $100 for exploring services) over 6 months; account closes after 6 months or when credits run out; "30+ services always free within monthly limits"; card requirement not stated on the page. — [aws.amazon.com/free](https://aws.amazon.com/free/), checked 2026-12-17
- Google Cloud: card required for $300 / 90-day credit; always-free tier includes Cloud Run monthly limits. Azure: phone and card for $200 credit; App Service F1 60 CPU min/day. — [flaviocopes.com hosting free tiers](https://flaviocopes.com/hosting-free-tiers/), third-party, checked 2026-12-17
- Oracle and Alibaba: not checked (Oracle already rejected by reader).
- GitHub Student Pack: changelog (via search) says DigitalOcean left the pack, $200 credit offer ended after 2026-07-31, credits expired 2026-08-01; DigitalOcean's own student page still shows $100, conflict. Azure for Students "no card" is unverified; a March 2026 Microsoft Q&A thread reports a student was asked for card details. Verification lasts 2 years. — [education.github.com/pack](https://education.github.com/pack), [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/5774986/issues-activating-azure-for-students-benefit-via-g) (search snippets, not fetched)
- Discord bot hosts: HostMyBot free plan is on shared nodes under fair use, may suspend for abuse — [hostmybot.net](https://hostmybot.net); LemonHost terms list process management, no tunnel restrictions seen in excerpts — [lemonhost.me/terms](https://lemonhost.me/terms); Bot-hosting.net claims 24/7 free — [Discord listing](https://discord.com/servers/bot-hostingnet-247-free-host-for-discord-bots-884145104401608735). One host guide says artificially keeping a bot awake violates terms ([zap-hosting](https://zap-hosting.com/en/help/articles/host-discord-bot-24-7-free-paid-options)). Non-bot use clauses: not read.

### Inferences
- Student credits are time-limited (credits), so do not meet "free every month".
- Discord-host free tiers are usually bot-only with fair-use suspension, so a cloudflared tunnel serving connectors likely violates terms (not verified).

### Gaps
- Full terms for any Discord-bot host; Oracle/Alibaba rules; Azure and Google always-free card exceptions on official pages.

## 4. Open-source sponsorship programs (recurring free servers?)

### Takeaway
None found gives a recurring free server. Programs give time-limited credits or service upgrades, and DigitalOcean's was closed in October 2026. Fosshost is dead. OSU OSL gives VMs but only to established OSI-license projects.

### Cited Findings
- DigitalOcean ended its Open Source Credits Program (article dated 2026-10-05): no new applications, no renewals, existing credits honored; reported by maintainers' emails and a Node.js issue, no official blog post; a possible "version 2.0" was mentioned. DigitalOcean's own program page still advertised grants (conflict). — [It's FOSS](https://itsfoss.com/news/digitalocean-open-source-credits-end/), [digitalocean.com/open-source](https://digitalocean.com/open-source)
- Vercel Open Source Program: $3,600 platform credits over 12 months for selected projects (winter 2026 cohort). — [vercel.com/blog winter 2026 cohort](https://vercel.com/blog/vercel-open-source-program-winter-2026-cohort), search snippet
- Cloudflare Project Alexandria: recurring annual credits, higher Workers/Pages limits, R2, plan upgrade, Zero Trust; for non-profit-aligned OSS with recognized license; credits non-transferable, can be terminated. Program page returned 403 to fetch. — [blog.cloudflare.com](https://blog.cloudflare.com/expanding-our-support-for-oss-projects-with-project-alexandria/), via search summary
- OSU Open Source Lab: hosts OSI-licensed projects with open development model, 300+ projects (319 listed), VMs on OpenStack/Ganeti, application by form with reply in days to a week; specs and cost: not stated; needs "outgrown free hosting". — [osuosl.org/services/hosting](https://osuosl.org/services/hosting/)
- Fosshost: UK non-profit shut down December 2022 after mismanagement reports; The Radix Project started by former volunteers. — [iTechPost](https://www.itechpost.com/articles/115403/20221204/fosshost-fosshost-end-of-life-fosshost-ceo-fosshost-shutdown.htm)
- Fly.io: no card gives only a one-time $1 credit expiring in 7 days; the $5 monthly Free plan requires a card. Railway: 30-day trial verified via GitHub, then Free plan $1/month usage. Render: free services need no payment method, suspended on bandwidth cap. — [flaviocopes.com](https://flaviocopes.com/hosting-free-tiers/), third party
- Hetzner, Netlify, Fly, Railway OSS programs: not found.

### Inferences
- The project is a hosted-service connector, not likely an OSS project qualifying for OSU OSL; a private-company connector would not qualify.

### Gaps
- Hetzner/Fly/Railway/Netlify OSS program terms; Vultr OSS program (mentioned only in a forum answer).

## 5. Moving load off the server: Cloudflare features not counted in 100,000 daily Worker requests

### Takeaway
Cloudflare Snippets and Custom Error Responses are not on the Free plan, so they cannot help for free. Workers static assets are "free and unlimited", but POST handling on static assets is undocumented, so unverified. Pure Rules (Transform/Redirect/Origin/Cache) cannot return a static JSON body in anything I could verify.

### Cited Findings
- Workers Free plan: 100,000 requests/day (resets 00:00 UTC), error 1027 when exceeded (can fail open or closed), 50 subrequests, 10 ms CPU per request. — [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- Static assets: "Requests to static assets are free and unlimited"; requests that invoke the Worker are billed; `run_worker_first` always runs the Worker (billed, Free users get 429 when over limit); negative patterns (`!/`) keep serving assets without the Worker. POST handling and whether assets count toward the 100k: not stated. — [Static Assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- Snippets: not available on Free (Pro 25, Business 50, Enterprise 300); 5 ms max, 32 KB package; response generation and POST not stated. — [Snippets](https://developers.cloudflare.com/rules/snippets/)
- Custom Errors: not available on Free (Pro 25 rules, Business 50, Enterprise 300); can set custom status and replace body with inline response or fetched asset (e.g. JSON), page about 1.5 MB max; POST behavior not stated. — [Custom error responses](https://developers.cloudflare.com/rules/custom-error-responses/)
- Pages: Free 500 builds/month, 20,000 files, 25 MiB per file; Pages Functions count toward the Workers request quota; static request limits not addressed on that page. — [Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- Redirect and Transform rules pages gave no statement of Free quotas, POST behavior, or body responses (fetched pages did not cover it). — [Single redirects](https://developers.cloudflare.com/rules/url-forwarding/single-redirects/)
- A search found no Cloudflare statement that static-asset serving rejects POST; 405 for non-GET/HEAD seen only in user Worker code and in the vinext framework. — search, [vinext PR 2714](https://github.com/cloudflare/vinext/pull/2714)

### Inferences
- If POST to a static JSON file is answered by Cloudflare itself, 1.9M POSTs/month would cost no Worker requests, but this is unproven; it must be tested by someone able to deploy (read-only here). Static answers also cannot vary by request, which the connectors presumably need.
- 60,000/day is below the 100,000 limit only for the Worker alone, so the headroom is already 40%; a second Worker/account is the usual workaround but terms were not checked.

### Gaps
- Whether Cache Rules can cache POST (Cloudflare normally does not cache POST; not verified), whether Origin/Transform rules can synthesize a body: not found.

## 6. Other edge platforms' free plans vs 1.9 million POSTs a month

### Takeaway
Only Fastly Compute (10M requests/month) and EdgeOne Pages (unmetered, no card) clearly fit the request count. Vercel Hobby, Deno Deploy and AWS Lambda give about 1M requests/month, below 1.9M. Netlify's credit model works out to under 1.9M. Vercel Hobby is non-commercial only. Deno Deploy is being sunset.

### Cited Findings
- Fastly (free tier, aimed at prototyping): 10M Compute requests and 100M vCPU-ms per month; 100 GB bandwidth and 1M requests for Full Site Delivery. Card requirement and trial terms: not stated. — [fastly.com/pricing](https://www.fastly.com/pricing)
- EdgeOne Pages free plan: "Unmetered Edge Function Requests", $0 "No Credit Card"; no number for edge function requests or Pages bandwidth, fair-use limits not stated; operator is Tencent (not verified on page). — [edgeone.ai/pricing](https://edgeone.ai/pricing)
- Deno Deploy Free: 1M requests/month, 20 GiB egress, 10 h active CPU; page says "Deno Deploy will be sunset in April 2027"; card on the page: not stated, but a third-party review says a card must be linked to verify the organization and unlock the full free tier. — [deno.com/deploy/pricing](https://deno.com/deploy/pricing); [flaviocopes.com](https://flaviocopes.com/hosting-free-tiers/)
- Vercel Hobby: includes 1,000,000 CDN requests, 100 GB Fast Data Transfer, 1M function invocations, 4 h Active CPU, 360 GB-hrs memory per month. Terms: "only use the Services under a Hobby plan for your personal or non-commercial use"; Vercel may remove Hobby deployments without notice. Card: no (third party). — [Vercel pricing docs](https://vercel.com/docs/pricing) (updated 2026-12-16), [Vercel terms](https://vercel.com/legal/terms)
- Netlify Free: 300 credits (hard limit, no cost overrun); web requests 2 credits per 10k requests, bandwidth 20 credits per GB, compute 10 credits per GB-hour; no card (third party). — [netlify.com/pricing](https://www.netlify.com/pricing/), [flaviocopes.com](https://flaviocopes.com/hosting-free-tiers/)
- AWS Lambda: free tier "one million requests and 400,000 GB-seconds per month" (page does not say always-free, and AWS free plan expires after 6 months, see section 3). — [Lambda pricing](https://aws.amazon.com/lambda/pricing/)
- Bunny: no free tier stated for Edge Scripting/Magic Containers; 14-day trial "No credit card required", $1 monthly minimum. — [bunny.net/pricing](https://www.bunny.net/pricing/)
- Gcore: pricing page 404; no facts.

### Inferences
- Netlify arithmetic: 1.9M requests = 190 x 2 = 380 credits for requests alone, over the 300-credit cap (inference from the stated rates). Vercel/Deno/Lambda: 1.9M exceeds the 1M cap on each.
- Fastly and EdgeOne fit the request count on paper, but card rules (Fastly), fair use (EdgeOne), and need to run Bun-compatible code (both use their own runtimes, not a Linux binary) are open.

### Gaps
- Fastly card/identity requirement; EdgeOne fair-use and POST handling; Gcore and Bunny free allowances; Deno card rule on an official page; Lambda/AWS card at signup.
