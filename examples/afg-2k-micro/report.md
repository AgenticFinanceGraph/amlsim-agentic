# Detector validation on synthetic labelled data: afg-2k-micro

Generated 2026-12-02 14:21 UTC, seed 20261202, 2,659 agents, 76,015 transfers, 209 injected patterns over 1440 steps of 60 min. Detectors imported from `examples/afg-detectors` (run time 523 ms).

Synthetic data measures the rules, not the chain: every number below says how a detector behaves on shapes with known answers, and nothing about how often those shapes occur in the real ledger.

## Detectors

| detector | expected | hit | miss | false alarms | unexpected catches | precision | recall |
|---|---|---|---|---|---|---|---|
| drain_pattern | 25 | 25 | 0 | 8 | 0 | 75.8% | 100.0% |
| retry_storm | 15 | 15 | 0 | 0 | 0 | 100.0% | 100.0% |
| mint_burst | 6 | 6 | 0 | 0 | 0 | 100.0% | 100.0% |
| uri_timeout_streak | 12 | 12 | 0 | 0 | 0 | 100.0% | 100.0% |

False alarms by the shape that caused them: drain_pattern on purchase x8.

Unexpected catches: none.


## Candidate rules (not live)

Proposed replacements, measured the same way. An unexpected catch here is a suspicious near-miss the live rule leaves silent and the candidate finds.

| candidate | for | expected | hit | miss | false alarms | unexpected catches | precision | recall |
|---|---|---|---|---|---|---|---|---|
| retry_storm_sliding_10min | retry_storm | 15 | 15 | 0 | 0 | 8 (retry_storm_straddle x8) | 100.0% | 100.0% |
| mint_burst_sliding_60min | mint_burst | 6 | 6 | 0 | 0 | 0 | 100.0% | 100.0% |
| retry_storm_island_10min | retry_storm | 15 | 15 | 0 | 0 | 8 (retry_storm_straddle x8) | 100.0% | 100.0% |
| mint_burst_island_60min | mint_burst | 6 | 6 | 0 | 0 | 0 | 100.0% | 100.0% |
| slow_drain_72h_sum | drain_pattern | 25 | 25 | 0 | 9 (x402_micro x1, purchase x8) | 0 | 73.5% | 100.0% |
| slow_drain_72h_dominant_share | drain_pattern | 0 | 0 | 0 | 1 (x402_micro x1) | 0 | 0.0% | n/a |
| drain_emptied_80pct | drain_pattern | 25 | 25 | 0 | 0 | 0 | 100.0% | 100.0% |
| slow_drain_72h_emptied_80pct | drain_pattern | 25 | 25 | 0 | 1 (x402_micro x1) | 0 | 96.2% | 100.0% |
| swept_to_unit | swept_to_unit | 60 | 59 | 1 | 48 (own_cashout x41, x402_micro x7) | 24 (sweep_campaign x8, drain x13, drain_small x3) | 55.1% | 98.3% |
| sweep_collector | sweep_collector | 14 | 14 | 0 | 0 | 0 | 100.0% | 100.0% |
| layering_cycle | cycle | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| layering_cycle_wide | cycle | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| layering_scatter_gather | scatter_gather | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| layering_gather_scatter | gather_scatter | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| layering_fan_in_same_amount | fan_in | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| layering_fan_out_same_amount | fan_out | 0 | 0 | 0 | 0 | 0 | n/a | n/a |

Layering ran over 0 agent-to-agent edges (loaded in 163 ms; cycle 0 ms, cycle_wide 0 ms, scatter_gather 0 ms, gather_scatter 0 ms, fan_in_same_amount 0 ms, fan_out_same_amount 0 ms). A layering candidate's "expected" column counts the injected instances of that AMLSim shape.

## Sizes

What this run's wallets hold and pay, beside the live ledger as read on 2 December 2026 (3.16 million counted payments of 90 days, confirmed on a random sample of 399 payments read from the chain; 7,986 agent wallets). The live wallet figures count stablecoins and gas ETH together; in USDC alone the median of 400 random wallets read from the chain was 0.006 USD.

| | this run | live ledger |
|---|---|---|
| median counted payment | 0.04152 USD | 0.045 USD |
| payments under 10 cents | 82.3% | 81.7% |
| payments under 1 dollar | 90.8% | 89.9% |
| payments of 250 USD and more | 0.3% | 0.2% |
| median holding of a wallet that paid at least once (end of run) | 0.108443 USD | 0.25 USD with gas ETH, 0.006 USD in USDC |
| wallets under 1 dollar | 76.3% | 80.6% |
| wallets under 20 dollars | 86.0% | 90.9% |
| wallets with 250 USD and more | 4.1% | 1.7% |

## The floor: which harmful takes each rule can see, by size

Every payment labelled as a harmful take, by its size. The live drain rule looks at 250 USD and more. The two candidates have no size floor above one cent; they need the wallet's silence afterwards, so a take in the last seven days of the run is outside their reach.

| size of the take | harmful takes | live drain rule | swept_to_unit | sweep_collector | either candidate |
|---|---|---|---|---|---|
| under 10 cents | 11 | 0 | 10 | 5 | 10 |
| 10 cents to 1 dollar | 69 | 0 | 62 | 37 | 69 |
| 1 to 10 dollars | 22 | 0 | 16 | 15 | 22 |
| 10 to 50 dollars | 23 | 0 | 14 | 7 | 16 |
| 50 to 250 dollars | 10 | 0 | 10 | 3 | 10 |
| 250 dollars and more | 39 | 25 | 16 | 2 | 17 |

