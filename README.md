# amlsim-agentic

Labelled synthetic payment graphs for AI-agent wallets, built to test anomaly detectors against known answers before they are pointed at real money.

It is an adaptation of [IBM AMLSim](https://github.com/IBM/AMLSim) (Apache-2.0): the same idea, a background of normal behaviour with injected patterns whose labels are known, rewritten for ERC-8004 agent wallets paying in stablecoins on Base. AMLSim's eight laundering typologies are ported edge for edge; thirteen shapes specific to agent payments are added, each paired where it matters with a near-miss that is built *not* to be caught. The near-misses are the point: they measure where a detector stops.

Built and used by [Agentic Finance Graph](https://agenticfinancegraph.com), the independent ledger of money held and spent by AI agents. The first measured run is at the bottom.

## What maps to what

| AMLSim | here | kept or rebuilt |
|---|---|---|
| account | ERC-8004 agent with one bound wallet | rebuilt |
| bank, branch | gone: one chain is one bank | dropped |
| transaction | stablecoin transfer (USDC, USDT, EURC, DAI), with a transaction hash | rebuilt |
| cash in, cash out | funding from a treasury or exchange address | rebuilt |
| alert, SAR flag | `expected_flags` (what the published rules should fire) and, separately, `is_suspicious` (whether the behaviour is harmful) | kept, split in two |
| fan_in, fan_out, cycle, bipartite, stack, random, scatter_gather, gather_scatter | ported, same parameters (`alertPatterns.csv` columns) | kept |
| normal models: single, fan_out, fan_in, forward, mutual, periodical | ported for wallets | kept |
| schedule ids 0 to 3 (fixed interval, random interval, unordered, simultaneous) | ported | kept |
| margin ratio, main account, alert members | ported | kept |
| steps | one hour each by default (AMLSim's are days); sub-hour timing where a shape needs it | changed |
| routing | new: a hop in and out of a wallet in one transaction is `is_routing` and is excluded from "spent" | new |
| ranking signals | new: `expected_level` on each agent by the liveness ladder (L7 paid, L8 funded, L9 three counterparties in 30 days) | new |

## Shapes

The eight AMLSim typologies are injected as the paper describes them, labelled suspicious, with no expected flag, because the ledger has no layering detectors yet. They document that blind spot.

| shape | suspicious | expected flag | what it is |
|---|---|---|---|
| drain | yes | drain_pattern | a payment at least 5x the wallet's previous largest, at least $250, to an address never paid, after at least 3 earlier payments |
| drain_small | yes | none | the same shape below the $250 floor |
| drain_known_payee | yes | none | the same shape to an address the wallet had paid before |
| slow_drain | yes | none | emptied in 4 to 6 payments, each under 5x the running previous largest, to one sink |
| routing_hop_large | no | none | $500 to $5,000 in and out of the wallet in one transaction; must stay silent |
| retry_storm | yes | retry_storm | 50 or more payments to one address inside 10 minutes |
| retry_storm_slow | yes | none | the same count over 25 to 50 minutes |
| retry_storm_straddle | yes | none | inside 10 minutes, but across an hour boundary |
| mint_burst | no | mint_burst | 25 or more registrations by one minter inside an hour |
| mint_burst_spread | no | none | the same, spread so that no hour reaches 25 |
| uri_timeout_streak | no | uri_timeout_streak | 5 or more failed endpoint probes and never a success |
| uri_flapping | no | none | failures with one success among them |
| funding_quiet | no | none | funded, never pays; the ladder must leave it at L0 |

Normal behaviour: AMLSim's six models plus `x402_micro` (many tiny payments to a few sellers, the dominant real shape) and `purchase` (an occasional larger one-off payment to a new address, legitimate and deliberately shaped like a drain).

## Quick start

Needs Node 18 or newer. Generation touches no network and no database.

```bash
node generate.mjs config/afg-2k.json out/afg-2k
```

Loading and validating need PostgreSQL and a database that is not the live one (the loader refuses the name `afg`):

```bash
createdb -O afg afg_sim
node load.mjs out/afg-2k
node validate.mjs out/afg-2k --pulse /path/to/detector/code
```

The validator imports the detector code from `--pulse` (default: `examples/afg-detectors`, a copy of the ledger's modules): `lib/detectors.mjs` (functions returning rows: `mintBursts`, `retryStorms`, `drains`, `probeStreaks`, the thresholds, and the candidates `retryStormsSliding`, `mintBurstsSliding`, `retryStormsIsland`, `mintBurstsIsland`, `slowDrains`, `drainsEmptied`, `slowDrainsDominant`), `lib/ladder.mjs` (`score`), `lib/passthrough.mjs` (`classifyLegs`), `lib/layering.mjs` (`cycles`, `scatterGather`, `gatherScatter`, `fanInSameAmount`, `fanOutSameAmount`) and `lib/poisonmatch.mjs` (`norm`, `lookalike`). Any detector code with those names can be measured the same way. It writes `report.md` and `report.json` into the run directory. The same config and seed produce the same files every time.

## Config

A JSON file with AMLSim's sections and column names:

- `general`: `random_seed`, `simulation_name`, `total_steps`, `step_minutes`, `base_date`
- `default`: `min_amount`, `max_amount`, `min_accounts`, `max_accounts`, `min_period`, `max_period`, `schedule_id`, `is_sar`, `margin_ratio`
- `population`: `agents`, `minters`, `sellers`, `routers`, `funders`, `initial_balance` [lo, hi], `funded_share`, `registration_spread`, `probed_share`, `first_token_id`
- `afg_rules`: the published detector thresholds the shapes are built against (`drain_mult`, `drain_min_usd`, `drain_min_history`, `drain_lookback_days`, `retry_min`, `retry_window_s`, `burst_min_per_hour`, `streak_min`)
- `normal_models`: rows of `count`, `type` and any `default` override (AMLSim's `normalModels.csv`)
- `alert_patterns`: rows of `count`, `type` and any override (AMLSim's `alertPatterns.csv`; `is_sar` becomes `is_suspicious`)

## Output

AMLSim-compatible CSVs, with AMLSim's column names first and the extra fields after them:

- `accounts.csv`: `acct_id, dsply_nm, type, acct_stat, acct_rptng_crncy, prior_sar_count, branch_id, open_dt, close_dt, initial_deposit, tx_behavior_id, bank_id, country` + `wallet, minter, registration_step, population, final_balance`
- `transactions.csv`: `tran_id, orig_acct, bene_acct, tx_type, base_amt, tran_timestamp, is_sar, alert_id` + `token, kind, rail, orig_wallet, bene_wallet, tx_hash, is_routing, routing_reason, typology, is_drain, is_repeat_counterparty, post_registration, counts_as_spent`
- `alert_transactions.csv` and `alert_accounts.csv` as in AMLSim's `schema.json`

And the labelled JSONL the loader and validator read:

- `agents.jsonl`: `agent_id, token_id, wallet, probe_id, minter, mint_tx, registration_step, registered_at, initial_balance, final_balance, is_funded, population, expected_level, expected_features, metadata`
- `transfers.jsonl`: `transfer_id, step, timestamp, from_agent_id, from_wallet, to_agent_id, to_wallet, token, rail, amount, tx, is_routing, routing_reason, typology, typology_instance_id, is_drain, is_repeat_counterparty, post_registration, counts_as_spent, label_confidence`
- `patterns.jsonl`: `typology_instance_id, typology, model_id, main_agent_id, participant_agent_ids, start_step, end_step, start_at, end_at, is_suspicious, expected_flags, note, transfer_ids, total_amount` and shape-specific fields (`drain_tx`, `storm_to`, `burst_hour`, `minter`, ...)
- `probes.jsonl`, `run.json`

`counts_as_spent` is `post_registration && !is_routing && from an agent`, the ledger's counted-spending definition, so counting logic can be run over the file unchanged.

## What the first day of measuring found (10 October 2026)

`config/afg-2k.json`, seed 20261010: 2,813 agents, 66,900 transfers, 189 injected patterns over 60 days. Detectors imported from the live ledger's code (`examples/afg-detectors` holds the same modules). The full report is `examples/afg-2k/report.md`. (Tables corrected 11 October to match that file: the first version of this section quoted the morning run of 10 October, generated before the drain and purchase shapes were finalised, with 66,881 transfers and 14 and 18 false alarms in the two drain rows.)

The rules that run on the live ledger every hour:

| detector | expected | hit | miss | false alarms | precision | recall |
|---|---|---|---|---|---|---|
| drain_pattern | 25 | 25 | 0 | 11 | 69% | 100% |
| retry_storm | 15 | 15 | 0 | 0 | 100% | 100% |
| mint_burst | 6 | 6 | 0 | 0 | 100% | 100% |
| uri_timeout_streak | 12 | 12 | 0 | 0 | 100% | 100% |

Every drain false alarm was the `purchase` shape: an agent that had only ever paid $3 at a time buying something for $260 to $440. The ledger's own note on the detector says a one-off purchase looks the same as a drain; this is that sentence with a number on it. Every near-miss stayed silent, which measures five blind spots: drains under $250, drains to a known payee, slow drains, storms longer than ten minutes, and storms or bursts that cross an hour boundary (the live rules bucket by calendar hour). The liveness ladder agreed with the generator on all agents, the pass-through rule on all ten receipt cases, and the address-poisoning matcher on all twelve symbol and address cases.

The candidate rules written against this data, measured the same way and not yet live:

| candidate | for | hit | miss | false alarms | also caught | precision | recall |
|---|---|---|---|---|---|---|---|
| retry storm, sliding 10-minute window | retry_storm | 15 | 0 | 0 | 8 hour-straddling storms | 100% | 100% |
| mint burst, sliding 60-minute window | mint_burst | 6 | 0 | 0 | | 100% | 100% |
| drain that emptied the wallet (took 80%+ of the balance held before it) | drain_pattern | 25 | 0 | 0 | | 100% | 100% |
| slow drain (72-hour sum to one new payee) | drain_pattern | 25 | 0 | 15 | all 10 slow drains | 63% | 100% |
| layering: cycle (first validation; see the re-validation below) | AMLSim cycle | 6 | 2 | 3 | | 67% | 75% |
| layering: scatter-gather | AMLSim scatter_gather | 4 | 0 | 1 | | 80% | 100% |
| layering: gather-scatter | AMLSim gather_scatter | 4 | 0 | 0 | 1 stack | 100% | 100% |
| layering: same-amount fan-in | AMLSim fan_in | 6 | 0 | 0 | 4 gather-scatters | 100% | 100% |
| layering: same-amount fan-out | AMLSim fan_out | 6 | 0 | 0 | 4 gather-scatters | 100% | 100% |

Two of these were checked against the live ledger the same day, read-only. A sliding ten-minute window finds 28 payer-to-seller pairs with fifty or more payments inside ten minutes where the calendar-hour rule reports 7; the misses include storms of 233, 195 and 185 payments. Of the nine drains the live rule had open, six had taken 80 to 100 percent of what the wallet held at the block before, two had taken less, one could not be read. The balance test is the proposed fix for drain precision; the sliding windows are the proposed fix for the bucketing. Both wait for the ledger's monthly correction release, because published numbers do not change between releases.

Synthetic data measures the rules, not the chain. The figures say how a detector behaves on shapes with known answers, and nothing about how often those shapes occur in real data.

### At ten times the size

`config/afg-20k.json`, seed 20261011: 22,894 agents, 652,664 transfers, 721 injected patterns (`examples/afg-20k/report.md`). The picture holds. The live drain rule caught 100 of 100 drains with 67 purchase-shaped false alarms (60% precision); the balance test caught 100 of 100 with none. The sliding window caught all 60 storms and all 30 hour-straddling ones. Layering: cycles 17 of 25 with 2 false alarms on the first validation (25 of 25 on the re-validation below), scatter-gather 15 of 15, gather-scatter 13 of 15, same-amount fan-in and fan-out 20 of 20 each.

**Re-validated after the first upload (10 and 11 October)** with the detector code as it ships: both runs give the same tables as the first validation except the cycle rows, which read 8 of 8 (2k, 72.7% precision) and 25 of 25 (20k, 92.6%). The first validation's walk stopped at eight hops while AMLSim cycles have up to ten members; the walk now allows twelve. `examples/afg-2k/report.*` and `examples/afg-20k/report.*` are the re-validations; the 10 October reports are kept beside them as `report.2026-10-10.*`.

The slow-drain sum rule caught all 39 slow drains that survived generation but raised 117 false alarms, 46 of them subscriptions (`periodical`), so on its own it is not a rule; with the balance test it may be.

The scale run also found a silent cap: the live queries end with `LIMIT 100`, and at 132 drain-shaped rows the oldest 32 drains fell off the list without a word. The functions now take a `limit` and the validator removes it; the hourly run keeps 100 and, since 11 October, warns when a list fills, as the mint-burst query already did.

Generation of the 20k set takes about 2.5 minutes. It peaked at 2.9 GB of memory when the output files were built as single strings; the writers now stream in chunks of 5,000 lines and the peak is 1.8 GB with byte-identical output. Loading takes about a minute, the detectors under two seconds.

### Checked against the live ledger

The same candidate functions, run read-only over everything the ledger has stored since it began (10 October 2026): of 47 drain-shaped payments, 39 took 80 to 100 percent of what the wallet held at the block before, 23 of them the whole balance, and 8 left most of it. A sliding ten-minute window finds 40 storm detections where the calendar-hour rule finds 10. Across 314,826 agent-to-agent payments there is no cycle, no scatter-gather and no gather-scatter, only ten same-amount fan-outs. And one synthetic result did not survive contact with the chain: the slow-drain test "the wallet is left near empty after the window" flags 130 of 156 live windows, because agent hot wallets are funded as they pay and run near zero as a matter of course, while the synthetic population held balances. The generator needs a hot-wallet model before that rule is measured again; until then it is not a rule.

## What the second day found (11 October 2026)

**Runs with a peak, not calendar buckets.** The sliding-window candidates above group by day, so two storms between one payer and one seller on the same day collapse into one row, and a day-keyed row can never share an id with the hour-keyed rows the ledger had already logged. The rules that shipped instead (`retryStormsIsland`, `mintBurstsIsland` in `examples/afg-detectors/lib/detectors.mjs`) read *runs*: consecutive events never more than the window apart, reported when the densest window inside the run reaches the threshold, keyed on the hour the run starts. On the synthetic set they score exactly as the sliding windows: 15 of 15 storms plus the 8 hour-straddling near-misses, 6 of 6 bursts, no false alarm (`examples/weekly-2026-10-11/report.md`). On the live ledger: 45 storm runs from 28 payer-to-seller pairs where the calendar-hour rule reported 10 from 7, and 88 bursting addresses where it reported 83. They went live on Agentic Finance Graph on 11 October 2026 as `retry_storm.v2` and `mint_burst.v2`.

**A hot-wallet population.** The generator can now make the wallets the live check found: `population.hot_share` marks a share of agents as hot, and a hot wallet's just-in-time funding brings only what the payment needs, with no cushion (`lib/engine.mjs`, `generate.mjs`). `config/afg-2k-hot.json` is the 2k run with half the population hot, seed 20261011: 2,893 agents, 84,246 transfers, 189 injected patterns (`examples/hot-2026-10-11/report.md`). One gap stays open, and it is the interesting one: the generator's purchases keep 40% of the wallet by construction, so even a hot wallet leaves something behind after a purchase and the balance test still held (89.3% precision on the hot run, 86.2% on the baseline). On the chain a hot wallet's purchase leaves nothing. So the same evening the generator got `population.hot_keep_factor`: a hot wallet's purchase keeps only that fraction of the shape's keep share (`config/afg-2k-hotkeep.json`: 0.1, so 4% instead of 40%; same seed; report in `examples/hotkeep-2026-10-11/`). The balance test now starts to fail the way the chain says it does: one purchase flagged (25 of 25 drains, 96.2% precision, from 100%), the 72-hour variant 4 false alarms (86.2%), while the dominant-share rule below is unchanged at 9 of 10 with 1 false alarm, because it reads no balance. The remaining distance to the chain (130 of 156 live windows flagged) is the funding cushion: the generator still funds a hot wallet with up to 50 cents to spare, and a real one is funded to the cent.

**A slow-drain rule that reads only the ledger.** `slowDrainsDominant`: inside the 72 hours after the first payment to a new payee, the sum rule must hold, the payee must have taken at least 80% of everything the wallet paid in those hours, there must be two or more payments, and the amounts must vary (a subscription pays the same amount each time; a drain escalates). No chain read, so it costs nothing to run hourly. Against the planted slow drains: 10 of 10 on the baseline run with one false alarm (a stray `x402_micro` burst), 9 of 10 on the hot run with one false alarm; 90% precision either way. On the live ledger, read-only, it keeps 44 of the 156 windows the sum rule opens over the whole history (5 of 25 in the last 30 days), where the balance test kept 130. Those 44 are a list for a person to read, not a detector yet: the largest is three payments of $281,435 in total from one agent to one new address, which is what a treasury move looks like as much as a drain. It is a candidate for the ledger's November release, after that reading.

| candidate | baseline run (seed 20261010) | hot run (half the wallets hot, seed 20261011) |
|---|---|---|
| slow drain, sum rule alone | 25 of 25 drains and 10 of 10 slow drains, 15 false alarms (62.5%) | 25 of 25 and 9 of 9, 9 false alarms (73.5%) |
| slow drain, left near empty (chain read) | 25 of 25 and 10 of 10, 4 false alarms (86.2%) | 25 of 25 and 9 of 9, 3 false alarms (89.3%) |
| slow drain, dominant share of outflow (no chain read) | 10 of 10, 1 false alarm (90.9%) | 9 of 10, 1 false alarm (90.0%) |

On the 20k run (re-validated 11 October after the query was rewritten with window functions, 91 seconds to 3 on the live ledger, identical rows): 39 of 40 slow drains, 4 false alarms (3 `x402_micro`, 1 `fan_out`), 90.7% precision, 97.5% recall; the island rules 60 of 60 storms plus all 30 hour-straddling ones and 20 of 20 bursts.

The live drain rule itself raised fewer false alarms on the hot run (6, 80.6%) than on the baseline (11, 69.4%): a hot wallet's one-off purchase is funded just before it and is less often five times its previous largest payment. That is a property of this generator's hot model, not a measurement of the chain.

## What the evening of the second day found (11 October 2026, the "abandoned wallet" rule)

On the live ledger the dominant-share candidate opens 44 windows all time. Reading them one by one, half are service payments (a payee paid by dozens of agents), a quarter are agents that kept paying other payees afterwards, and two are what a drain looks like: a stranger address took most of the wallet's outflow in 72 hours and the agent never paid anyone again. The question for a rule was whether two cheap filters, **the payee was paid by fewer than 10 agents** and **the agent paid no one else in the 30 days after the window**, keep those two and drop the rest without losing real drains.

The generator could not answer that as it was: drains were always placed inside the last 30 days of the run, so "30 days after" never fit, and every synthetic victim kept trading after being drained because the background behaviour is generated first. Two options were added, both off by default so every earlier run is byte-identical (checked: the default config generates the same three files before and after the change):

- `afg_rules.victim_silent_share`: that share of drain and slow-drain victims abandon the wallet; their later background payments are removed before balances are replayed, and the pattern record carries `victim_silent`.
- `afg_rules.drain_place_window_days` and `drain_place_end_margin_days`: where in the run the drains land. `validate.mjs --lookback "60 days"` tells the drain rules to look that far back, since their live window is 30 days.

`config/afg-2k-silence.json` is the hot-wallet population over 90 days with 20 slow drains placed 31 to 60 days before the end and half the victims silent. `measure-november-rule.mjs` scores the rule on a loaded run; `examples/silence-2026-10-11/` holds the report, the validator report and the run.

| rule, on the silence run (20 slow drains, 9 silent victims) | hits | false alarms | precision | recall |
|---|---|---|---|---|
| dominant share alone | 20 of 20 | 2 (`x402_micro`) | 90.9% | 100% |
| + payee paid by fewer than 10 agents | 20 of 20 | 1 | 95.2% | 100% |
| + agent paid no one else in the next 30 days, all victims | 10 of 20 | 0 | 100% | 50% |
| the same, scored on the 9 victims that abandoned the wallet | 9 of 9 | 0 | 100% | 100% |
| the same, scored on the 11 victims that kept trading | 1 of 11 | 0 | 100% | 9% |
| strict reading (only windows whose 30 days fit, 15 instances, 8 silent) | 8 of 8 silent, 1 of 7 that kept trading | 0 | 100% | 60% overall |

The payer-count filter alone is worth having: on the 20k run it takes the dominant rule from 39 of 40 with 4 false alarms to 39 of 40 with 1 (97.5% precision), on the hot-wallet run from 9 of 10 with 1 to 9 of 10 with none. The silence filter is not a precision filter but a definition: it turns "a stranger took most of the outflow" into "a stranger took most of the outflow and the operator walked away", which is what the two live cases are. It finds every planted abandoned wallet and, by construction, none of the victims that were refunded and carried on. So the November rule is proposed as its own kind, *drain, wallet abandoned*, beside the drain rule, with the dominant-share windows that fail the silence test left as reading material rather than detections. On the live ledger it keeps 2 of the 44 windows.

One more thing the check surfaced: the hot-wallet change of 11 October altered the default run's output (the funding cushion is drawn differently), so the weekly run of 18 October will not match `examples/afg-2k` byte for byte. The examples are dated and stay as they were generated; determinism holds for a fixed generator version, which is all it ever meant.

## What 2 December 2026 found: the sizes agents really use

The configurations above move tens and hundreds of dollars. The live ledger does not. Read on 2 December 2026:

- The median counted payment of the last 90 days is 0.045 USD (3,161,852 payments). 82% are under 10 cents. A random sample of 399 of these payments, read from the chain's own receipts, gave the same median.
- The median agent wallet holds 0.25 USD counting its gas ETH (7,986 wallets), and under one cent in USDC alone (400 of them read from the chain).
- Payments of 250 USD and more are 0.2% of the count and 60% of the dollars.

The published drain rule looks at payments of 250 USD and more. At the sizes most wallets use, an amount cannot separate a theft from use: a wallet that is funded just in time empties itself all day. So this round adds a population at the measured sizes, the shapes a theft has at those sizes, the look-alikes that are no harm, and two candidate rules that look at shape instead of amount.

**New in the generator.** All of it is optional. A configuration without the new keys writes the same files as before; `config/afg-2k.json` was checked byte for byte against the weekly run of 29 November.

- `population.balance_bands`: what wallets hold, in bands with a share each. A band is `hot` (funded just in time, holds nothing), `float` (a small float, topped up by an amount of the band when it runs dry) or `funded` (holds a balance).
- On a normal-model row: `main_from` (`small`, `mid` or `rich`: which wallets make these payments) and `pay_only_sellers`. On `x402_micro`: `rare_seller_share`, the share of payments that go to a seller nobody else uses.
- `population.stops_share`: that share of the wallets no pattern uses simply stops at a random moment, as most real agents do. Without it, silence after a payment would be a mark only the injected shapes carry.
- Seven shapes: `sweep_unit`, `gasless_sweep` and `sweep_campaign` (harmful), `own_cashout`, `one_time_fee`, `bridge_exit` and `seller_stopped_buyers` (no harm).
- A new output file `receivers.jsonl` and the table `sim_receiver_kind`: what each outside address is.

**Two candidates** in `lib/candidates.mjs`. They run nowhere but here.

- `swept_to_unit`: a payment of a cent or more that leaves the wallet at exactly zero, to an address it never paid, which nobody ever paid twice and whose incoming amounts differ, from a wallet with three earlier payments that then stays silent for seven days.
- `sweep_collector`: an address paid once each by at least five wallets that then stay silent for seven days, those being at least 60% of the wallets that paid it, with the most frequent amount covering at most 40%.

**The run** `config/afg-2k-micro.json` (seed 20261202; report in `examples/afg-2k-micro/`). Every payment labelled as a harmful take, by its size:

| size of the take | harmful takes | live drain rule | swept_to_unit | sweep_collector | either candidate |
|---|---|---|---|---|---|
| under 10 cents | 11 | 0 | 10 | 5 | 10 |
| 10 cents to 1 dollar | 69 | 0 | 62 | 37 | 69 |
| 1 to 10 dollars | 22 | 0 | 16 | 15 | 22 |
| 10 to 50 dollars | 23 | 0 | 14 | 7 | 16 |
| 50 to 250 dollars | 10 | 0 | 10 | 3 | 10 |
| 250 dollars and more | 39 | 25 | 16 | 2 | 17 |

Below 250 USD the drain rule sees none of the 135 harmful takes, as its definition says; the two candidates together see 127. `swept_to_unit` found 59 of the 60 single sweeps and `sweep_collector` all 8 campaigns.

False alarms: `swept_to_unit` rang on 7 ordinary payments (the last payment of a just-in-time wallet at a seller nobody else used) and on the 41 payments of the six own cash-outs. `sweep_collector` rang on the six own cash-outs and on nothing else. Fees, bridge exits and sellers whose buyers stopped stayed silent under both.

**What the candidates cannot do.**

- An operator that moves its own wallets' balances to one address has exactly the collector's shape. The label knows the difference; the chain does not. Both candidates are shapes for a person to read, never a verdict.
- Cost to evade `swept_to_unit`: leave two units behind. It finds careless and automated sweeps.
- Cost to evade `sweep_collector`: a fresh receiving address for every four wallets.
- Both need seven days of silence after the take, so they speak a week late.
- Inside a band the amounts are uniform, sellers have no price lists, and the run's wallets are somewhat richer than the live ones. The report's Sizes table shows by how much.

**What this repository does not model.** The weekly run on our server imports the detector functions the live ledger runs, so the first table of every report is the live code. Two things that came to the live ledger in November are not here: the reading of a payment's own transaction, which tells a wallet's own move from a payment to someone else, and the out-of-character score. Both need chain data that a synthetic run does not have.

## Differences from AMLSim worth knowing

- No Java simulator and no `networkx` 1.11; one Node process, a few seconds for thousands of agents.
- Steps are hours, not days, because retry storms live in minutes.
- No banks, branches, countries or business types; no cash transactions; no party or entity-resolution files.
- `RoundedAmount` rounds to two significant figures; AMLSim's rounding differs in detail.
- Agents are drawn from one pool; an agent can take part in many normal models, as a real wallet does. Alert members are removed from the candidate pool, as in AMLSim.

## License

Apache License 2.0. See `LICENSE` and `NOTICE`. Pattern definitions were ported from IBM AMLSim, which is Apache-2.0 as well.
