# Vercel costs: runnertoolkit.com (project `fun-run`)

Billing cycle **Dec 5 2026 – Jan 5 2027**, read **Dec 18 2026** from Vercel's billing API, which has the same numbers as the dashboard's Usage page:
`npx vercel billing usage`, `--group-by project`, `--breakdown daily`. Route, user-agent and cache figures come from Vercel Observability (`npx vercel metrics`) for production, Dec 5 08:00 UTC – Dec 18 18:00 UTC.
To refresh the daily table, run `node scripts/vercel/cost-report.mjs 2026-12-05`.

## The bill in one paragraph

The team is on Pro: $20/month for the license, plus a **$20 monthly usage credit**. By Dec 18 the team had used **$16.36** of that credit, which puts it on pace for about $37 this cycle, so roughly $17 of overage.
**runnertoolkit.com is only $3.06 (19%) of that usage.** Most of the rest is build minutes for two other projects in the same team:

| Project | Usage Dec 5–18 | Main line item |
|---|---:|---|
| sideline-vegas-props | **$10.56** | 2,870 build CPU minutes ($9.76), 65 of the team's last 100 deployments |
| **fun-run (runnertoolkit.com)** | **$3.06** | ISR writes, build minutes, page renders |
| fantasy-hq-board | $2.49 | 738 build CPU minutes |
| dignitychronicle, alphadog, others | < $0.01 each | |

The goal covers runnertoolkit.com, so sideline-vegas-props was not changed. Its build minutes are the biggest single lever on the team bill (see "Left for Jon").

## fun-run by line item (Dec 5–18)

| Line item | Usage | Cost | Share |
|---|---:|---:|---:|
| ISR writes | 247,670 write units | $0.99 | 32% |
| Build CPU minutes | 252 min | $0.87 | 28% |
| Fast Origin Transfer (CDN ↔ functions) | 4.5 GB | $0.27 | 9% |
| Fluid active CPU | 2.07 h | $0.26 | 8% |
| Observability events | 216.8K billed (+419K included) | $0.26 | 8% |
| ISR reads | 285K | $0.11 | 4% |
| Fluid provisioned memory | 9.96 GB-h | $0.11 | 4% |
| Function invocations | 102K | $0.06 | 2% |
| Deployment + function storage | 19.3 GB | $0.06 | 2% |
| CDN requests (edge requests) | 401K included (flat-rate CDN) + 14.2K billed | $0.03 | 1% |
| Fast Data Transfer (to visitors) | 4.79 GB included + 0.16 GB billed | $0.02 | 1% |
| Image optimization | not used | $0 | 0% |
| Crons (`/api/cron/daily`, `/api/cron/music`) | 29 runs, 45 s CPU, 0.21 GB-h | ≈ $0 | 0% |
| **Total** | | **$3.06** | |

Edge requests and data transfer to visitors are almost all inside the flat-rate CDN allowance. The bill comes from **work behind the CDN**: rendering pages (function CPU, memory, invocations, origin transfer), storing what was rendered (ISR writes), and building deployments.

## Where it goes: routes

| Route | ISR write units | Renders (function invocations) | CPU | Origin transfer |
|---|---:|---:|---:|---:|
| /shoes/compare/[pair] | 87,103 | 31,206 | 25 min | 815 MB |
| /music/artist/[artist] | 33,469 | 17,532 | 31 min | 359 MB |
| /rundown/[slug] | 27,641 | 10,485 | 10 min | 290 MB |
| /api/music/library | 24,390 | (few) | 1 min | 145 MB |
| /shoes/best/[slug] | 21,734 | 8,034 | 8 min | 226 MB |
| /shoes/[id] | 16,065 | 10,676 | 12 min | 191 MB |
| /fuel/compare/[pair] | 8,580 | 3,974 | 3 min | 75 MB |
| /music/bpm/[bpm] | 6,511 | 1,374 | 3 min | 79 MB |
| /fuel/gels/[item_key] | 5,209 | 2,737 | 2 min | 56 MB |
| /shoes (dynamic: reads filters from the URL) | – | 7,165 | 5 min | 118 MB |

The cached compare pages were rendered about 11 times each in 13 days: 27,100 cache misses across 2,500 distinct URLs, even though they revalidate weekly. Something besides the revalidate window was throwing the cache away (next section).

## Where it goes: user agents

CDN requests (all included in the flat rate) and **cache misses**, which are the requests that render a page and write it to ISR. They are the ones that cost money.

