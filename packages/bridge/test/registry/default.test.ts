import { describe, expect, it } from 'vitest'
import { DEFAULT_BRIDGE_REGISTRY } from '../../src/registry/default.js'
import { validateBridgeRegistry } from '../../src/registry/validate.js'
import { BridgeError } from '../../src/errors/bridgeErrors.js'

describe('DEFAULT_BRIDGE_REGISTRY', () => {
  it('uses a distinct version for mainnet private Hyperlane routes', () => {
    expect(DEFAULT_BRIDGE_REGISTRY.version).toBe('2026-12-23.hyperlane-private-mainnet.1')
  })

  it('enables private Hyperlane metadata for every active mainnet non-ALEO route and keeps ALEO public-only', () => {
    const hyperlane = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) => route.protocol === 'hyperlane' && route.environment === 'mainnet')
    const activeNonAleo = hyperlane.filter((route) => route.availability === 'active')
    expect(activeNonAleo).toHaveLength(34)
    for (const route of activeNonAleo) {
      expect(route.sourceAssetId).not.toBe('aleo/aleo')
      expect(route.destinationAssetId).not.toBe('aleo/aleo')
      if (route.destinationAssetId.startsWith('aleo/')) {
        expect(route.metadata, route.id).toMatchObject({
          privateMintEncoding: 'address_commitment_v1',
          privateMintAbi: 'claim_private_v1',
          privateMintMapping: 'claimable',
          privateMintFreezelistProgram: 'shield_arc22_freezelist.aleo',
        })
      } else {
        expect(route.metadata, route.id).toMatchObject({
          aleoPrivateTransferAbi: 'transfer_remote_private_v1',
          aleoPrivateTransferFeeMapping: 'private_transfer_fee_bps__',
          aleoPrivateTransferFeeKey: 'false',
          aleoPrivateTransferExecutionVerified: true,
          aleoPrivateTransferFreezelistProgram: 'shield_arc22_freezelist.aleo',
          aleoPrivateTransferPauseMapping: 'bridge_pause',
          aleoPrivateTransferPauseKey: 'true',
        })
      }
    }
    const aleoRoutes = hyperlane.filter((route) => route.sourceAssetId === 'aleo/aleo' || route.destinationAssetId === 'aleo/aleo')
    expect(aleoRoutes).toHaveLength(8)
    for (const route of aleoRoutes) {
      expect(route.metadata?.privateMintEncoding, route.id).toBeUndefined()
      expect(route.metadata?.aleoPrivateTransferAbi, route.id).toBeUndefined()
    }
  })

  it.each([
    ['ethereum', 1, 0, '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'],
    ['base', 8453, 6, '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'],
    ['arbitrum', 42161, 3, '0xaf88d065e77c8cC2239327C5EDb3A432268e5831'],
  ])('pins the %s native-USDC CCTP V2 deployment to Arc', (chain, chainId, domain, token) => {
    expect(DEFAULT_BRIDGE_REGISTRY.chains.find((entry) => entry.id === chain))
      .toMatchObject({ family: 'evm', environment: 'mainnet', protocolDomains: { cctp: domain } })
    expect(DEFAULT_BRIDGE_REGISTRY.chains.find((entry) => entry.id === 'arc')?.protocolDomains?.cctp).toBe(26)
    expect(DEFAULT_BRIDGE_REGISTRY.assets.find((entry) => entry.id === `${chain}/usdc`))
      .toMatchObject({ decimals: 6, locator: { kind: 'evm-contract', value: token } })
    expect(DEFAULT_BRIDGE_REGISTRY.routes.find((entry) => entry.id === `cctp:${chain}/usdc->arc/usdc`))
      .toMatchObject({
        protocol: 'cctp', environment: 'mainnet', availability: 'active',
        source: 'https://developers.circle.com/cctp/references/contract-addresses',
        metadata: {
          sourceChainId: chainId, destinationChainId: 5042, sourceDomain: domain, destinationDomain: 26,
          tokenMessenger: '0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d',
          messageTransmitter: '0x81D40F21F12A8F0E3252Bccb954D722d4c464B64',
          attestationBaseUrl: 'https://iris-api.circle.com',
          deploymentReviewedAt: '2026-09-29',
          tokenSource: 'https://developers.circle.com/stablecoins/usdc-contract-addresses',
        },
      })
  })

  it('routes USDCx only through xReserve', () => {
    const usdcxRoutes = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) =>
      route.sourceAssetId.includes('usdcx') || route.destinationAssetId.includes('usdcx'))
    expect(usdcxRoutes.length).toBeGreaterThan(0)
    expect(usdcxRoutes.every((route) => route.protocol === 'xreserve')).toBe(true)
  })

  it('pins the Arc mainnet public-mint route', () => {
    const chain = DEFAULT_BRIDGE_REGISTRY.chains.find((entry) => entry.id === 'arc')
    const asset = DEFAULT_BRIDGE_REGISTRY.assets.find((entry) => entry.id === 'arc/usdc')
    const route = DEFAULT_BRIDGE_REGISTRY.routes.find((entry) =>
      entry.id === 'xreserve:arc/usdc->aleo/usdcx')

    expect(chain).toMatchObject({ family: 'evm', environment: 'mainnet', nativeCurrencySymbol: 'USDC', protocolDomains: { xreserve: 26 } })
    expect(asset).toMatchObject({ decimals: 6, locator: { kind: 'evm-contract', value: '0x3600000000000000000000000000000000000000' } })
    expect(route).toMatchObject({
      availability: 'active',
      sourceAssetId: 'arc/usdc',
      destinationAssetId: 'aleo/usdcx',
      metadata: {
        xReserveContract: '0x8888888199b2Df864bf678259607d6D5EBb4e3Ce',
        sourceChainId: 5042,
        sourceDomain: 26,
        remoteDomain: 10002,
        maxFeeAtomic: '100000',
        onchainReviewedAt: '2026-09-28',
      },
    })
  })

  it('routes the requested non-USDCx assets through Hyperlane', () => {
    for (const symbol of ['ETH', 'WBTC', 'USDT', 'SOL', 'BAT', 'USDG', 'ZEC', 'jitoSOL', 'NVDAx', 'HYPE', 'PAXG', 'TSLAx', 'SPYx', 'QQQx', 'ALEO', 'USAD']) {
      const assetIds = new Set(DEFAULT_BRIDGE_REGISTRY.assets
        .filter((asset) => asset.symbol === symbol)
        .map((asset) => asset.id))
      const routes = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) =>
        assetIds.has(route.sourceAssetId) || assetIds.has(route.destinationAssetId))
      expect(routes.length, symbol).toBeGreaterThan(0)
      expect(routes.every((route) => route.protocol === (route.sourceAssetId === 'bsc/aleo' || route.destinationAssetId === 'bsc/aleo' ? 'verulink' : 'hyperlane')), symbol).toBe(true)
    }
  })

  it('passes registry validation', () => {
    expect(validateBridgeRegistry(DEFAULT_BRIDGE_REGISTRY)).toBe(DEFAULT_BRIDGE_REGISTRY)
    expect(DEFAULT_BRIDGE_REGISTRY.routes[0]!.metadata?.xReserveContract)
      .toBe('0x8888888199b2Df864bf678259607d6D5EBb4e3Ce')
  })

  it('activates xReserve deposits and service-forwarded Aleo burns', () => {
    const xreserve = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) => route.protocol === 'xreserve')
    expect(xreserve.every((route) => route.availability === 'active')).toBe(true)
    expect(xreserve.every((route) => route.metadata?.ethereumDestinationDomain === 0)).toBe(true)
    expect(xreserve.every((route) => route.metadata?.arcDestinationDomain === 26)).toBe(true)
  })

  it('pins executable Ethereum Hyperlane routes to a reviewed registry commit', () => {
    const inboundAssets = new Set(['ethereum/eth', 'ethereum/wbtc', 'ethereum/usdt'])
    const inbound = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) =>
      route.protocol === 'hyperlane' && inboundAssets.has(route.sourceAssetId))
    expect(inbound.map((route) => route.sourceAssetId)).toEqual(expect.arrayContaining([
      'ethereum/eth',
      'ethereum/wbtc',
      'ethereum/usdt',
    ]))
    expect(inbound.every((route) => route.availability === 'active')).toBe(true)
    expect(inbound.every((route) =>
      route.metadata?.registryCommit === '2621c16f2db1ccb46643265c110dac5ca2c7c51a')).toBe(true)
  })

  it('registers BAT, USDG, and ZEC against their pinned Aleo and collateral deployments', () => {
    expect(DEFAULT_BRIDGE_REGISTRY.assets).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'aleo/bat', decimals: 18, locator: { kind: 'aleo-program', value: 'hyp_warp_token_bat_v2.aleo', tokenId: 'aleo1n6kjmle3t0prrwjgpwc87zytasmjdeud5rrwuuawk57ex85qr5fqcv8xzg' }, privacy: { kind: 'arc22', program: 'shield_arc22_bat.aleo', freezelistProgram: 'shield_arc22_freezelist.aleo' } }),
      expect.objectContaining({ id: 'aleo/usdg', decimals: 6, locator: { kind: 'aleo-program', value: 'hyp_warp_token_usdg_v2.aleo', tokenId: 'aleo1s4r80dv7pcggdnzsavjv45r54zjydl2jn64dejerpk6pgnfj5cysj7zzuu' }, privacy: { kind: 'arc22', program: 'shield_arc22_usdg.aleo', freezelistProgram: 'shield_arc22_freezelist.aleo' } }),
      expect.objectContaining({ id: 'aleo/zec', decimals: 8, locator: { kind: 'aleo-program', value: 'hyp_warp_token_zec_v2.aleo', tokenId: 'aleo1m3z3en2msfdk62yje9ty7fqydxeakgx0ec6ze672q86p2yxq0sqqyjr9jd' }, privacy: { kind: 'arc22', program: 'shield_arc22_zec.aleo', freezelistProgram: 'shield_arc22_freezelist.aleo' } }),
      expect.objectContaining({ id: 'ethereum/bat', locator: { kind: 'evm-contract', value: '0x0D8775F648430679A709E98d2b0Cb6250d2887EF' } }),
      expect.objectContaining({ id: 'ethereum/usdg', locator: { kind: 'evm-contract', value: '0xe343167631d89B6Ffc58B88d6b7fB0228795491D' } }),
      expect.objectContaining({ id: 'solana/bat', decimals: 8, locator: { kind: 'solana-mint', value: 'EPeUFDgHRxs9xxEPVaL6kfGQvCon7jmAWKVUHuux1Tpz' } }),
      expect.objectContaining({ id: 'solana/usdg', decimals: 6, locator: { kind: 'solana-mint', value: '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH' } }),
      expect.objectContaining({ id: 'solana/zec', decimals: 8, locator: { kind: 'solana-mint', value: 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS' } }),
    ]))

    const ethereumRoutes = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) =>
      ['hyperlane:ethereum/bat->aleo/bat', 'hyperlane:ethereum/usdg->aleo/usdg'].includes(route.id))
    expect(ethereumRoutes).toHaveLength(2)
    expect(ethereumRoutes.every((route) => route.availability === 'active')).toBe(true)
    expect(ethereumRoutes.every((route) =>
      route.metadata?.registryCommit === 'dd03567baf2a7c0a336c12a1e2b97272ca51ee9a')).toBe(true)
    expect(ethereumRoutes.map((route) => route.metadata?.routerAddress)).toEqual([
      '0x516e156e987175d74614cc2bC960f148A610f0b3',
      '0xe5A2cCf532919f93855F324c1F8a7996065f53Da',
    ])

    const additionalRoutes = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) =>
      /\/(bat|usdg|zec)(?:->|$)/.test(route.id) && !ethereumRoutes.includes(route))
    expect(additionalRoutes).toHaveLength(8)
    expect(additionalRoutes.every((route) => route.availability === 'active')).toBe(true)
    expect(additionalRoutes.every((route) => route.source?.includes('dd03567baf2a7c0a336c12a1e2b97272ca51ee9a'))).toBe(true)

    const solanaSourceRoutes = additionalRoutes.filter((route) => route.sourceAssetId.startsWith('solana/'))
    expect(solanaSourceRoutes).toHaveLength(3)
    expect(solanaSourceRoutes.map((route) => route.metadata)).toEqual(expect.arrayContaining([
      expect.objectContaining({ routerType: 'spl-collateral', collateralMintAddress: 'EPeUFDgHRxs9xxEPVaL6kfGQvCon7jmAWKVUHuux1Tpz', splTokenProgramAddress: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA' }),
      expect.objectContaining({ routerType: 'spl-collateral', collateralMintAddress: '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH', splTokenProgramAddress: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb' }),
      expect.objectContaining({ routerType: 'spl-collateral', collateralMintAddress: 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS', solanaSampleTransferSource: 'https://explorer.hyperlane.xyz/message/0x5f0236faa02b61ea3e8f4406bbd43b7b5b74cc4010574a1fcda47d1d092e3a3e' }),
    ]))
  })

  it('activates the fully reviewed Aleo-origin withdrawal routes', () => {
    const routeIds = new Set([
      'hyperlane:aleo/eth->ethereum/eth',
      'hyperlane:aleo/wbtc->ethereum/wbtc',
      'hyperlane:aleo/usdt->ethereum/usdt',
      'hyperlane:aleo/sol->solana/sol',
    ])
    const routes = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) => routeIds.has(route.id))
    expect(routes).toHaveLength(4)
    expect(routes.every((route) => route.availability === 'active')).toBe(true)
    expect(routes.every((route) => route.metadata?.aleoPlaceholderConfiguration === false)).toBe(true)
    expect(routes.every((route) => route.metadata?.aleoWithdrawalReviewedAt === '2026-08-26')).toBe(true)
    expect(routes.every((route) => route.metadata?.aleoHookManagerProgram === 'hyp_hook_manager.aleo')).toBe(true)
    expect(routes.map((route) => route.metadata?.aleoRouterProgram)).toEqual([
      'hyp_warp_token_eth_v2.aleo',
      'hyp_warp_token_wbtc_v2.aleo',
      'hyp_warp_token_usdt_v2.aleo',
      'hyp_warp_token_sol_v2.aleo',
    ])
  })

  it('keeps the unreviewed USAD withdrawal as a non-executable placeholder', () => {
    const route = DEFAULT_BRIDGE_REGISTRY.routes.find((entry) =>
      entry.id === 'hyperlane:aleo/usad->ethereum/usad')!
    expect(route).toMatchObject({ availability: 'metadata-required' })
    expect(route.metadata).toMatchObject({
      aleoPlaceholderConfiguration: true,
      aleoRouterProgram: 'hyp_warp_token_usad_v2.aleo',
    })
  })

  it('pins verified Aleo WBTC app metadata on the active withdrawal route', () => {
    const route = DEFAULT_BRIDGE_REGISTRY.routes.find((entry) =>
      entry.id === 'hyperlane:aleo/wbtc->ethereum/wbtc')!
    expect(route).toMatchObject({ availability: 'active' })
    expect(route.metadata).toMatchObject({
      aleoAppMetadataVerified: true,
      aleoProgramSource: 'https://explorer.provable.com/program/hyp_warp_token_wbtc_v2.aleo',
      aleoAppMetadataSource: 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_wbtc_v2.aleo/mapping/app_metadata/true',
      aleoAppMetadataReviewedAt: '2026-08-17',
      aleoProgramEdition: 0,
      aleoTokenType: '1',
      aleoTokenOwner: 'aleo14jauje2a5sncm9u5t3mt6qqv3eq2hatkddskccs0dvsy35a0x58q0d6f95',
      aleoIsm: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
      aleoHook: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
      aleoTokenId: '1505227928464760254508513036497943623956572091841806589002910775534260084309field',
      aleoRemoteRouterVerified: true,
      aleoRemoteRouterSource: 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_wbtc_v2.aleo/mapping/remote_routers/1u32',
      aleoDestinationDomain: 1,
      aleoRemoteRouterEvmAddress: '0x20CDC85778b732073F7EecEF3DF25c0d310f8772',
      aleoRemoteRouterGas: '68000',
      aleoAllowanceSpendersVerified: true,
      aleoUnusedAllowancesVerified: true,
      aleoAllowanceSpender0: 'aleo194tz0jmyq8rd9htvnqppqw4jqerk2p2zd8plzn3sxl06wcgsm5pq9fka74',
      aleoAllowanceAmount1: '0',
      aleoAllowanceAmount2: '0',
      aleoAllowanceAmount3: '0',
    })
  })

  it('pins verified Aleo ETH metadata and sample transaction on the active withdrawal route', () => {
    const route = DEFAULT_BRIDGE_REGISTRY.routes.find((entry) =>
      entry.id === 'hyperlane:aleo/eth->ethereum/eth')!
    expect(route).toMatchObject({ availability: 'active' })
    expect(route.metadata).toMatchObject({
      aleoAppMetadataVerified: true,
      aleoProgramSource: 'https://explorer.provable.com/program/hyp_warp_token_eth_v2.aleo',
      aleoProgramEdition: 0,
      aleoTokenType: '1',
      aleoTokenOwner: 'aleo1wq6f6qdqya44avznygz5hae40u3mjg64w0r93a4qfu4utpf8cg9q566f4r',
      aleoTokenId: '133188123661477349522757068766864658505569365361420630212878794317749195359field',
      aleoRemoteRouterVerified: true,
      aleoRemoteRouterSource: 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_eth_v2.aleo/mapping/remote_routers/1u32',
      aleoSampleTransferSource: 'https://explorer.provable.com/transaction/at1vu0yckkms887zkl3qz7plnncd56jtf5zeal4uj2808upsjkusy8q7yp9v8',
      aleoDestinationDomain: 1,
      aleoRemoteRouterEvmAddress: '0x38D447694f5c1f773ae3132cf93bF30B7Ec1Fa5A',
      aleoRemoteRouterGas: '44000',
      aleoAllowanceSpendersVerified: true,
      aleoUnusedAllowancesVerified: true,
    })
  })

  it('pins current USDT app metadata and the Ethereum router independently of the BSC sample', () => {
    const route = DEFAULT_BRIDGE_REGISTRY.routes.find((entry) =>
      entry.id === 'hyperlane:aleo/usdt->ethereum/usdt')!
    expect(route).toMatchObject({ availability: 'active' })
    expect(route.metadata).toMatchObject({
      aleoAppMetadataVerified: true,
      aleoProgramSource: 'https://explorer.provable.com/program/hyp_warp_token_usdt_v2.aleo',
      aleoProgramEdition: 1,
      aleoTokenOwner: 'aleo1l3gwacmjruxryy9c7c4fn0acyzprf29hucrvthw7f63lpyhd5y9srydq8z',
      aleoTokenId: '8295938150000417034830036849466229528602563851235385582732969109393809606969field',
      aleoLocalDecimals: 6,
      aleoRemoteDecimals: 18,
      aleoScale: '1000000000000',
      aleoRemoteRouterVerified: true,
      aleoDestinationDomain: 1,
      aleoRemoteRouterEvmAddress: '0x3C2064D78e4578E8F936E3db42aEF044E33FBF31',
      aleoRemoteRouterGas: '68000',
      aleoSampleTransferSource: 'https://explorer.provable.com/transaction/at19caeeee8v3xc4kfwen4tx89f0tnggrpjp0anrhq2ca3y82xr9q8qyz8a9r',
      aleoSampleTransferDestinationDomain: 56,
      aleoAllowanceSpendersVerified: true,
      aleoUnusedAllowancesVerified: true,
    })
  })

  it('pins current SOL metadata and the Solana router on the active withdrawal route', () => {
    const route = DEFAULT_BRIDGE_REGISTRY.routes.find((entry) =>
      entry.id === 'hyperlane:aleo/sol->solana/sol')!
    expect(route).toMatchObject({ availability: 'active' })
    expect(route.metadata).toMatchObject({
      aleoAppMetadataVerified: true,
      aleoProgramSource: 'https://explorer.provable.com/program/hyp_warp_token_sol_v2.aleo',
      aleoProgramEdition: 0,
      aleoTokenOwner: 'aleo1wr8rfr4ggedjxtg5e23s38zqkgy2j05uc9l8t4akjp5zcw3levpswkwk45',
      aleoTokenId: '6148061383892805373029428966764338809222769879628268522058032128225601478383field',
      aleoLocalDecimals: 9,
      aleoRemoteDecimals: 9,
      aleoRemoteRouterVerified: true,
      aleoDestinationDomain: 1399811149,
      aleoRemoteRouterSolanaAddress: '8YGT2pZwyZe94qBpGzWfY2TMEVcwaQ1bXAE7YAgpUaM7',
      aleoRemoteRouterGas: '300000',
      aleoSampleTransitionId: 'au15fg39h53h55tkj0nexrme3k6pvgxngxapcyajdhf06jcg3cyeugq5kd7hg',
      aleoAllowanceSpendersVerified: true,
      aleoUnusedAllowancesVerified: true,
    })
    expect(DEFAULT_BRIDGE_REGISTRY.chains.find((chain) => chain.id === 'solana')?.protocolDomains?.hyperlane)
      .toBe(1399811149)
    expect(DEFAULT_BRIDGE_REGISTRY.assets.find((asset) => asset.id === 'aleo/sol')?.locator)
      .toMatchObject({
        value: 'hyp_warp_token_sol_v2.aleo',
        tokenId: 'aleo1aa0zt0vg9uwknekpqeefkvad55swp7833wc5crp2prv0lm4djuxs5r7k6v',
      })
  })

  it('activates the reviewed Solana-origin SOL deposit route with its Sealevel metadata', () => {
    const routes = DEFAULT_BRIDGE_REGISTRY.getRoutes({ includeUnavailable: true })
    const route = routes.find((entry) => entry.id === 'hyperlane:solana/sol->aleo/sol')!
    expect(route.availability).toBe('active')
    expect(route.metadata).toMatchObject({
      warpProgramAddress: '8YGT2pZwyZe94qBpGzWfY2TMEVcwaQ1bXAE7YAgpUaM7',
      tokenPda: 'JDkpV5CsSbhyGhHhirC5DjGPTcuKWUVHtBZ5MFsgu3ZW',
      nativeCollateralPda: '8HY3hxmnrWwqEmcdwkSnfN9wEQFUkyiwZvU1vMbnXgbC',
      dispatchAuthorityPda: 'ATDttjggAZKyS19kcV6Rn56oMi49gDprZGckRou9vkkY',
      mailboxProgramAddress: 'E588QtVUvresuXq2KoNEwAmoifCzYGpRBdHByN9KQMbi',
      mailboxOutboxPda: 'BvZpTuYLAR77mPhH4GtvwEWUTs53GQqkgBNuXpCePVNk',
      igpProgramAddress: 'BhNcatUDC2D5JTyeaqrdSukiVFsEHK7e3hVmKMztwefv',
      igpProgramDataPda: '8Cv4PHJ6Cf3xY7dse7wYeZKtuQv9SAN6ujt5w22a2uho',
      igpAccount: 'JAvHW21tYXE9dtdG83DReqU2b4LUexFuCbtJT5tF8X6M',
      igpOverheadAccount: 'AkeHBbE5JkwVppujCQQ6WuxsVsJtruBAjUo6fDCFp6fF',
      splNoopProgramAddress: 'noopb9bkMVfRPU8AsbpTUg8AQkHtKwMYZiFUjNRtMmV',
      destinationDomain: 1634493807,
      destinationGasAmount: '464000',
      registryCommit: '418056e21734d26a7d14692e0ec5e902cc9e86bf',
      solanaConfigSource: 'https://github.com/hyperlane-xyz/hyperlane-registry/blob/418056e21734d26a7d14692e0ec5e902cc9e86bf/deployments/warp_routes/SOL/aleo-config.yaml',
    })
    expect(typeof route.metadata?.solanaReviewedAt).toBe('string')
    expect(Number.isNaN(Date.parse(route.metadata?.solanaReviewedAt as string))).toBe(false)
  })

  it('shares verified Aleo mailbox metadata across every Hyperlane route', () => {
    const routes = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) => route.protocol === 'hyperlane')
    expect(routes.length).toBeGreaterThan(0)
    for (const route of routes) {
      expect(route.metadata).toMatchObject({
        aleoMailboxStateVerified: true,
        aleoMailboxProgram: 'hyp_mailbox.aleo',
        aleoMailboxProgramEdition: 0,
        aleoMailboxLocalDomain: 1634493807,
        aleoMailboxObservedNonce: 170,
        aleoMailboxObservedProcessCount: 291,
        aleoMailboxDefaultIsm: 'aleo1yvf5kcsdgnescqq2lar83mms79yh3ugvc3y0mdnlgvx4lyh5zugqr9hptk',
        aleoMailboxDefaultHook: 'aleo194tz0jmyq8rd9htvnqppqw4jqerk2p2zd8plzn3sxl06wcgsm5pq9fka74',
        aleoMailboxRequiredHook: 'aleo1yxevh9qgxehej46j7vueplwjcpfdfml2dje3ey4ukzknx7wzasgqnxgq82',
        aleoMailboxDispatchProxy: 'aleo1sge9kmjzs3d8fqrscy4hwn7vf9vw4jcxe877lv0m2w8hay78lsxsqg975s',
        aleoMailboxOwner: 'aleo1ypf8xgvz560ukw25hufj3d77gx69pdcy70nssdfdxd97j80d7cqs98d7x8',
      })
    }
  })
})

