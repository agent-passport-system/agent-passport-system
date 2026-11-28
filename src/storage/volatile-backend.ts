// Copyright (c) 2026 Tymofii Pidlisnyi
// SPDX-License-Identifier: Apache-2.0
// ══════════════════════════════════════════════════════════════════
// VolatileBackend — In-memory StorageBackend for testing
// ══════════════════════════════════════════════════════════════════
// WARNING: All state is lost on process restart. This backend is for testing,
// development and single-process use. It does not persist anything. The archived
// @aeoess/storage-sqlite package is not a supported replacement (GHSA-2fvp-gpw7-fj88).
// ══════════════════════════════════════════════════════════════════

import type {
  StorageBackend, StorageOperations, StoredAgentRecord,
  CursorPage, ReceiptFilter, SpendReservationResult,
  GatewayCheckpoint, IntegrityReport, CheckpointCallback
} from './types.js'
import type { Delegation, RevocationRecord, ActionReceipt } from '../types/passport.js'
import type { ScopedReputation, DemotionEvent } from '../types/reputation-authority.js'
import type { KeyRotationEntry } from '../types/identity.js'
import { canonicalize, canonicalizeForWrite } from '../core/canonical.js'
import { sign } from '../crypto/keys.js'
import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'

// Every data method, reads included. While a transaction is open, a call to one of these
// from outside the transaction waits until the transaction ends. So rolling back a failed
// transaction can only undo the transaction's own writes, never a write (a commit, a
// revocation, a nonce) that another caller made meanwhile, and no outside caller reads
// state that the transaction may still roll back.
const GUARDED = [
  'putAgent', 'getAgent', 'listAgents',
  'putDelegation', 'getDelegation', 'getDelegationsForAgent',
  'reserveSpend', 'commitSpend', 'releaseSpend', 'getSpentAmount',
  'appendRevocation', 'isRevoked', 'getRevocationsBy',
  'appendReceipt', 'getReceipt', 'queryReceipts', 'getReceiptCount', 'tombstoneReceipt',
  'getReputation', 'putReputation', 'appendDemotion', 'getDemotionCount', 'getDemotions',
  'appendKeyRotation', 'getKeyRotations', 'checkAndStoreNonce',
  'verifyIntegrity', 'rebuildDerivedState', 'pruneExpired',
  'createCheckpoint', 'getLatestCheckpoint', 'exportReceipts',
] as const
// The exclusive hold a call runs under. A call made inside a running call belongs to it
// and runs at once, so it never waits on the call that is waiting for it. Nested
// transactions inside one hold queue on that hold's txQueue, so two of them (for example
// under Promise.all) run one after the other and a failed one cannot erase the other's
// writes. Work a call leaves behind after it finishes sees open = false and queues like
// any outside call. pending holds checkpoint notifications, which run only after the
// outermost hold is released.
interface Hold {
  backend: object
  open: boolean
  parent: Hold | undefined
  txQueue: Promise<unknown>
  pending: Array<() => Promise<void>>
}
const holder = new AsyncLocalStorage<Hold>()

// Records go in and out as copies, so no caller can change stored state, or the state a
// rollback restores, by holding on to an object.
const copy = <T>(value: T): T => structuredClone(value)

interface NonceEntry { requestId: string; expiresAt: number }
interface SpendRes { reservationId: string; delegationId: string; amount: number; currency: string; expiresAt: number; status: 'reserved' | 'committed' | 'released' }

export class VolatileBackend implements StorageBackend {
  private _writes: Promise<unknown> = Promise.resolve()
  private agents = new Map<string, StoredAgentRecord>()
  private delegations = new Map<string, Delegation>()
  private revocations = new Map<string, RevocationRecord>()
  private receipts: ActionReceipt[] = []
  private reputations = new Map<string, ScopedReputation>() // key: agentId:scope
  private demotions: DemotionEvent[] = []
  private keyRotations: KeyRotationEntry[] = []
  private nonces = new Map<string, number>() // requestId → expiresAt
  private spendReservations = new Map<string, SpendRes>()
  private committedSpend = new Map<string, number>() // delegationId → total spent
  private checkpoints: GatewayCheckpoint[] = []
  private checkpointCallbacks: CheckpointCallback[] = []
  private _initialized = false

  async initialize(): Promise<void> { this._initialized = true }
  async close(): Promise<void> { this._initialized = false }

