# Free no-card container/PaaS platforms for one tiny always-on container (Bun + cloudflared), checked 2026-12-17

All pages below were fetched on 2026-12-17 (read only, nothing signed up). Where a fetch tool summarised a page, the quote is the summary's quote. "Not stated" means the official page fetched did not say. Third-party claims are labelled (third-party). Need: about 100 MB RAM, 0.1 vCPU, 2-5 GB egress a month, free every month, no card, no sleep or tolerates keep-awake, Docker or any binary, outbound 443 and 7844.

## Which platforms look usable for the need (no card, recurring free, container)?

### Takeaway
Only Railway Free is a credible fit: no card, a recurring $5 monthly credit, container services, and sleep is triggered by outbound inactivity, which a cloudflared tunnel (constant outbound traffic) would likely prevent. SnapDeploy free fails (sleeps, 100 h cap, tunnels explicitly banned). Back4app free is plausible but its sleep, limits and keep-awake behaviour are not stated. Koyeb, Northflank, Sevalla, Gigalixir, Fly, Hugging Face all need a card or a paid plan.

### Cited Findings (summary table)

| Platform | Card to sign up / deploy | Recurring free? | Sleep | RAM / CPU | Hours / traffic cap | Docker | Anti-tunnel / keep-awake rule | At the limit | Verdict |
|---|---|---|---|---|---|---|---|---|---|
| Railway Free | No card ("needs no credit card") | Yes, $5 usage a month, resets, no rollover | Sleeps after 5-10 min without OUTBOUND traffic; wakes on next request | up to 1 vCPU / 0.5 GB per service, 3 services, 1 project | cost-based: RAM $10/GB/month, CPU $20/vCPU/month, egress $0.05/GB | Container services; Docker image on Free not stated explicitly in pages read | Fair use bans "operating proxies or anonymization services"; tunnels and keep-alive pings not mentioned | Services stop until next billing cycle; volumes kept | Best candidate (see inferences) |
| SnapDeploy free | No card | Yes, 100 container-hours a month shared | Sleeps after about 15 min without incoming traffic; scripts, cron, monitors do not wake it | 512 MB / 0.25 vCPU, up to 4 containers | 100 h a month; traffic cap not stated | Yes, Docker image up to 2 GB | "Proxies, VPN panels, tunnels and remote shells of any kind" not allowed; containers stopped, account may be suspended | Not stated beyond stop/suspend for violations | Fails (100 h is about 14% of a month; tunnels banned) |
| Back4app Containers free | No card (official FAQ) | Reset at start of each month (third-party-reported via search summary of official text) | Not stated | 0.25 shared CPU, 256 MB RAM, 100 GB transfer | Container count and hours not stated | Yes, "Custom Docker containers" | Not checked / not stated | Search summary: Back4app notifies and blocks FREE containers when limits exceeded; not on the page I fetched | Unknown, worth a test |
| Koyeb | Card required, $29 hold | Free web service existed (512 MB, 0.1 vCPU, 2 GB SSD, 100 GB egress) | Not stated | 512 MB / 0.1 vCPU | 100 GB outbound free a month | Yes | Not stated | n/a | Ended for new users: Starter plan "will soon be removed" |
| Northflank Sandbox | "A valid payment method is required" | Yes, free, "Always on, no sleeping", 2 services | No sleep | "Limited" | not stated | Yes | not checked | n/a | Card needed; no |
| Fly.io | Card required: "All organizations (except Linked) require a credit card on file" | $1 starting credit no card, $5 monthly only after card | n/a | n/a | n/a | Yes | n/a | n/a | No |
| Sevalla | Card required (verify, no charge) | $20 credits for 1 month only | not stated | App hosting from $5 | n/a | Yes | n/a | n/a | No |
| Gigalixir | "A credit card is required at signup for all plans" | Free tier: 1 replica 0.5 GB | Scaled to zero if no deploy for 30 days | 0.5 GB | not stated | Elixir/Phoenix-focused; Docker not checked | not checked | n/a | No (card) |
| Hugging Face Spaces | Free personal accounts cannot create Docker Spaces | Static Spaces only free | Sleeps on free hardware | CPU Basic 2 vCPU / 16 GB (only if paid plan) | n/a | Docker needs PRO | Outbound only ports 80, 443, 8080; others blocked (so 7844 blocked) | n/a | No |
| Render free (known) | No card; suspends if no payment method and bandwidth used | 750 h per workspace | Sleeps after 15 min with no inbound | 512 MB / 0.1 vCPU (known) | 750 h; may suspend "uncommonly high" outbound traffic | Yes | Outbound 25/465/587 blocked | Suspended until next month | Sleeps; not always-on |