describe('validateBridgeRegistry', () => {
  it('rejects dangling asset references', () => {
    expect(() => validateBridgeRegistry({
      ...DEFAULT_BRIDGE_REGISTRY,
      routes: [{
        ...DEFAULT_BRIDGE_REGISTRY.routes[0]!,
        sourceAssetId: 'missing/asset',
      }],
    })).toThrow(BridgeError)
  })

  it('rejects duplicate route ids', () => {
    const route = DEFAULT_BRIDGE_REGISTRY.routes[0]!
    expect(() => validateBridgeRegistry({
      ...DEFAULT_BRIDGE_REGISTRY,
      routes: [route, route],
    })).toThrow(/Duplicate bridge route id/)
  })

  it('rejects duplicate caller-facing asset keys on one chain', () => {
    const asset = DEFAULT_BRIDGE_REGISTRY.assets[0]!
    expect(() => validateBridgeRegistry({
      ...DEFAULT_BRIDGE_REGISTRY,
      assets: [asset, { ...asset, id: `${asset.id}-duplicate` }],
      routes: [],
    })).toThrow(/Duplicate bridge asset key/)
  })

  it('rejects malformed address validation expressions', () => {
    expect(() => validateBridgeRegistry({
      ...DEFAULT_BRIDGE_REGISTRY,
      assets: [{ ...DEFAULT_BRIDGE_REGISTRY.assets[0]!, addressValidationRegex: '[' }],
      routes: [],
    })).toThrow(/invalid address validation regex/)
  })

  it('rejects privacy capabilities on non-Aleo assets', () => {
    const asset = DEFAULT_BRIDGE_REGISTRY.assets.find((entry) => entry.id === 'ethereum/usdc')!
    expect(() => validateBridgeRegistry({
      ...DEFAULT_BRIDGE_REGISTRY,
      assets: DEFAULT_BRIDGE_REGISTRY.assets.map((entry) => entry.id === asset.id
        ? { ...entry, privacy: { kind: 'arc20' as const, program: 'arc20_usdc.aleo' } }
        : entry),
    })).toThrow(/privacy capability.*non-Aleo/i)
  })

  it('rejects privacy capabilities without a program id', () => {
    const asset = DEFAULT_BRIDGE_REGISTRY.assets.find((entry) => entry.id === 'aleo/sol')!
    expect(() => validateBridgeRegistry({
      ...DEFAULT_BRIDGE_REGISTRY,
      assets: DEFAULT_BRIDGE_REGISTRY.assets.map((entry) => entry.id === asset.id
        ? { ...entry, privacy: { ...entry.privacy!, program: '' } }
        : entry),
    })).toThrow(/privacy program/i)
  })

  it('rejects an active Solana-source Hyperlane route missing required Sealevel metadata', () => {
    const route = DEFAULT_BRIDGE_REGISTRY.routes.find(
      (entry) => entry.id === 'hyperlane:solana/sol->aleo/sol',
    )!
    const { igpAccount: _igpAccount, ...incompleteMetadata } = route.metadata!
    expect(() => validateBridgeRegistry({
      ...DEFAULT_BRIDGE_REGISTRY,
      routes: DEFAULT_BRIDGE_REGISTRY.routes.map((entry) =>
        entry.id === route.id ? { ...entry, metadata: incompleteMetadata } : entry),
    })).toThrow(/missing required Solana Hyperlane metadata/)
  })
})