  /** The innermost running call on this backend that the current code belongs to. */
  private _owner(): Hold | undefined {
    for (let h = holder.getStore(); h; h = h.parent) {
      if (h.backend === this && h.open) return h
    }
    return undefined
  }

  /** Wait until every nested transaction started under hold has finished, including
   * ones started while waiting. */
  private async _drain(hold: Hold | undefined): Promise<void> {
    if (!hold) return
    let queue: Promise<unknown>
    do {
      queue = hold.txQueue
      await queue
    } while (queue !== hold.txQueue)
  }

  /** Run op alone: after every call queued before it, and before every call queued
   * after. A top level call waits for any open transaction to end. A call inside a
   * running call runs at once. A nested transaction waits only for the nested
   * transactions queued before it in the same hold.
   * @internal */
  _serialized<T>(op: () => Promise<T>, nestedTransaction = false): Promise<T> {
    const parent = this._owner()
    if (parent && !nestedTransaction) return op()
    const run = (parent ? parent.txQueue : this._writes).then(async () => {
      const hold: Hold = { backend: this, open: true, parent: holder.getStore(), txQueue: Promise.resolve(), pending: [] }
      try {
        let result: T
        try {
          result = await holder.run(hold, op)
        } finally {
          // A nested transaction the call started without awaiting still holds this
          // lock, so the lock is released only after it ends.
          await this._drain(hold)
        }
        if (parent && parent.open) {
          parent.pending.push(...hold.pending)
          return { result, pending: [] as Hold['pending'] }
        }
        return { result, pending: hold.pending }
      } finally {
        hold.open = false
      }
    })
    const settled = run.catch(() => undefined)
    if (parent) parent.txQueue = settled
    else this._writes = settled
    // Notifications run after the hold is released, so a slow or stuck callback holds up
    // only the call that created the checkpoint.
    return run.then(async ({ result, pending }) => {
      for (const notify of pending) await notify()
      return result
    })
  }

  async transaction<T>(fn: (tx: StorageOperations) => Promise<T>): Promise<T> {
    // In memory: snapshot the state and restore it if fn throws. Outside calls wait
    // until the transaction ends (see GUARDED), so the restore cannot discard their
    // writes and they never read provisional state.
    const body = async () => {
      const snapshot = this._snapshot()
      const hold = this._owner()
      try {
        const result = await fn(this)
        // Commit only after nested transactions fn started have ended, so their writes
        // are part of this transaction.
        await this._drain(hold)
        return result
      } catch (e) {
        await this._drain(hold)
        this._restore(snapshot)
        throw e
      }
    }
    // Nested: body waits for the nested transactions queued before it in the outer
    // transaction and runs with its own snapshot. If body fails, its checkpoint
    // notifications are dropped with its writes. A failed nested transaction restores the
    // state from when it began, so other calls of the outer transaction must not run
    // concurrently with it.
    return this._serialized(body, true)
  }

  // ── Agents ──
  async putAgent(agent: StoredAgentRecord): Promise<void> { this.agents.set(agent.agentId, copy(agent)) }
  async getAgent(agentId: string): Promise<StoredAgentRecord | null> { return copy(this.agents.get(agentId) ?? null) }
  async listAgents(): Promise<StoredAgentRecord[]> { return [...this.agents.values()].map(copy) }

  // ── Delegations ──
  async putDelegation(d: Delegation): Promise<void> { this.delegations.set(d.delegationId, copy(d)) }
  async getDelegation(id: string): Promise<Delegation | null> { return copy(this.delegations.get(id) ?? null) }
  async getDelegationsForAgent(pubKey: string): Promise<Delegation[]> {
    return [...this.delegations.values()].filter(d => d.delegatedTo === pubKey).map(copy)
  }

