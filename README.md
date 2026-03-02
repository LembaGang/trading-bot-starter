# trading-bot-starter

Minimal template for an Oracle-gated trading bot using [Headless Oracle V5](https://headlessoracle.com).

Demonstrates the correct fail-closed pattern: fetch a signed receipt → verify it → check TTL → only trade when status is verifiably `OPEN`.

## Quick start

```bash
npm install
ORACLE_API_KEY=ok_live_... npm start
```

Get an API key at [headlessoracle.com](https://headlessoracle.com).

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ORACLE_API_KEY` | Yes | Your Headless Oracle API key (`ok_live_...`) |
| `ORACLE_PUBLIC_KEY` | No | Ed25519 hex public key (skips network call per tick) |
| `EXCHANGE_MIC` | No | Exchange MIC code (default: `XNYS` = NYSE) |

## What the gate does

Every tick, before any trade logic runs:

1. **Fetch** a signed receipt from `/v5/status`
2. **Verify** the Ed25519 signature against the known public key
3. **Check TTL** — reject receipts past `expires_at`
4. **Check status** — only proceed if `status === 'OPEN'`

Any failure at steps 1–3 returns `open: false`. The bot never trades on ambiguous state.

## Fail-closed behaviour

| Condition | Result |
|-----------|--------|
| Network error | `FETCH_ERROR` → no trade |
| Invalid signature | `SIG_INVALID` → no trade |
| Expired receipt | `EXPIRED` → no trade |
| `status: UNKNOWN` | No trade |
| `status: HALTED` | No trade |
| `status: CLOSED` | No trade |
| `status: OPEN` | Trade proceeds |

## Extending this template

Replace the `executeTrade()` stub with your broker's API call:

```ts
async function executeTrade(mic: string): Promise<void> {
  await brokerApi.placeOrder({ symbol: 'AAPL', qty: 10, side: 'buy' })
}
```

The Oracle gate is separate from trading logic — you can swap the broker without touching the gate.

## Multi-exchange support

To monitor multiple exchanges simultaneously:

```ts
const MICS = ['XNYS', 'XLON', 'XJPX']
const results = await Promise.all(MICS.map(mic => isMarketOpen(mic)))
```

Or use `client.getBatch(['XNYS', 'XLON', 'XJPX'])` for a single authenticated request.

## License

MIT
