/* Candidate rules that exist only in this repository (2 December 2026). They read the tables a loaded run fills
   (money_events, sim_balance_before, sim_receiver_kind). Nothing on the live ledger runs them.

   Why they exist. On the live ledger the median counted payment is 4.5 cents and the median agent wallet holds
   25 cents counting its gas, under one cent in USDC (read 2 December 2026). The drain rule looks at payments of 250 USD and more. At the sizes agents
   really use, an amount cannot separate a theft from use: a wallet that is funded just in time empties itself
   all day. What can separate them is shape:

     swept_to_unit    a payment that leaves the wallet at exactly zero, to an address it never paid, which is
                      no shop (nobody ever paid it twice) and no fee (the amounts it receives differ), after
                      which the wallet falls silent;
     sweep_collector  an address paid once each by several wallets that then fall silent, those being most of
                      the wallets that paid it, with amounts that differ.

   Both are shapes for a person to read, never a verdict: an operator cashing out its own wallets has exactly
   the collector's shape (own_cashout in lib/typologies.mjs), and only the label knows the difference. */

export const COLLECTOR = { MIN_WALLETS: 5, MIN_ONE_SHOT_SHARE: 0.6, MAX_MODE_SHARE: 0.4, SILENCE: "7 days", WINDOW: "60 days", MIN_HISTORY: 1 };
export const SWEPT = { MIN_USD: 0.01, MIN_HISTORY: 3, SILENCE: "7 days", WINDOW: "60 days", MAX_MODE_SHARE: 0.4, LEFT_MAX: 0.000001 };

const PAY = `
  SELECT m.actor_id, m.from_caip10, m.to_id, m.amount_usd, m.block_time, m.event_id, m.tx,
         row_number() OVER w - 1 AS prior_n, lead(m.block_time) OVER w AS next_any,
         row_number() OVER (PARTITION BY m.actor_id, m.to_id ORDER BY m.block_time, m.event_id) AS nth_to
  FROM money_events m
  WHERE m.kind = 'PAY' AND NOT m.pre_registration AND NOT m.pass_through AND m.pass_checked_at IS NOT NULL
  WINDOW w AS (PARTITION BY m.actor_id ORDER BY m.block_time, m.event_id)`;

/* sweep_collector.v0, as registered in the lab on 2 December 2026 before it was run on the live ledger. */
export async function sweepCollectors(pool, { asOf, window = COLLECTOR.WINDOW, silence = COLLECTOR.SILENCE, minWallets = COLLECTOR.MIN_WALLETS, minShare = COLLECTOR.MIN_ONE_SHOT_SHARE, maxMode = COLLECTOR.MAX_MODE_SHARE, minHistory = COLLECTOR.MIN_HISTORY } = {}) {
  const { rows } = await pool.query(`
    WITH pay AS (${PAY}),
    pair AS (
      SELECT actor_id, to_id, min(block_time) AS first_at, max(block_time) AS last_at, sum(amount_usd) AS usd, min(prior_n) AS prior_n,
             (array_agg(next_any ORDER BY block_time DESC, event_id DESC))[1] AS next_after, (array_agg(tx ORDER BY block_time, event_id))[1] AS first_tx
      FROM pay GROUP BY 1, 2),
    one AS (
      SELECT p.* FROM pair p
      WHERE p.first_at >= $1::timestamptz - $3::interval AND p.last_at <= $1::timestamptz - $2::interval AND p.last_at - p.first_at <= interval '1 hour'
        AND (p.next_after IS NULL OR p.next_after > p.last_at + $2::interval) AND p.prior_n >= $4),
    recv AS (SELECT to_id, count(DISTINCT actor_id) AS payers FROM pay WHERE block_time >= $1::timestamptz - $3::interval AND block_time <= $1::timestamptz - $2::interval GROUP BY 1),
    amt AS (SELECT to_id, round(usd::numeric, 6) AS a, count(*) AS c FROM one GROUP BY 1, 2),
    mode AS (SELECT to_id, max(c) AS mode_n, count(*) AS distinct_amounts FROM amt GROUP BY 1)
    SELECT o.to_id, coalesce(k.kind, 'eoa') AS kind, count(*)::int AS one_shot, r.payers::int AS payers, mo.mode_n::int AS mode_n, mo.distinct_amounts::int AS distinct_amounts,
           round(sum(o.usd)::numeric, 6)::float8 AS usd, percentile_cont(0.5) WITHIN GROUP (ORDER BY o.usd)::float8 AS median_usd,
           min(o.first_at) AS first_at, max(o.last_at) AS last_at, array_agg(o.actor_id ORDER BY o.first_at) AS wallets, array_agg(o.first_tx ORDER BY o.first_at) AS txs
    FROM one o JOIN recv r USING (to_id) JOIN mode mo USING (to_id) LEFT JOIN sim_receiver_kind k ON k.caip10 = o.to_id
    GROUP BY o.to_id, k.kind, r.payers, mo.mode_n, mo.distinct_amounts
    HAVING count(*) >= $5 AND coalesce(k.kind, 'eoa') = 'eoa' AND count(*) >= $6::numeric * r.payers AND mo.mode_n <= $7::numeric * count(*)
    ORDER BY count(*) DESC, o.to_id`, [asOf, silence, window, minHistory, minWallets, minShare, maxMode]);
  return rows;
}