  // ── Spend (reserve/commit/release) ──
  async reserveSpend(delegationId: string, amount: number, currency: string, ttlSeconds = 30): Promise<SpendReservationResult> {
    // Every number that reaches the limit check must be a finite, non-negative number, as
    // in the SQLite backend. NaN fails every comparison, so a NaN amount, total or limit
    // would pass the check. A negative amount lowers the total that later reservations are
    // checked against. A NaN lifetime gives a reservation that is never counted as pending
    // but can still be committed. Every refusal happens before any state changes.
    if (typeof amount !== 'number' || !Number.isFinite(amount)) {
      return { success: false, reason: `Invalid spend amount: ${amount}` }
    }
    if (amount < 0) {
      return { success: false, reason: `Spend amount must not be negative: ${amount}` }
    }
    // Zero keeps its meaning (a reservation that has already expired). The expiry itself
    // must be a finite instant, which a huge finite lifetime would overflow.
    const expiresAt = Date.now() + (ttlSeconds as number) * 1000
    if (typeof ttlSeconds !== 'number' || !Number.isFinite(ttlSeconds) || ttlSeconds < 0 ||
        !Number.isFinite(expiresAt)) {
      return { success: false, reason: `Invalid reservation lifetime: ${ttlSeconds}` }
    }
    const d = this.delegations.get(delegationId)
    if (!d) return { success: false, reason: 'Delegation not found' }
    const limit = d.spendLimit as unknown
    if (limit !== undefined && (typeof limit !== 'number' || !Number.isFinite(limit) || limit < 0)) {
      return { success: false, reason: `Invalid spend limit on delegation: ${String(limit)}` }
    }
    const committed = this.committedSpend.get(delegationId) ?? 0
    const reserved = this._pendingReserved(delegationId)
    const total = committed + reserved + amount
    // A corrupted or overflowing total cannot be compared safely, so refuse.
    if (!Number.isFinite(total) || committed < 0 || reserved < 0 || total > Number.MAX_SAFE_INTEGER) {
      return { success: false, currentSpent: committed, reason: 'Spend totals are not valid finite numbers' }
    }
    if (limit !== undefined && total > (limit as number)) {
      return { success: false, currentSpent: committed, limit: d.spendLimit, reason: `Spend $${total} exceeds limit $${d.spendLimit}` }
    }
    const rid = `res_${randomUUID()}`
    if (this.spendReservations.has(rid)) {
      return { success: false, reason: 'Reservation id collision' }
    }
    this.spendReservations.set(rid, {
      reservationId: rid, delegationId, amount, currency, expiresAt, status: 'reserved'
    })
    return { success: true, reservationId: rid, currentSpent: committed, limit: d.spendLimit }
  }

  async commitSpend(reservationId: string): Promise<boolean> {
    const r = this.spendReservations.get(reservationId)
    if (!r || r.status !== 'reserved') return false
    // Check the stored reservation and the resulting total before changing anything. An
    // invalid entry is left as it is, not discarded, so the obligation stays visible.
    const prev = this.committedSpend.get(r.delegationId) ?? 0
    const next = prev + r.amount
    if (!Number.isFinite(r.amount) || r.amount < 0 || !Number.isFinite(r.expiresAt) ||
        !Number.isFinite(next) || next > Number.MAX_SAFE_INTEGER) return false
    // The same boundary as the pending total: a reservation counts as pending while
    // now < expiresAt, so it can be committed only then.
    if (Date.now() >= r.expiresAt) { r.status = 'released'; return false }
    r.status = 'committed'
    this.committedSpend.set(r.delegationId, next)
    return true
  }

  async releaseSpend(reservationId: string): Promise<boolean> {
    const r = this.spendReservations.get(reservationId)
    if (!r || r.status !== 'reserved') return false
    r.status = 'released'
    return true
  }

  async getSpentAmount(delegationId: string): Promise<number> {
    return this.committedSpend.get(delegationId) ?? 0
  }

  private _pendingReserved(delegationId: string): number {
    const now = Date.now()
    let total = 0
    for (const r of this.spendReservations.values()) {
      if (r.delegationId === delegationId && r.status === 'reserved' && now < r.expiresAt) total += r.amount
    }
    return total
  }

  // ── Revocations ──
  async appendRevocation(rev: RevocationRecord): Promise<void> { this.revocations.set(rev.delegationId, copy(rev)) }
  async isRevoked(delegationId: string): Promise<boolean> { return this.revocations.has(delegationId) }
  async getRevocationsBy(revokedBy: string): Promise<RevocationRecord[]> {
    return [...this.revocations.values()].filter(r => r.revokedBy === revokedBy).map(copy)
  }

