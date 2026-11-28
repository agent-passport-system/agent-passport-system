import type { AuthorityBudgetReserver, VerifiedAuthorityChain, AuthorityDelegationV1 } from '../../src/index.js'
import { InMemoryAuthorityBudgetLedger } from '../../src/index.js'

declare const ledger: InMemoryAuthorityBudgetLedger
declare const chain: VerifiedAuthorityChain
declare const raw: AuthorityDelegationV1[]
// @ts-expect-error Prior verification is required.
ledger.reserve(raw, 'a'.repeat(64), 'unit', '1')
// @ts-expect-error Registered data is deeply readonly.
chain.records[0].authority.scope.grants.push('new:grant')
// @ts-expect-error Registered data is deeply readonly.
chain.records[0].authority.spend.mode = 'unbounded'
// @ts-expect-error Context is readonly.
chain.context.validUntil = 'later'
const custom: AuthorityBudgetReserver = {
  reserve(handle: VerifiedAuthorityChain) { return ledger.reserve(handle, 'a'.repeat(64), 'unit', '1') },
}
void custom