| Agent | Category | Requests | Cache misses | Decision |
|---|---|---:|---:|---|
| Unnamed agents: people, the proxy headless bot, unknown scrapers | – | 198,151 | 43,163 | keep (the Tencent rule already denies AS132203) |
| **OAI-SearchBot** | AI search | 63,628 | 19,039 | **keep**: ChatGPT sends real visitors |
| Bingbot | search | 24,134 | 12,932 | keep |
| Meta-WebIndexer | Meta AI search | 15,970 | 10,069 | keep (search indexer) |
| Semrush SiteAuditBot | SEO audit | 17,099 | 6,139 | keep: this was the Dec 15 trial audit (11.5K that day), and it crawls only when Jon runs an audit |
| PerplexityBot | AI search | 8,656 | 3,986 | keep |
| Amazonbot | AI crawler | 6,317 | 3,606 | **blocked** |
| YandexBot | search | 4,887 | 3,592 | keep |
| GPTBot | AI training | 15,780 | 3,572 | **blocked** (training only; OAI-SearchBot is separate) |
| ShapBot | AI crawler | 9,651 | 2,894 | **blocked** |
| Googlebot | search | 4,499 | 2,139 | keep |
| Applebot | Siri/Spotlight search | 2,108 | 1,131 | keep |
| AhrefsBot | SEO tool | 2,359 | 1,118 | **blocked** |
| meta-externalagent | AI training | 2,236 | 829 | **blocked** |
| SemrushBot | SEO tool | 1,248 | 729 | **blocked** |
| ChatGPT-User | AI assistant (a person asked) | 1,402 | 563 | keep |
| ClaudeBot | AI training | 838 | 267 | **blocked** |

By network, the most cache misses came from Microsoft (Bing and OpenAI, 36K), Google (12K), Facebook (11K) and Amazon (11K). Comcast had 9.4K, mostly our own checks: the Dec 11 full-sitemap check fetched every URL.

## Why pages re-rendered

Every cache miss has a reason (`cacheReason`, CDN requests that missed, MISS/STALE/REVALIDATED):

| Reason | Misses | Share | Cause |
|---|---:|---:|---|
| `cold`: page not yet cached by this deployment | 49,198 | 42% | **Every production deploy starts with an empty page cache.** Dec 13–14 had no deploy: 933 and 141 cold misses. Deploy days had 1,700–7,200. |
| `delete_tag`: purged by a revalidate call | 27,935 | 24% | **`revalidatePath("/")` in the guide sync** caused 23,930: on Vercel a bare `revalidatePath(p)` purges every cached page whose path starts with `p`, so each guide publish (about 11:05 UTC daily) emptied the whole site. The music cron's `revalidatePath("/music")` caused 3,499 more (all artist, BPM and pace pages), and the daily cron's `"/shoes"` caused 485. |
| `stale_time`: revalidate window ran out | 10,991 | 9% | 6.5K were guides: `/rundown/[slug]` revalidated hourly, and the index and tag pages every 30 minutes |
| none: dynamic or uncacheable | 28,910 | 25% | `/shoes` (dynamic because it reads filters from the URL), `/v1/view` (analytics), RSC prefetches |

## The top 3 cost drivers

1. **ISR writes ($0.99, 32%).** Each render writes the page (HTML plus RSC) to the ISR cache in 8 KB units. The renders come from the site-wide purge, deploy cache resets, crawlers that send no visitors and hourly guide revalidation. The music library JSON (3.1 MB) was also rewritten hourly.
2. **Build CPU minutes ($0.87, 28%).** 48 production builds and 3 preview builds in 13 days. Many of them changed nothing on the site: routine scripts, research notes, the Semrush export, catalog JSON that reaches the site through the daily cron. Each of those production builds also emptied the page cache, which feeds driver 1.
3. **Page renders: function CPU, memory, invocations and origin transfer ($0.70, 23%).** These have the same causes as driver 1. Compare, artist and guide pages account for most of the CPU.

## Fixes deployed (Dec 18 2026, 18:18 UTC, commit ccf0b69)