### Source detail per platform
- Railway: Free plan "$5 of resource usage each month, no credit card"; "$5 ... resets every billing cycle and does not roll over"; "A service sleeps after 5 to 10 minutes without outbound traffic and wakes on the next request"; "Sleep is triggered by outbound inactivity, not by missing inbound traffic"; "When the $5 runs out, your services stop until the next billing cycle or until you upgrade. Volumes and bucket files are kept." — [Railway free plan docs](https://docs.railway.com/pricing/free-plan), [Railway free trial docs](https://docs.railway.com/reference/pricing/free-trial), checked 2026-12-17.
- Railway limits: "1 project with up to 3 services, each up to 1 vCPU and 0.5 GB RAM", 1 volume 0.5 GB — [Railway free trial docs](https://docs.railway.com/reference/pricing/free-trial). Pricing page also lists no custom domains, 1 concurrent build, 1 replica — [Railway pricing](https://railway.com/pricing).
- Railway unit prices: RAM "$10 / GB / month", CPU "$20 / vCPU / month", egress "$0.05 / GB" — [Railway plans reference](https://docs.railway.com/reference/pricing/plans). Free plan page says Free is intended for small apps that can sleep when idle (same page).
- Railway restrictions on outbound ports/limited ports apply to the Limited Trial; the Free plan page lists none — [Railway free plan docs](https://docs.railway.com/pricing/free-plan). Full Trial needs GitHub verification (account age/activity) — same page.
- Railway fair use prohibits "operating proxies or anonymization services" and cryptocurrency mining; tunnels and keep-alive pings not mentioned; "ask us before deploying" for uncertain cases — [Railway fair use](https://railway.com/legal/fair-use).
- Catalog conflict: existing_host_catalog.json says Railway Free is "$1 of usage a month". The official pages now say $5 (checked 2026-12-17). Catalog needs updating.
- SnapDeploy: all numbers from [SnapDeploy free tier docs](https://snapdeploy.dev/docs/free-tier) and [SnapDeploy pricing](https://snapdeploy.dev/pricing). Outbound TCP ports 1 to 27017 except 3333 and 9000-9099, so 443 and 7844 both open. Custom domains and WebSockets need Always-On (paid, card).
- Back4app: [Back4app container pricing](https://back4app.com/pricing/container-as-a-service) says Free: 0.25 CPU shared, 256 MB RAM, 100 GB transfer, custom Docker containers, "no credit card required". Its other pricing URL (/pricing/containers) showed no free tier details. The remaining claims about blocking at the limit and monthly reset came from a search summary of Back4app pages, not read directly — [search result](https://back4app.com/pricing/container-as-a-service). Third-party: a 2026 roundup lists "1 container" — [flywp.com](https://flywp.com/blog/9769/best-free-docker-hosting-platforms) (not opened).
- Koyeb: free web service existed per [Koyeb pricing FAQ](https://www.koyeb.com/docs/faqs/pricing) (page updated 2026-05-27): "one free web Service", 512MB RAM, 0.1 vCPU, 2GB SSD, "We require a credit card to prevent fraud and abuse", $29 hold, 100GB free outbound. Then [Koyeb blog 2026-02-17](https://www.koyeb.com/blog/koyeb-is-joining-mistral-ai-to-build-the-future-of-ai-infrastructure): "The Starter plan will soon be removed and new users will instead need to subscribe to the Pro, Scale, or Enterprise plan"; "You'll need a valid payment method and must subscribe to one of our paid plans"; existing orgs unchanged. Koyeb pricing page also shows Pro $29/mo with $10 compute — [Koyeb pricing](https://www.koyeb.com/pricing).
- Northflank: [Northflank pricing](https://northflank.com/pricing): "A valid payment method is required to help prevent abuse"; "Always on, no sleeping"; 2 services, 2 jobs, 1 database. Catalog agrees (tried 2026-11-28).
- Fly.io: [Fly pricing docs](https://docs.fly.io/about/pricing): "$1 of credit with no credit card" then "$5 of usage every month once you add a card"; "All organizations (except for Linked Organizations) require a credit card on file"; plans discontinued October 2024 keep legacy allowances.
- Sevalla: [Sevalla pricing](https://sevalla.com/pricing/): "we require a card on file to verify your identity"; "$20 in credits valid for 1 month"; static sites free; app hosting from $5.
- Gigalixir: [Gigalixir pricing](https://gigalixir.com/pricing): "A credit card is required at signup for all plans"; 0.5 GB; scales to zero after 30 days of no deploy. Conflicting: a search summary claimed the pricing page says "no credit card required"; the page I fetched says the opposite — trust the fetched page.
- Hugging Face: [HF Spaces overview](https://huggingface.co/docs/hub/spaces-overview): "Gradio and Docker Spaces run on compute and require a paid plan to create"; "Static Spaces are free"; networking "standard HTTP and HTTPS ports (80 and 443) along with port 8080. Any requests going to other ports will be blocked"; free hardware sleeps. Consistent with the catalog (2026-11-13).
- Render: [Render free docs](https://render.com/docs/free): 750 hours per workspace, spins down after 15 minutes without inbound traffic, may suspend a service with "uncommonly high volume" of outbound traffic, blocks 25/465/587, suspends Free services if no payment method and bandwidth exhausted.

### Inferences
- Railway cost for the need, using the quoted unit prices: 0.1 vCPU about $2 a month if fully reserved, 0.1 GB RAM about $1 a month, 3 GB egress about $0.15, so about $3.2 or less. Billing is by the minute for resources while awake, so real usage should be lower. This fits inside $5. This arithmetic is mine, not Railway's.
- A cloudflared tunnel holds a persistent outbound connection and sends heartbeats, so by Railway's own rule ("outbound inactivity") the service should not sleep. Not tested; that outbound connection must count as "outbound traffic" in Railway's detector.
- Railway risk: its fair use bans "operating proxies or anonymization services". A tunnel to your own app is not clearly a proxy service, but this is a grey area; the policy suggests asking first.
- 7844: Railway Free docs list no port limits (limits apply only to Limited Trial), so 7844 should work; unverified in practice.
- Free "Full Trial" needs GitHub verification; the Free plan itself does not, per the docs.

### Gaps
- Docker image deploy on Railway Free: pages read did not say explicitly (the catalog says the API makes a service from a Docker image).
- Back4app: sleep, container count, hours, keep-awake rules and tunnel rules not stated on pages read.
- Rules against keep-awake pings or tunnels: only SnapDeploy (tunnels banned) and Railway (proxies banned) stated; others not stated or not checked.

## Platforms checked that have no recurring free container tier, or ended/limited free plans

### Takeaway
Many "free" offers are one-time credits, short trials, or card-gated. Glitch hosting is closed, Koyeb's free tier is closed to new users, Replit Starter is closed to new users, Deno Deploy is being sunset in April 2027.

### Cited Findings
- Glitch: announced 2025-05-22 that project hosting ends 2025-07-08; cannot host now (news and Glitch blog results, secondary summary) — [Glitch blog](https://blog.glitch.com/post/changes-are-coming-to-glitch/), [The Register](https://www.theregister.com/2025/05/23/glitch_app_hosting_gone). Pages not opened directly; from search summary.
- Replit: "As of November 2026, the Starter plan is no longer available to new builders"; Core has 3-day free trial — [Replit Starter plan docs](https://docs.replit.com/billing/plans/starter-plan.md). Always On was retired (Replit blog, search summary) — [Replit blog](https://blog.repl.it/hosting-changes). No always-on free.
- Deno Deploy: Free plan 1M requests, 20 GiB egress, 10 h active CPU, 150 GiB-hr memory, 10 apps; banner "Deno Deploy will be sunset in April 2027"; card and Docker not stated — [Deno pricing](https://deno.com/deploy/pricing). It is JS only, not a binary host. (Catalog says the same.)
- Hugging Face, Koyeb, Fly, Sevalla, Northflank, Gigalixir: see above (card or paid).
- Scalingo: 30-day free trial, "when you enter a card, we only verify the card" — [Scalingo pricing](https://scalingo.com/pricing). Trial, not recurring.
- Clever Cloud: "free credits to give Clever Cloud a try with no payment card required" — [Clever Cloud pricing](https://clever.cloud/pricing/). Trial credits, not recurring free; amounts not stated.
- Alwaysdata: free plan "for life": 1 GB SSD, 256 MB RAM, 1/4 CPU — [Alwaysdata pricing](https://www.alwaysdata.com/en/pricing/). Card, processes, outbound rules not stated on that page; not further checked (shared-hosting style; a persistent process plus tunnel is unconfirmed).
- Zeabur: Free plan $0, 1 own server, 0 domains; whether it runs services, card, sleep not stated on the pages fetched — [Zeabur pricing](https://zeabur.com/pricing), [docs](https://zeabur.com/docs/pricing).
- Leapcell: Hobby plan 2 GB egress a month, up to 3 vCPU / 4 GB per project, 20 projects; card, sleep, Docker not stated; a $1 card check is described in its FAQ for adding a card — [Leapcell pricing](https://leapcell.io/pricing). Third-party: free tier needs no card — [freetier.co](https://freetier.co/directory/products/leapcell). Serverless style, so likely not always-on (inference).
- Qovery Free: "no time limit, no credit card", but it does not include hosting: you bring "your own AWS, GCP, Azure or Scaleway account" and get 1,000 deployment minutes — [Qovery pricing](https://www.qovery.com/pricing). Not a free host.
- Okteto: Starter free, "a one-year license and no credit card needed", 5 users, 500 environments a month — [Okteto pricing](https://www.okteto.com/pricing.md). It is a Kubernetes dev-environment tool you run on your own cluster per the search summary; one-year license; not verified whether it hosts compute.
- Choreo / WSO2 Developer Platform (now Devant): search summary says free Developer plan, 5 components, $100 a month infra credit; "free forever" wording only from third-party xpay.sh snapshot; not verified on an official page (my fetch of wso2.com/devant/pricing redirected to choreolabs.com/devant/pricing and I did not follow) — [search result](https://wso2.com/br/choreo/pricing).
- Val Town: Free: 1 min wall clock per run, 15 min cron, 100,000 runs a day; card not stated; not a container host — [Val Town pricing](https://www.val.town/pricing).
- Wasmer Edge: Hobby "Free hosting for personal, noncommercial projects", 150 GB bandwidth, 6 active CPU hours, 1M requests a month; card not stated; no Docker/binary mention; WASM runtime — [Wasmer pricing](https://wasmer.io/pricing). 6 active CPU hours rules out an always-on process (inference).
- Genezio: custom Enterprise, sales-assisted, no free plan found — [Genezio pricing](https://www.genezio.com/pricing).
- PythonAnywhere Beginner: "Always-on tasks: No"; outbound "Specific sites via HTTP(S) only"; 100 seconds CPU a day — [PythonAnywhere pricing](https://www.pythonanywhere.com/pricing/). Fails (no tunnel, no 7844).
- Google Cloud Run: free tier per month, per billing account: instance-based 240,000 vCPU-seconds and 450,000 GiB-seconds; request-based 180,000 vCPU-s, 360,000 GiB-s, 2M requests; egress only 1 GiB free in North America — [Cloud Run pricing](https://cloud.google.com/run/pricing). Page does not state card/billing account rule (a billing account is implied; Google generally needs a card, from my knowledge, not sourced here).
- AWS Free plan: $100 credits plus up to $100 more; "The account closes on its own 6 months after you open it or when your credits run out"; card requirement not stated on the page fetched — [AWS Free](https://aws.amazon.com/free/). Not recurring.
- Azure: 12-month free services for new customers; card not stated on page fetched — [Azure free services](https://azure.microsoft.com/en-us/pricing/free-services/). Not recurring for compute.
- IBM Code Engine: page says "a free tier"; amounts and card not stated — [IBM Code Engine pricing](https://www.ibm.com/products/code-engine/pricing). Not resolved.
- Red Hat OpenShift Developer Sandbox: "30-day trial experience"; card not stated — [Developer Sandbox](https://developers.redhat.com/developer-sandbox). Trial only (my fetch summary said nothing on renewal).
- Claw Cloud Run: official pages returned HTTP 403 to my fetch (docs.claw.cloud). Third-party only: sign-up credit around $5 a month for GitHub accounts older than 180 days, no card — [agentdeals.dev](https://agentdeals.dev/vendor/claw-cloud), [LowEndTalk thread](https://lowendtalk.com/discussion/comment/4417039). Unconfirmed.

### Inferences
- Only Railway, SnapDeploy, Back4app, Render (and possibly Claw Cloud, Leapcell) have a recurring no-card container free tier in Dec 2026; of these only Railway can avoid sleep through outbound traffic.
- Ended or closed: Glitch hosting (2025); Koyeb free for new users (2026-02 announcement; note its FAQ page dated 2026-05-27 still describes the free instance and a card hold, so the two Koyeb sources are inconsistent about whether the free tier still exists for new users); Replit Starter for new users (Nov 2026); Deno Deploy classic sunset April 2027 (the notice says the whole product, not only free).

### Gaps
- Cyclic: not researched (my memory says it shut down in 2024; unsourced here).
- Wasmer, Okteto, Choreo, Claw Cloud, Back4app limits and IBM/GCP/Azure/AWS card rules rely on search summaries or pages without the card answer.
- Not checked: Clever Cloud trial credit amounts, Alwaysdata process and outbound rules, Zeabur free-plan page, Leapcell Docker/sleep.
- Nothing tested live; no sign-ups made.

## Suggested next step
Test Railway Free by hand (user action): deploy a Bun + cloudflared container, watch whether the sleep timer fires with the tunnel connected, watch usage against $5 over several days, and ask Railway support whether a tunnel to your own service is allowed under fair use. Back4app free is the second thing to try.
