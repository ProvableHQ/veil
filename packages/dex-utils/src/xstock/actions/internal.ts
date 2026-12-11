import type { Client } from '@provablehq/veil-core'
import type { XstockContext } from '../internal/context.js'

/**
 * Describes the client an xStock action accepts: a transport that names the Aleo network, plus
 * the authority wiring that xstockActions attaches.
 * @property transport Transport whose configured network selects the token binding.
 * @property xstock Authority wiring from xstockActions; absent on a client that was not extended.
 * @example
 * const client: XstockActionClient = createPublicClient({ transport }).extend(xstockActions({ baseUrl }))
 */
export type XstockActionClient = Pick<Client, 'transport'> & { xstock?: XstockContext }

/** Resolves the authority wiring and the client's Aleo network for one action call. */
export function resolveXstock(client: XstockActionClient, override: XstockContext | undefined): { context: XstockContext; network: 'mainnet' | 'testnet' } {
  const context = override ?? client.xstock
  if (!context) {
    throw new Error('No xStock authority configured; extend the client with xstockActions({ baseUrl }) or pass xstock')
  }
  // The network always comes from the transport, so a reading cannot disagree with the client.
  const network: string | null | undefined = client.transport?.config.network
  if (network !== 'mainnet' && network !== 'testnet') throw new Error('xStock actions require a transport with an explicit mainnet or testnet network')
  return { context, network }
}

/** Normalizes a program id or program/index pair to the registry's canonical token key. */
export function xstockTokenKey(token: string): string {
  if (typeof token !== 'string' || !/^[a-z0-9_]+\.aleo(?:\/(?:0|[1-9]\d*))?$/.test(token)) {
    throw new Error('Expected an Aleo token program such as shield_arc22_nvdax.aleo, optionally with a /index suffix')
  }
  return token.includes('/') ? token : `${token}/0`
}