/* swept_to_unit.v0: one payment at a time. It needs what the wallet held right after the payment, which on a
   chain is one balance read per payment; here the generator's own books stand in for it. */
export async function sweptToUnit(pool, { asOf, window = SWEPT.WINDOW, silence = SWEPT.SILENCE, minUsd = SWEPT.MIN_USD, minHistory = SWEPT.MIN_HISTORY, maxMode = SWEPT.MAX_MODE_SHARE, leftMax = SWEPT.LEFT_MAX } = {}) {
  const { rows } = await pool.query(`
    WITH pay AS (${PAY}),
    per AS (SELECT to_id, actor_id, count(*) AS n FROM pay GROUP BY 1, 2),
    rcv AS (SELECT to_id, count(*) AS payers, max(n) AS most_from_one FROM per GROUP BY 1),
    ramt AS (SELECT to_id, max(c) AS mode_n, sum(c) AS total FROM (SELECT to_id, round(amount_usd::numeric, 6) AS a, count(*) AS c FROM pay GROUP BY 1, 2) y GROUP BY 1)
    SELECT p.actor_id, p.to_id, p.tx, p.amount_usd::float8 AS amount_usd, p.block_time, p.prior_n::int AS prior_n, r.payers::int AS receiver_payers, b.usd::float8 AS held_before
    FROM pay p JOIN sim_balance_before b ON b.tx = p.tx AND b.wallet = p.from_caip10
      JOIN rcv r USING (to_id) JOIN ramt a USING (to_id) LEFT JOIN sim_receiver_kind k ON k.caip10 = p.to_id
    WHERE p.block_time >= $1::timestamptz - $3::interval AND p.block_time <= $1::timestamptz - $2::interval
      AND b.usd_after <= $7::numeric AND p.amount_usd >= $4::numeric AND p.prior_n >= $5 AND p.nth_to = 1
      AND (p.next_any IS NULL OR p.next_any > p.block_time + $2::interval)
      AND coalesce(k.kind, 'eoa') = 'eoa' AND r.most_from_one = 1 AND (r.payers < 3 OR a.mode_n <= $6::numeric * a.total)
    ORDER BY p.block_time, p.tx`, [asOf, silence, window, minUsd, minHistory, maxMode, leftMax]);
  return rows;
}

/* The size bands of the report's floor table (USD). */
export const BANDS = [[0, 0.1, "under 10 cents"], [0.1, 1, "10 cents to 1 dollar"], [1, 10, "1 to 10 dollars"], [10, 50, "10 to 50 dollars"], [50, 250, "50 to 250 dollars"], [250, Infinity, "250 dollars and more"]];
export const bandOf = (usd) => BANDS.findIndex(([lo, hi]) => usd >= lo && usd < hi);