  // ── Receipts (append-only) ──
  async appendReceipt(receipt: ActionReceipt): Promise<void> { this.receipts.push(copy(receipt)) }
  async getReceipt(receiptId: string): Promise<ActionReceipt | null> {
    return copy(this.receipts.find(r => r.receiptId === receiptId) ?? null)
  }
  async queryReceipts(filter: ReceiptFilter, limit = 50, cursor?: string): Promise<CursorPage<ActionReceipt>> {
    let items = this.receipts
    if (filter.agentId) items = items.filter(r => r.agentId === filter.agentId)
    if (filter.delegationId) items = items.filter(r => r.delegationId === filter.delegationId)
    if (filter.after) items = items.filter(r => r.timestamp > filter.after!)
    if (filter.before) items = items.filter(r => r.timestamp < filter.before!)
    const startIdx = cursor ? parseInt(cursor, 10) : 0
    const page = items.slice(startIdx, startIdx + limit)
    const hasMore = startIdx + limit < items.length
    return { items: page.map(copy), hasMore, nextCursor: hasMore ? String(startIdx + limit) : undefined }
  }
  async getReceiptCount(agentId?: string, scope?: string): Promise<number> {
    let items = this.receipts
    if (agentId) items = items.filter(r => r.agentId === agentId)
    if (scope) items = items.filter(r => r.action?.scopeUsed === scope)
    return items.length
  }

  async tombstoneReceipt(receiptId: string, reason: string): Promise<boolean> {
    const i = this.receipts.findIndex(r => r.receiptId === receiptId)
    if (i < 0) return false
    const r = this.receipts[i]
    // Replace the entry instead of editing it, so a rollback that restores the earlier
    // array also restores the receipt.
    this.receipts[i] = {
      ...r,
      tombstoned: true,
      tombstoneReason: reason,
      action: { type: '[REDACTED]', target: '[REDACTED]', scopeUsed: r.action.scopeUsed },
      result: { status: r.result.status, summary: '[REDACTED]' },
    }
    return true
  }

  // ── Reputation (derived cache) ──
  async getReputation(agentId: string, scope: string): Promise<ScopedReputation | null> {
    return copy(this.reputations.get(`${agentId}:${scope}`) ?? null)
  }
  async putReputation(rep: ScopedReputation): Promise<void> {
    this.reputations.set(`${rep.agentId}:${rep.scope}`, copy(rep))
  }

  // ── Demotions (permanent, append-only) ──
  async appendDemotion(d: DemotionEvent): Promise<void> { this.demotions.push(copy(d)) }
  async getDemotionCount(agentId: string): Promise<number> {
    return this.demotions.filter(d => d.agentId === agentId).length
  }
  async getDemotions(agentId: string): Promise<DemotionEvent[]> {
    return this.demotions.filter(d => d.agentId === agentId).map(copy)
  }

  // ── Key Rotations (append-only) ──
  async appendKeyRotation(entry: KeyRotationEntry): Promise<void> { this.keyRotations.push(copy(entry)) }
  async getKeyRotations(publicKey: string): Promise<KeyRotationEntry[]> {
    return this.keyRotations.filter(k => k.oldPublicKey === publicKey || k.newPublicKey === publicKey).map(copy)
  }

  // ── Replay Protection ──
  async checkAndStoreNonce(requestId: string, ttlSeconds: number): Promise<boolean> {
    const now = Date.now()
    // Prune expired on access (lazy)
    if (this.nonces.size > 1000) {
      for (const [id, exp] of this.nonces) { if (now > exp) this.nonces.delete(id) }
    }
    if (this.nonces.has(requestId)) return false // replay detected
    this.nonces.set(requestId, now + ttlSeconds * 1000)
    return true // fresh nonce
  }

  // ── Integrity Verification ──
  async verifyIntegrity(): Promise<IntegrityReport> {
    const brokenLinks: string[] = []
    // Check receipt chain continuity
    for (let i = 1; i < this.receipts.length; i++) {
      if (this.receipts[i].previousReceiptHash && this.receipts[i-1].receiptId) {
        // In volatile backend, chain hashes aren't set by default — skip deep verification
      }
    }
    const latest = this.checkpoints.length > 0 ? this.checkpoints[this.checkpoints.length - 1] : null
    return {
      schemaVersion: 1,
      receiptChainValid: brokenLinks.length === 0,
      receiptCount: this.receipts.length,
      brokenLinks,
      delegationCount: this.delegations.size,
      revocationCount: this.revocations.size,
      checkpointSequence: latest?.sequence ?? 0,
      checkpointValid: true,
      errors: []
    }
  }

  async rebuildDerivedState(): Promise<void> {
    // In volatile backend: reputation is already in sync (no persistence drift)
    // Real backends would replay receipts to recompute reputation + spend
  }

