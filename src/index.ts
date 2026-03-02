/**
 * trading-bot-starter — minimal Oracle-gated trading bot template.
 *
 * This template demonstrates the correct fail-closed pattern for any
 * automated trading system that uses Headless Oracle for market state.
 *
 * Run:
 *   npm install
 *   ORACLE_API_KEY=ok_live_... npm start
 *
 * What this shows:
 *   1. Fetch a signed receipt before every trade decision
 *   2. Verify the Ed25519 signature (catches replay attacks and MITM)
 *   3. Treat UNKNOWN as CLOSED — halt on any ambiguity
 *   4. Check expires_at — never act on a stale receipt
 *   5. Log the receipt_id — every trade decision is auditable
 */

import { verify }        from '@headlessoracle/verify'
import { OracleClient }  from '@headlessoracle/client'

// ── Config ────────────────────────────────────────────────────────────────────

const API_KEY    = process.env.ORACLE_API_KEY   ?? ''
const PUBLIC_KEY = process.env.ORACLE_PUBLIC_KEY ?? '03dc27993a2c90856cdeb45e228ac065f18f69f0933c917b2336c1e75712f178'
const MIC        = process.env.EXCHANGE_MIC     ?? 'XNYS'
const INTERVAL_MS = 30_000  // Poll every 30 seconds

if (!API_KEY) {
  console.error('ORACLE_API_KEY is required. Get one at https://headlessoracle.com')
  process.exit(1)
}

const client = new OracleClient({ apiKey: API_KEY })

// ── Core gate — call this before every trade decision ─────────────────────────

/**
 * Returns true only if the market is verifiably OPEN.
 * Any other result (CLOSED, HALTED, UNKNOWN, expired, invalid sig) returns false.
 *
 * This function is intentionally conservative:
 *   - A network error → false (fail-closed)
 *   - An invalid signature → false (tamper-detection)
 *   - An expired receipt → false (no stale state)
 *   - UNKNOWN status → false (oracle internal error)
 */
async function isMarketOpen(mic: string): Promise<{ open: boolean; receiptId: string; status: string }> {
  let receipt: Awaited<ReturnType<typeof client.getStatus>>

  try {
    receipt = await client.getStatus(mic)
  } catch (err) {
    console.error(`[oracle] fetch failed for ${mic}:`, err)
    return { open: false, receiptId: 'NONE', status: 'FETCH_ERROR' }
  }

  // Verify the Ed25519 signature — skip network call by providing public key directly
  const result = await verify(receipt, { publicKey: PUBLIC_KEY })
  if (!result.valid) {
    console.error(`[oracle] signature invalid for ${mic}: ${result.reason}`)
    return { open: false, receiptId: receipt.receipt_id, status: `SIG_INVALID:${result.reason}` }
  }

  // Check TTL — should never be expired in normal operation, but check anyway
  if (new Date(receipt.expires_at) < new Date()) {
    console.error(`[oracle] receipt expired for ${mic}: ${receipt.expires_at}`)
    return { open: false, receiptId: receipt.receipt_id, status: 'EXPIRED' }
  }

  return {
    open:      receipt.status === 'OPEN',
    receiptId: receipt.receipt_id,
    status:    receipt.status,
  }
}

// ── Stub: replace this with your actual trading logic ─────────────────────────

async function executeTrade(mic: string): Promise<void> {
  // TODO: implement your trading logic here
  // This function should only be called after isMarketOpen() returns true.
  console.log(`[bot] executing trade for ${mic} at ${new Date().toISOString()}`)
  console.log(`[bot] TODO: connect to broker API and place order`)
}

// ── Main loop ─────────────────────────────────────────────────────────────────

async function tick(): Promise<void> {
  const { open, receiptId, status } = await isMarketOpen(MIC)

  console.log(`[oracle] ${MIC} status=${status} open=${open} receipt=${receiptId}`)

  if (!open) {
    console.log(`[bot] market not open (${status}) — skipping trade`)
    return
  }

  // Market is verifiably open — safe to proceed
  try {
    await executeTrade(MIC)
  } catch (err) {
    // Errors in trading logic do not affect the oracle gate
    console.error(`[bot] trade error:`, err)
  }
}

console.log(`[bot] starting — exchange=${MIC} interval=${INTERVAL_MS}ms`)
console.log(`[bot] public key: ${PUBLIC_KEY}`)

// Run immediately, then on interval
tick()
const timer = setInterval(tick, INTERVAL_MS)

// Graceful shutdown
process.on('SIGINT',  () => { clearInterval(timer); console.log('\n[bot] stopped'); process.exit(0) })
process.on('SIGTERM', () => { clearInterval(timer); console.log('\n[bot] stopped'); process.exit(0) })