A hit of sweep_collector on an own_cashout instance is the shape being found, not a harm: an operator that moves its own wallets' balances to one address looks exactly like a thief's collector, and only the label knows the difference. No live rule carries the flags swept_to_unit and sweep_collector: in the shapes table below, their hit and miss columns count the two candidates.

## Shapes

| shape | instances | suspicious | expected flag | hit | miss | flagged unexpectedly | what it is |
|---|---|---|---|---|---|---|---|
| sweep_unit | 40 | yes | swept_to_unit | 40 | 0 | 0 | the wallet's whole balance, to the last unit, in its own transaction, to an address it never paid; then silence |
| gasless_sweep | 20 | yes | swept_to_unit | 19 | 1 | 0 | the wallet's whole balance, to the last unit, by a signed transfer landed by a third party, to an address that is no seller; then silence |
| sweep_campaign | 8 | yes | sweep_collector | 8 | 0 | 0 | one address takes the whole balance of several wallets, each once (the first takes are round figures that leave a few cents, the rest go to the last unit); the wallets fall silent |
| own_cashout | 6 | no | sweep_collector | 6 | 0 | 0 | an operator moves its own wallets' balances to one address of its own: the same shape as a sweep campaign, and no harm |
| one_time_fee | 6 | no | none | 0 | 0 | 0 | many wallets pay one address the same fee once and most stop afterwards; the amounts are all alike, so it is not a sweep |
| bridge_exit | 4 | no | none | 0 | 0 | 0 | wallets send their whole balance out through one bridge contract and stop on this chain: an own move; the receiver is a contract |
| seller_stopped_buyers | 4 | no | none | 0 | 0 | 0 | a seller with a price list; three in ten of its buyers buy once and stop, the others come back |
| drain | 25 | yes | drain_pattern | 25 | 0 | 0 | a sudden payment far above the wallet's history, to a stranger |
| drain_small | 10 | yes | none | 0 | 0 | 0 | a drain below the $250 floor; by design not flagged |
| drain_known_payee | 10 | yes | none | 0 | 0 | 0 | a drain to an address the wallet had paid before; the rule requires a stranger |
| routing_hop_large | 15 | no | none | 0 | 0 | 0 | $2300 in and out in one transaction; excluded from spending by the pass-through rule, so no drain flag |
| retry_storm | 15 | yes | retry_storm | 15 | 0 | 0 | 77 payments to one seller inside 10 minutes |
| retry_storm_straddle | 8 | yes | none | 0 | 0 | 0 | 69 payments inside 10 minutes that cross an hour boundary; the hour buckets each hold fewer than 50 |
| mint_burst | 6 | no | mint_burst | 6 | 0 | 0 | 27 registrations minted by one address inside an hour; a shape, not a harm |
| uri_timeout_streak | 12 | no | uri_timeout_streak | 12 | 0 | 0 | 7 failed probes and never one that answered |
| funding_quiet | 20 | no | none | 0 | 0 | 0 | funded after registration and never pays; the ladder must leave it at L0 |

## Blind spots by design

Suspicious shapes the published rules are not written to catch, and what happened:

- **drain_small** (10): a drain below the $250 floor; by design not flagged. Flagged anyway: 0.
- **drain_known_payee** (10): a drain to an address the wallet had paid before; the rule requires a stranger. Flagged anyway: 0.
- **retry_storm_straddle** (8): 69 payments inside 10 minutes that cross an hour boundary; the hour buckets each hold fewer than 50. Flagged anyway: 0.

## Liveness ladder

Production `score()` over features derived from the loaded tables, against the level the generator expected from the published rule: 2659 of 2659 agents agree (100.0%).

| expected level | agents | agree |
|---|---|---|
| L0 | 1494 | 1494 |
| L7 | 982 | 982 |
| L8 | 57 | 57 |
| L9 | 126 | 126 |

## Pass-through rule

Production `classifyLegs()` over synthetic receipts: 10 of 10 cases agree with the published definition (in and out in one transaction, within 2%).

| case | expected | got |
|---|---|---|
| own balance spent (one leg out) | false | false |
| exact hop in and out | true | true |
| router skim 0.5% | true | true |
| skim 1.9% (inside tolerance) | true | true |
| skim 2.5% (outside tolerance) | false | false |
| USDT in, USDC out, same size (a swap) | true | true |
| partial forward 60% | false | false |
| received only (nothing out) | false | false |
| two legs in, one out, equal total | true | true |
| unrelated legs only | false | false |

## Address-poisoning matcher

Production `norm()` and `lookalike()` over symbols and addresses with known answers: 12 of 12 cases agree.

| case | ok |
|---|---|
| Cyrillic С in USDС normalises to USDC | yes |
| zero-width space inside U​SDC is removed | yes |
| lower case usdc | yes |
| punctuation USD-C | yes |
| Greek Ε in ΕURC | yes |
| combining acute on U is stripped | yes |
| a real symbol is unchanged | yes |
| look-alike by first 4 + last 4 names the payee | yes |
| the payee known longest is preferred among same-shape payees | yes |
| last 4 only is reported as the weaker match | yes |
| an unrelated address matches nothing | yes |
| a payee is not its own look-alike | yes |

End to end, 300 synthetic wallets with planted look-alikes (seeded): 151 of 151 losses found, 0 false losses, 0 missed. The rule: a real-token payment to an address planted in the wallet's history first, where the plant is a look-alike of a real payee (first 4 + last 4, or last 4 with a fake-symbol token).

## Fidelity

Counted spending in the loaded tables: $236,166.63; the generator's own total: $236,166.63 (match), 41,419 counted payments.