| Driver | Fix | Where |
|---|---|---|
| 1, 3 | The guide sync, music cron and daily cron refresh index pages with `revalidatePath(p, "page")`, which purges only that page. They no longer purge every page under it. | `lib/guide-publish.ts`, `app/api/cron/music/route.ts`, `app/api/cron/daily/route.ts` |
| 1, 3 | Guides, `/rundown` and tag pages revalidate daily instead of hourly or every 30 minutes. The guide sync still refreshes a guide the moment it changes. | `app/rundown/**/page.tsx` |
| 1 | `/api/music/library` rebuilds every 6 h instead of hourly (the same window as its data cache), and the music cron still refreshes it when songs are added. | `app/api/music/library/route.ts` |
| 2, 1 | Ignored build step: preview builds are skipped, and production builds are skipped when a push only touches `content/`, `scripts/`, `.github/`, top-level `*.md` or `data/` files that app code doesn't import. Over Dec 5–18 that rule would have skipped 10 production builds. | `scripts/vercel-ignore.sh` |
| 1, 3 | robots.txt turns away AI training and SEO-tool crawlers: GPTBot, ClaudeBot, Amazonbot, meta-externalagent, ShapBot, AhrefsBot, SemrushBot and others. Search engines, OAI-SearchBot, ChatGPT-User, PerplexityBot, Applebot and Meta-WebIndexer stay allowed. | `app/robots.ts` |
| 1, 3 | Firewall rule "Block crawlers that send no visitors" denies the same list at the edge, for the crawlers that ignore robots.txt. Live since Dec 18 about 20:10 UTC, after Jon approved the publish. A GPTBot or AhrefsBot request now gets 403. | Vercel Firewall |

Not changed, by design: the Vercel plan, billing and spend settings, search engines and OAI-SearchBot.

**Expected effect.** Out of ~117K renders, these fixes remove about 27K purge renders, 6K guide renders from the revalidate window and up to 13K blocked-crawler renders. Fewer deploys also cut the cold renders. Expect ISR writes, CPU and origin transfer to fall by **40–50%**, and build minutes by about 25%. That takes fun-run from about $6.80 to roughly $3.50–4 a cycle.

**Checked on production after the deploy:** the homepage, `/shoes`, `/shoes/hoka-clifton-11`, `/tools/music` and `/login` all return 200 with their normal titles, both on the deployment and on runnertoolkit.com in Chrome. robots.txt serves the new groups.

## Daily usage: before

fun-run, Pacific days, from the billing API (`node scripts/vercel/cost-report.mjs`):

| Day | Total | ISR write units | Build CPU min | Deploys (prod, ready) |
|---|---:|---:|---:|---:|
| Dec 5 | $0.16 | 8,787 | 4 | 1 |
| Dec 6 | $0.10 | 9,662 | 0 | 0 |
| Dec 7 | $0.28 | 16,064 | 40 | 7 |
| Dec 8 | $0.45 | 28,614 | 68 | 14 |
| Dec 9 | $0.20 | 19,583 | 12 | 3 |
| Dec 10 | $0.10 | 5,686 | 4 | 0 (1 failed) |
| Dec 11 | $0.38 | 31,124 | 36 | 7 (1 failed) |
| Dec 12 | $0.13 | 14,504 | 0 | 0 |
| Dec 13 | $0.13 | 12,420 | 0 | 0 |
| Dec 14 | $0.18 | 15,518 | 8 | 1 |
| Dec 15 | $0.20 | 23,344 | 4 | 1 |
| Dec 16 | $0.28 | 24,763 | 20 | 4 |
| Dec 17 | $0.44 | 33,121 | 56 | 10 (+3 previews) |
| **Average** | **$0.22/day** | **18,700/day** | **19/day** | |

Even days without deploys (Dec 12–13) cost $0.13 and wrote 12–15K units. That was the daily whole-site purge at the guide publish, plus the hourly guide revalidation.

## Daily usage: after

_Filled in once full days after the Dec 18 deploy are billed. The first clean test is the Dec 19 guide publish (about 11:05 UTC). It should purge only the `/rundown` and home pages, not `_N_T_/`._

## Left for Jon

- ~~Publish the firewall rule~~: done Dec 18. To change it later, `npx vercel firewall rules inspect "Block crawlers that send no visitors"`. Publishing needs a person's approval: the CLI prints an effects digest for `--confirm-name fun-run --effects-digest <digest>`.
- **sideline-vegas-props builds ($9.76 so far, about 3x runnertoolkit's whole usage).** This is outside this goal. Giving it an ignored build step like this one, or deploying it less often, would save more than everything above.

## How to re-check

```bash
npx vercel billing usage                      # team, cycle to date
npx vercel billing usage --group-by project   # per project
node scripts/vercel/cost-report.mjs 2026-12-05  # fun-run per day, by line item
npx vercel metrics vercel.isr_operation.write_units --aggregation sum --group-by route --since 1d -e production
# what purged the cache (should no longer show _N_T_/):
npx vercel metrics vercel.cdn_request.count --group-by triggeringTag --since 1d -q 'cacheReason:delete_tag'
```