describe('route pause sources', () => {
  const active = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) => route.availability === 'active')

  it('declares at least one on-chain pause flag on every active route', () => {
    expect(active.length).toBeGreaterThan(0)
    for (const route of active) {
      expect(route.pauseSources?.length, route.id).toBeGreaterThan(0)
    }
  })

  it('leaves placeholder routes without pause flags', () => {
    const placeholders = DEFAULT_BRIDGE_REGISTRY.routes.filter((route) => route.availability !== 'active')
    expect(placeholders.length).toBeGreaterThan(0)
    expect(placeholders.every((route) => route.pauseSources === undefined)).toBe(true)
  })

  it('keys every pause__ mapping under false and every pause or paused mapping under true', () => {
    for (const route of active) {
      for (const source of route.pauseSources ?? []) {
        if (source.kind !== 'aleo-mapping') continue
        if (route.protocol === 'verulink') {
          expect(source.mapping).toBe('status')
          expect(source.key).toContain('chain_id: 422842677816u128')
          continue
        }
        expect(source.key, `${route.id} ${source.program}`).toBe(source.mapping === 'pause__' ? 'false' : 'true')
        expect(['pause', 'paused', 'pause__']).toContain(source.mapping)
      }
    }
  })

  it('points each chain-scoped flag at a chain in the route environment', () => {
    for (const route of DEFAULT_BRIDGE_REGISTRY.routes) {
      for (const source of route.pauseSources ?? []) {
        const chain = DEFAULT_BRIDGE_REGISTRY.chains.find((entry) => entry.id === source.chainId)
        expect(chain?.environment, `${route.id} ${source.chainId}`).toBe(route.environment)
        expect(chain?.family).toBe(source.kind === 'aleo-mapping' ? 'aleo' : 'evm')
      }
    }
  })

  it('guards every Ethereum Hyperlane route with the Mailbox pausable for its direction', () => {
    const PAUSABLE_HOOK = '0x3A66Dc852e56d3748838b3C27CF381105b83705b'
    const PAUSABLE_ISM = '0x2D3F4dd71811c1bF27DD42f2003eC9dA2E43D770'
    const hyperlane = active.filter((route) => route.protocol === 'hyperlane')
    const ethereum = hyperlane.filter((route) => route.sourceAssetId.startsWith('ethereum/') || route.destinationAssetId.startsWith('ethereum/'))
    expect(ethereum.length).toBeGreaterThan(0)
    for (const route of ethereum) {
      const evm = (route.pauseSources ?? []).filter((source) => source.kind === 'evm-paused')
      // Outbound dispatch runs the PausableHook; inbound delivery runs the PausableIsm.
      const expected = route.sourceAssetId.startsWith('ethereum/') ? PAUSABLE_HOOK : PAUSABLE_ISM
      expect(evm, route.id).toEqual([{ chainId: 'ethereum', kind: 'evm-paused', address: expected }])
    }
    // Solana legs have no EVM contract to probe.
    for (const route of hyperlane.filter((route) => !ethereum.includes(route))) {
      expect((route.pauseSources ?? []).every((source) => source.kind === 'aleo-mapping'), route.id).toBe(true)
    }
  })

  it('pins the reviewed xReserve, Hyperlane, and CCTP flag locations', () => {
    const byId = (id: string) => DEFAULT_BRIDGE_REGISTRY.routes.find((route) => route.id === id)!.pauseSources
    expect(byId('xreserve:ethereum/usdc->aleo/usdcx')).toEqual([
      { chainId: 'ethereum', kind: 'evm-paused', address: '0x8888888199b2Df864bf678259607d6D5EBb4e3Ce' },
      { chainId: 'aleo', kind: 'aleo-mapping', program: 'usdcx_bridge_v2.aleo', mapping: 'paused', key: 'true' },
      { chainId: 'aleo', kind: 'aleo-mapping', program: 'usdcx_stablecoin.aleo', mapping: 'pause', key: 'true' },
    ])
    expect(byId('xreserve:aleo/usdcx->arc/usdc')?.[0]).toEqual(
      { chainId: 'arc', kind: 'evm-paused', address: '0x8888888199b2Df864bf678259607d6D5EBb4e3Ce' },
    )
    expect(byId('hyperlane:aleo/eth->ethereum/eth')).toEqual([
      { chainId: 'aleo', kind: 'aleo-mapping', program: 'hyp_warp_token_eth_v2.aleo', mapping: 'pause', key: 'true' },
      { chainId: 'aleo', kind: 'aleo-mapping', program: 'arc20_eth.aleo', mapping: 'pause__', key: 'false' },
      { chainId: 'ethereum', kind: 'evm-paused', address: '0x2D3F4dd71811c1bF27DD42f2003eC9dA2E43D770' },
    ])
    expect(byId('hyperlane:ethereum/eth->aleo/eth')).toEqual([
      { chainId: 'aleo', kind: 'aleo-mapping', program: 'hyp_warp_token_eth_v2.aleo', mapping: 'pause', key: 'true' },
      { chainId: 'aleo', kind: 'aleo-mapping', program: 'arc20_eth.aleo', mapping: 'pause__', key: 'false' },
      { chainId: 'ethereum', kind: 'evm-paused', address: '0x3A66Dc852e56d3748838b3C27CF381105b83705b' },
    ])
    expect(byId('hyperlane:solana/zec->aleo/zec')).toEqual([
      { chainId: 'aleo', kind: 'aleo-mapping', program: 'hyp_warp_token_zec_v2.aleo', mapping: 'pause__', key: 'false' },
      { chainId: 'aleo', kind: 'aleo-mapping', program: 'shield_arc22_zec.aleo', mapping: 'pause__', key: 'false' },
    ])
    expect(byId('cctp:base/usdc->arc/usdc')).toEqual([
      { chainId: 'base', kind: 'evm-paused', address: '0x81D40F21F12A8F0E3252Bccb954D722d4c464B64' },
      { chainId: 'arc', kind: 'evm-paused', address: '0x81D40F21F12A8F0E3252Bccb954D722d4c464B64' },
    ])
    expect(byId('xreserve:sepolia/usdc->aleo-testnet/usdcx')).toEqual([
      { chainId: 'sepolia', kind: 'evm-paused', address: '0x008888878f94C0d87defdf0B07f46B93C1934442' },
      { chainId: 'aleo-testnet', kind: 'aleo-mapping', program: 'test_usdcx_bridge_v2.aleo', mapping: 'paused', key: 'true' },
      { chainId: 'aleo-testnet', kind: 'aleo-mapping', program: 'test_usdcx_stablecoin.aleo', mapping: 'pause', key: 'true' },
    ])
  })
})

it.each([undefined, 99])('rejects absent or mismatched CCTP chain domains (%s)', domain => {
  const registry = { ...DEFAULT_BRIDGE_REGISTRY, chains: DEFAULT_BRIDGE_REGISTRY.chains.map(chain =>
    chain.id === 'arc' ? { ...chain, protocolDomains: { ...chain.protocolDomains, cctp: domain } } : chain) }
  expect(() => validateBridgeRegistry(registry)).toThrow('domain')
})