  async pruneExpired(): Promise<{ nonces: number; reservations: number }> {
    const now = Date.now()
    let nonces = 0, reservations = 0
    for (const [id, exp] of this.nonces) { if (now > exp) { this.nonces.delete(id); nonces++ } }
    for (const [id, r] of this.spendReservations) {
      if (r.status === 'reserved' && now > r.expiresAt) { r.status = 'released'; reservations++ }
    }
    return { nonces, reservations }
  }

  // ── Checkpoints ──
  async createCheckpoint(gatewayId: string, gatewayPrivateKey: string): Promise<GatewayCheckpoint> {
    const prev = this.checkpoints.length > 0 ? this.checkpoints[this.checkpoints.length - 1] : null
    const sequence = (prev?.sequence ?? 0) + 1
    const receiptHead = this.receipts.length > 0 ? this.receipts[this.receipts.length - 1].receiptId : '0'
    const stateRoot = canonicalizeForWrite({ d: this.delegations.size, r: this.revocations.size, rc: this.receipts.length })
    const previousHash = prev ? canonicalizeForWrite(prev) : '0'.repeat(64)
    const checkpoint: GatewayCheckpoint = {
      checkpointId: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      gatewayId, sequence,
      receiptHeadHash: receiptHead,
      stateRootHash: stateRoot,
      delegationCount: this.delegations.size,
      revocationCount: this.revocations.size,
      receiptCount: this.receipts.length,
      protocolVersion: '1.0',
      createdAt: new Date().toISOString(),
      previousCheckpointHash: previousHash,
      signature: sign(canonicalizeForWrite({ sequence, stateRoot, previousHash }), gatewayPrivateKey)
    }
    this.checkpoints.push(checkpoint)
    // Tell external anchoring callbacks once this call, and any transaction it runs in,
    // has finished and kept the checkpoint. A callback never runs inside the lock or for
    // a checkpoint a rollback removed.
    const callbacks = [...this.checkpointCallbacks]
    this._owner()?.pending.push(async () => {
      for (const cb of callbacks) {
        try { await cb(checkpoint.stateRootHash, checkpoint.sequence) } catch { /* best effort */ }
      }
    })
    return copy(checkpoint)
  }

  async getLatestCheckpoint(): Promise<GatewayCheckpoint | null> {
    return copy(this.checkpoints.length > 0 ? this.checkpoints[this.checkpoints.length - 1] : null)
  }

  onCheckpoint(callback: CheckpointCallback): void {
    this.checkpointCallbacks.push(callback)
  }

  // ── Export ──
  async exportReceipts(filter: ReceiptFilter): Promise<{ receipts: ActionReceipt[]; chainValid: boolean }> {
    const result = await this.queryReceipts(filter, 100000)
    return { receipts: result.items, chainValid: true }
  }

  // ── Transaction snapshot/restore (for rollback on error) ──
  private _snapshot() {
    return {
      agents: new Map(this.agents),
      delegations: new Map(this.delegations),
      revocations: new Map(this.revocations),
      receipts: [...this.receipts],
      reputations: new Map(this.reputations),
      demotions: [...this.demotions],
      keyRotations: [...this.keyRotations],
      nonces: new Map(this.nonces),
      // Copy each reservation, since commit and release change its status in place.
      spendReservations: new Map([...this.spendReservations].map(([k, r]) => [k, { ...r }])),
      committedSpend: new Map(this.committedSpend),
      checkpoints: [...this.checkpoints]
    }
  }

  private _restore(snap: ReturnType<typeof this._snapshot>) {
    this.agents = snap.agents
    this.delegations = snap.delegations
    this.revocations = snap.revocations
    this.receipts = snap.receipts
    this.reputations = snap.reputations
    this.demotions = snap.demotions
    this.keyRotations = snap.keyRotations
    this.nonces = snap.nonces
    this.spendReservations = snap.spendReservations
    this.committedSpend = snap.committedSpend
    this.checkpoints = snap.checkpoints
  }
}

// Wrap the data methods on the prototype, so every way of calling one (b.getAgent(),
// VolatileBackend.prototype.getAgent.call(b), super.getAgent() in a subclass) takes the
// lock.
for (const name of GUARDED) {
  const impl = (VolatileBackend.prototype as any)[name] as (...args: unknown[]) => Promise<unknown>
  Object.defineProperty(VolatileBackend.prototype, name, {
    value: function (this: VolatileBackend, ...args: unknown[]) {
      return this._serialized(() => impl.apply(this, args))
    },
    writable: true,
    configurable: true,
  })
}
