import { SET_B_WARP_DEPLOYMENTS } from './setBDeployments.js'
import { VERULINK_METADATA, VERULINK_SOURCE } from './verulink.js'
import type {
  AleoMappingPauseSource,
  BridgeEnvironment,
  BridgePauseSource,
  BridgeProtocol,
  BridgeRegistry,
  EvmPausedSource,
  ProtocolBridgeAsset,
  ProtocolBridgeChain,
  ProtocolBridgeRoute,
} from '../types/protocol.js'
const EVM_ADDRESS = '^0x[0-9a-fA-F]{40}$'
const SOLANA_ADDRESS = '^[1-9A-HJ-NP-Za-km-z]{32,44}$'
const ALEO_ADDRESS = '^aleo1[0-9a-z]{58}$'

const chains: ProtocolBridgeChain[] = [
  { id: 'aleo', displayName: 'Aleo', family: 'aleo', environment: 'mainnet', nativeCurrencySymbol: 'ALEO', protocolDomains: { xreserve: 10002, hyperlane: 1634493807, verulink: '6694886634401' } },
  { id: 'ethereum', displayName: 'Ethereum', family: 'evm', environment: 'mainnet', nativeCurrencySymbol: 'ETH', protocolDomains: { xreserve: 0, hyperlane: 1, cctp: 0 } },
  { id: 'arc', displayName: 'Arc', family: 'evm', environment: 'mainnet', nativeCurrencySymbol: 'USDC', protocolDomains: { xreserve: 26, cctp: 26 } },
  { id: 'solana', displayName: 'Solana', family: 'solana', environment: 'mainnet', nativeCurrencySymbol: 'SOL', protocolDomains: { hyperlane: 1399811149 } },
  { id: 'base', displayName: 'Base', family: 'evm', environment: 'mainnet', nativeCurrencySymbol: 'ETH', protocolDomains: { cctp: 6 } },
  { id: 'arbitrum', displayName: 'Arbitrum', family: 'evm', environment: 'mainnet', nativeCurrencySymbol: 'ETH', protocolDomains: { cctp: 3 } },
  { id: 'hyperevm', displayName: 'HyperEVM', family: 'evm', environment: 'mainnet', nativeCurrencySymbol: 'HYPE', protocolDomains: { hyperlane: 999 } },
  { id: 'aleo-testnet', displayName: 'Aleo Testnet', family: 'aleo', environment: 'testnet', nativeCurrencySymbol: 'ALEO', protocolDomains: { xreserve: 10002, hyperlane: 1617853565 } },
  { id: 'sepolia', displayName: 'Ethereum Sepolia', family: 'evm', environment: 'testnet', nativeCurrencySymbol: 'ETH', protocolDomains: { xreserve: 0, hyperlane: 11155111 } },
  { id: 'bsc', displayName: 'BNB Smart Chain', family: 'evm', environment: 'mainnet', nativeCurrencySymbol: 'BNB', protocolDomains: { verulink: '422842677816' } },
]

const setBAssets: ProtocolBridgeAsset[] = SET_B_WARP_DEPLOYMENTS.flatMap(deployment => [
  { id: `aleo/${deployment.key}`, key: deployment.key, chainId: 'aleo', symbol: deployment.symbol,
    name: `Hyperlane ${deployment.name}`, decimals: deployment.decimals, kind: 'token',
    locator: { kind: 'aleo-program', value: `hyp_warp_token_${deployment.key}_v2.aleo`, tokenId: deployment.programAddress },
    addressValidationRegex: ALEO_ADDRESS,
    privacy: { kind: 'arc22', program: `shield_arc22_${deployment.key}.aleo`, freezelistProgram: 'shield_arc22_freezelist.aleo' } },
  ...deployment.legs.map((leg): ProtocolBridgeAsset => ({
    id: `${leg.chainId}/${deployment.key}`, key: deployment.key, chainId: leg.chainId,
    symbol: deployment.symbol, name: deployment.name, decimals: leg.decimals, kind: leg.kind,
    locator: leg.locator, addressValidationRegex: leg.chainId === 'solana' ? SOLANA_ADDRESS : EVM_ADDRESS,
  })),
])

const assets: ProtocolBridgeAsset[] = [
  { id: 'aleo/aleo', key: 'aleo', chainId: 'aleo', symbol: 'ALEO', name: 'Aleo', decimals: 6, kind: 'native', locator: { kind: 'aleo-program', value: 'credits.aleo' }, addressValidationRegex: ALEO_ADDRESS },
  // Reviewed against packages/bridge/examples/usdcx-to-usdc.ts at
  // 2851e8bb97c8821bee016eb33a25608e1a1b9753; other ARC-22 lists remain unspecified.
  { id: 'aleo/usdcx', key: 'usdcx', chainId: 'aleo', symbol: 'USDCx', name: 'USDCx', decimals: 6, kind: 'token', locator: { kind: 'aleo-program', value: 'usdcx_stablecoin.aleo' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc22', program: 'usdcx_stablecoin.aleo', freezelistProgram: 'usdcx_freezelist.aleo' } },
  { id: 'aleo/eth', key: 'eth', chainId: 'aleo', symbol: 'ETH', name: 'Hyperlane ETH', decimals: 18, kind: 'token', locator: { kind: 'aleo-program', value: 'hyp_warp_token_eth_v2.aleo', tokenId: 'aleo1t7f29tq9qng2lfvrkpcuvu59jn24hrmzqdyqfn6p0u5p80npfvqqecmkj8' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc20', program: 'arc20_eth.aleo' } },
  { id: 'aleo/wbtc', key: 'wbtc', chainId: 'aleo', symbol: 'WBTC', name: 'Hyperlane WBTC', decimals: 8, kind: 'token', locator: { kind: 'aleo-program', value: 'hyp_warp_token_wbtc_v2.aleo', tokenId: 'aleo1240fsvz2dhmj0cdtt8mc0yc8um9fmu236rqcl2qnlj9703hd2vpsdwyrtf' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc20', program: 'arc20_wbtc.aleo' } },
  { id: 'aleo/usdt', key: 'usdt', chainId: 'aleo', symbol: 'USDT', name: 'Hyperlane USDT', decimals: 6, kind: 'token', locator: { kind: 'aleo-program', value: 'hyp_warp_token_usdt_v3.aleo', tokenId: 'aleo1k2n4g0wr9ndczuqcut7l38njknck8nd2m5x2d6lx94pad8765sqqrqggjv' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc22', program: 'shield_arc22_usdt.aleo', freezelistProgram: 'shield_arc22_freezelist.aleo' } },
  { id: 'aleo/sol', key: 'sol', chainId: 'aleo', symbol: 'SOL', name: 'Hyperlane SOL', decimals: 9, kind: 'token', locator: { kind: 'aleo-program', value: 'hyp_warp_token_sol_v2.aleo', tokenId: 'aleo1aa0zt0vg9uwknekpqeefkvad55swp7833wc5crp2prv0lm4djuxs5r7k6v' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc20', program: 'arc20_sol.aleo' } },
  { id: 'aleo/bat', key: 'bat', chainId: 'aleo', symbol: 'BAT', name: 'Hyperlane BAT', decimals: 18, kind: 'token', locator: { kind: 'aleo-program', value: 'hyp_warp_token_bat_v2.aleo', tokenId: 'aleo1n6kjmle3t0prrwjgpwc87zytasmjdeud5rrwuuawk57ex85qr5fqcv8xzg' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc22', program: 'shield_arc22_bat.aleo', freezelistProgram: 'shield_arc22_freezelist.aleo' } },
  { id: 'aleo/usdg', key: 'usdg', chainId: 'aleo', symbol: 'USDG', name: 'Hyperlane USDG', decimals: 6, kind: 'token', locator: { kind: 'aleo-program', value: 'hyp_warp_token_usdg_v2.aleo', tokenId: 'aleo1s4r80dv7pcggdnzsavjv45r54zjydl2jn64dejerpk6pgnfj5cysj7zzuu' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc22', program: 'shield_arc22_usdg.aleo', freezelistProgram: 'shield_arc22_freezelist.aleo' } },
  { id: 'aleo/zec', key: 'zec', chainId: 'aleo', symbol: 'ZEC', name: 'Hyperlane ZEC', decimals: 8, kind: 'token', locator: { kind: 'aleo-program', value: 'hyp_warp_token_zec_v2.aleo', tokenId: 'aleo1m3z3en2msfdk62yje9ty7fqydxeakgx0ec6ze672q86p2yxq0sqqyjr9jd' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc22', program: 'shield_arc22_zec.aleo', freezelistProgram: 'shield_arc22_freezelist.aleo' } },
  { id: 'aleo/jitosol', key: 'jitosol', chainId: 'aleo', symbol: 'jitoSOL', name: 'Hyperlane Jito Staked SOL', decimals: 9, kind: 'token', locator: { kind: 'aleo-program', value: 'hyp_warp_token_jitosol_v2.aleo', tokenId: 'aleo1ddzfn6efsuud7lrskycw9mvyzus04jyfu2pqhe0h9jpur8c7dv9sg8e8dt' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc22', program: 'shield_arc22_jitosol.aleo', freezelistProgram: 'shield_arc22_freezelist.aleo' } },
  { id: 'aleo/nvdax', key: 'nvdax', chainId: 'aleo', symbol: 'NVDAx', name: 'Hyperlane NVIDIA xStock', decimals: 8, kind: 'token', locator: { kind: 'aleo-program', value: 'hyp_warp_token_nvdax_v2.aleo', tokenId: 'aleo1ytv745rchfc3q7w3rk2hmuqkg8n8zautwfgwz4xnamwcryc9dcrqx6e272' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc22', program: 'shield_arc22_nvdax.aleo', freezelistProgram: 'shield_arc22_freezelist.aleo' } },
  { id: 'aleo/usad', key: 'usad', chainId: 'aleo', symbol: 'USAD', name: 'USAD', decimals: 6, kind: 'token', locator: { kind: 'aleo-program', value: 'usad_stablecoin.aleo' }, addressValidationRegex: ALEO_ADDRESS },
  { id: 'ethereum/usdc', key: 'usdc', chainId: 'ethereum', symbol: 'USDC', name: 'USD Coin', decimals: 6, kind: 'token', locator: { kind: 'evm-contract', value: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'base/usdc', key: 'usdc', chainId: 'base', symbol: 'USDC', name: 'USD Coin', decimals: 6, kind: 'token', locator: { kind: 'evm-contract', value: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'arbitrum/usdc', key: 'usdc', chainId: 'arbitrum', symbol: 'USDC', name: 'USD Coin', decimals: 6, kind: 'token', locator: { kind: 'evm-contract', value: '0xaf88d065e77c8cC2239327C5EDb3A432268e5831' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'arc/usdc', key: 'usdc', chainId: 'arc', symbol: 'USDC', name: 'USD Coin', decimals: 6, kind: 'token', locator: { kind: 'evm-contract', value: '0x3600000000000000000000000000000000000000' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'ethereum/eth', key: 'eth', chainId: 'ethereum', symbol: 'ETH', name: 'Ether', decimals: 18, kind: 'native', locator: { kind: 'native', value: 'ETH' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'ethereum/wbtc', key: 'wbtc', chainId: 'ethereum', symbol: 'WBTC', name: 'Wrapped Bitcoin', decimals: 8, kind: 'token', locator: { kind: 'evm-contract', value: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'ethereum/usdt', key: 'usdt', chainId: 'ethereum', symbol: 'USDT', name: 'Tether USD', decimals: 6, kind: 'token', locator: { kind: 'evm-contract', value: '0xdAC17F958D2ee523a2206206994597C13D831ec7' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'ethereum/bat', key: 'bat', chainId: 'ethereum', symbol: 'BAT', name: 'Basic Attention Token', decimals: 18, kind: 'token', locator: { kind: 'evm-contract', value: '0x0D8775F648430679A709E98d2b0Cb6250d2887EF' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'ethereum/usdg', key: 'usdg', chainId: 'ethereum', symbol: 'USDG', name: 'Global Dollar', decimals: 6, kind: 'token', locator: { kind: 'evm-contract', value: '0xe343167631d89B6Ffc58B88d6b7fB0228795491D' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'ethereum/aleo', key: 'aleo', chainId: 'ethereum', symbol: 'ALEO', name: 'Hyperlane ALEO', decimals: 6, kind: 'token', addressValidationRegex: EVM_ADDRESS },
  { id: 'ethereum/usad', key: 'usad', chainId: 'ethereum', symbol: 'USAD', name: 'USAD route collateral', decimals: 6, kind: 'token', addressValidationRegex: EVM_ADDRESS },
  { id: 'solana/sol', key: 'sol', chainId: 'solana', symbol: 'SOL', name: 'Solana', decimals: 9, kind: 'native', locator: { kind: 'native', value: 'SOL' }, addressValidationRegex: SOLANA_ADDRESS },
  { id: 'solana/bat', key: 'bat', chainId: 'solana', symbol: 'BAT', name: 'Basic Attention Token', decimals: 8, kind: 'token', locator: { kind: 'solana-mint', value: 'EPeUFDgHRxs9xxEPVaL6kfGQvCon7jmAWKVUHuux1Tpz' }, addressValidationRegex: SOLANA_ADDRESS },
  { id: 'solana/usdg', key: 'usdg', chainId: 'solana', symbol: 'USDG', name: 'Global Dollar', decimals: 6, kind: 'token', locator: { kind: 'solana-mint', value: '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH' }, addressValidationRegex: SOLANA_ADDRESS },
  { id: 'solana/zec', key: 'zec', chainId: 'solana', symbol: 'ZEC', name: 'Zcash', decimals: 8, kind: 'token', locator: { kind: 'solana-mint', value: 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS' }, addressValidationRegex: SOLANA_ADDRESS },
  { id: 'solana/jitosol', key: 'jitosol', chainId: 'solana', symbol: 'jitoSOL', name: 'Jito Staked SOL', decimals: 9, kind: 'token', locator: { kind: 'solana-mint', value: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn' }, addressValidationRegex: SOLANA_ADDRESS },
  { id: 'solana/nvdax', key: 'nvdax', chainId: 'solana', symbol: 'NVDAx', name: 'NVIDIA xStock', decimals: 8, kind: 'token', locator: { kind: 'solana-mint', value: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh' }, addressValidationRegex: SOLANA_ADDRESS },
  { id: 'solana/aleo', key: 'aleo', chainId: 'solana', symbol: 'ALEO', name: 'Hyperlane ALEO', decimals: 6, kind: 'token', addressValidationRegex: SOLANA_ADDRESS },
  { id: 'base/aleo', key: 'aleo', chainId: 'base', symbol: 'ALEO', name: 'Hyperlane ALEO', decimals: 6, kind: 'token', addressValidationRegex: EVM_ADDRESS },
  { id: 'hyperevm/aleo', key: 'aleo', chainId: 'hyperevm', symbol: 'ALEO', name: 'Hyperlane ALEO', decimals: 6, kind: 'token', addressValidationRegex: EVM_ADDRESS },
  // Reviewed import and root reads in packages/core/test/fixtures/programs/test_usdcx_stablecoin.aleo
  // at 2851e8bb97c8821bee016eb33a25608e1a1b9753.
  { id: 'aleo-testnet/usdcx', key: 'usdcx', chainId: 'aleo-testnet', symbol: 'USDCx', name: 'Testnet USDCx', decimals: 6, kind: 'token', locator: { kind: 'aleo-program', value: 'test_usdcx_stablecoin.aleo' }, addressValidationRegex: ALEO_ADDRESS, privacy: { kind: 'arc22', program: 'test_usdcx_stablecoin.aleo', freezelistProgram: 'test_usdcx_freezelist.aleo' } },
  { id: 'sepolia/usdc', key: 'usdc', chainId: 'sepolia', symbol: 'USDC', name: 'Testnet USD Coin', decimals: 6, kind: 'token', locator: { kind: 'evm-contract', value: '0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238' }, addressValidationRegex: EVM_ADDRESS },
  { id: 'bsc/aleo', key: 'aleo', chainId: 'bsc', symbol: 'ALEO', name: 'Verulink Wrapped ALEO', decimals: 6, kind: 'token', locator: { kind: 'evm-contract', value: VERULINK_METADATA.evmToken }, addressValidationRegex: EVM_ADDRESS },
  ...setBAssets,
]

const CCTP_SOURCE = 'https://developers.circle.com/cctp/references/contract-addresses'
const USDC_SOURCE = 'https://developers.circle.com/stablecoins/usdc-contract-addresses'
// Pins the Circle CCTP V2 mainnet deployment table and remote messengers reviewed on 2026-09-29.
const CCTP_MAINNET_METADATA = {
  tokenMessenger: '0x28b5a0e9C621a5BadaA536219b3a228C8168cf5d',
  messageTransmitter: '0x81D40F21F12A8F0E3252Bccb954D722d4c464B64',
  attestationBaseUrl: 'https://iris-api.circle.com',
  deploymentReviewedAt: '2026-09-29',
  tokenSource: USDC_SOURCE,
} as const

const XRESERVE_SOURCE = 'https://developers.circle.com/xreserve/references/supported-blockchains-and-domains'
const ALEO_XRESERVE_SOURCE = 'https://docs.aleo.org/build/common-uses/usdcx_bridge'
const HYPERLANE_REGISTRY_COMMIT = '2621c16f2db1ccb46643265c110dac5ca2c7c51a'
const HYPERLANE_SOURCE = `https://github.com/hyperlane-xyz/hyperlane-registry/tree/${HYPERLANE_REGISTRY_COMMIT}/deployments/warp_routes`
const NEW_WARP_ROUTES_REGISTRY_COMMIT = 'dd03567baf2a7c0a336c12a1e2b97272ca51ee9a'
const BAT_HYPERLANE_CONFIG_SOURCE = `https://github.com/hyperlane-xyz/hyperlane-registry/blob/${NEW_WARP_ROUTES_REGISTRY_COMMIT}/deployments/warp_routes/BAT/aleo-config.yaml`
const USDG_HYPERLANE_CONFIG_SOURCE = `https://github.com/hyperlane-xyz/hyperlane-registry/blob/${NEW_WARP_ROUTES_REGISTRY_COMMIT}/deployments/warp_routes/USDG/aleo-config.yaml`
const ZEC_HYPERLANE_CONFIG_SOURCE = `https://github.com/hyperlane-xyz/hyperlane-registry/blob/${NEW_WARP_ROUTES_REGISTRY_COMMIT}/deployments/warp_routes/ZEC/aleo-config.yaml`
const ZEC_SOLANA_SAMPLE_TRANSFER_SOURCE = 'https://explorer.hyperlane.xyz/message/0x5f0236faa02b61ea3e8f4406bbd43b7b5b74cc4010574a1fcda47d1d092e3a3e'
const ALEO_ETH_PROGRAM_SOURCE = 'https://explorer.provable.com/program/hyp_warp_token_eth_v2.aleo'
const ALEO_ETH_APP_METADATA_SOURCE = 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_eth_v2.aleo/mapping/app_metadata/true'
const ALEO_ETH_REMOTE_ROUTER_SOURCE = 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_eth_v2.aleo/mapping/remote_routers/1u32'
const ALEO_ETH_SAMPLE_TRANSFER_SOURCE = 'https://explorer.provable.com/transaction/at1vu0yckkms887zkl3qz7plnncd56jtf5zeal4uj2808upsjkusy8q7yp9v8'
const ALEO_WBTC_PROGRAM_SOURCE = 'https://explorer.provable.com/program/hyp_warp_token_wbtc_v2.aleo'
const ALEO_WBTC_APP_METADATA_SOURCE = 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_wbtc_v2.aleo/mapping/app_metadata/true'
const ALEO_WBTC_REMOTE_ROUTER_SOURCE = 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_wbtc_v2.aleo/mapping/remote_routers/1u32'
const ALEO_USDT_PROGRAM_SOURCE = 'https://explorer.provable.com/program/hyp_warp_token_usdt_v3.aleo'
const ALEO_USDT_APP_METADATA_SOURCE = 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_usdt_v3.aleo/mapping/app_metadata/true'
const ALEO_USDT_ETHEREUM_REMOTE_ROUTER_SOURCE = 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_usdt_v3.aleo/mapping/remote_routers/1u32'
const ALEO_USDT_SAMPLE_TRANSFER_SOURCE = 'https://explorer.provable.com/transaction/at19caeeee8v3xc4kfwen4tx89f0tnggrpjp0anrhq2ca3y82xr9q8qyz8a9r'
const ALEO_USDT_HYPERLANE_CONFIG_SOURCE = 'https://github.com/hyperlane-xyz/hyperlane-registry/blob/418056e21734d26a7d14692e0ec5e902cc9e86bf/deployments/warp_routes/USDT/aleo-config.yaml'
const ALEO_SOL_PROGRAM_SOURCE = 'https://explorer.provable.com/program/hyp_warp_token_sol_v2.aleo'
const ALEO_SOL_APP_METADATA_SOURCE = 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_sol_v2.aleo/mapping/app_metadata/true'
const ALEO_SOL_REMOTE_ROUTER_SOURCE = 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_sol_v2.aleo/mapping/remote_routers/1399811149u32'
const ALEO_SOL_HYPERLANE_CONFIG_SOURCE = 'https://github.com/hyperlane-xyz/hyperlane-registry/blob/418056e21734d26a7d14692e0ec5e902cc9e86bf/deployments/warp_routes/SOL/aleo-config.yaml'
const ALEO_MAILBOX_PROGRAM_SOURCE = 'https://explorer.provable.com/program/hyp_mailbox.aleo'
const ALEO_MAILBOX_METADATA_SOURCE = 'https://api.explorer.provable.com/v2/mainnet/program/hyp_mailbox.aleo/mapping/mailbox/true'
const JITOSOL_PROGRAM_SOURCE = 'https://explorer.provable.com/program/hyp_warp_token_jitosol_v2.aleo'
const NVDAX_PROGRAM_SOURCE = 'https://explorer.provable.com/program/hyp_warp_token_nvdax_v2.aleo'

const ETHEREUM_HYPERLANE_COMMON = {
  sourceChainId: 1,
  destinationDomain: 1634493807,
  mailboxAddress: '0xc005dc82818d67AF737725bD4bf75435d065D239',
  interchainGasPaymaster: '0x9e6B1022bE9BBF5aFd152483DAD9b88911bC8611',
  interchainSecurityModule: '0x0000000000000000000000000000000000000000',
  registryCommit: HYPERLANE_REGISTRY_COMMIT,
} as const

const ETH_HYPERLANE_METADATA = {
  ...ETHEREUM_HYPERLANE_COMMON,
  routerAddress: '0x38D447694f5c1f773ae3132cf93bF30B7Ec1Fa5A',
  routerType: 'native',
  destinationRouter: 'hyp_warp_token_eth_v2.aleo/aleo1t7f29tq9qng2lfvrkpcuvu59jn24hrmzqdyqfn6p0u5p80npfvqqecmkj8',
} as const

const WBTC_HYPERLANE_METADATA = {
  ...ETHEREUM_HYPERLANE_COMMON,
  routerAddress: '0x20CDC85778b732073F7EecEF3DF25c0d310f8772',
  routerType: 'collateral',
  tokenAddress: '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599',
  destinationRouter: 'hyp_warp_token_wbtc_v2.aleo/aleo1240fsvz2dhmj0cdtt8mc0yc8um9fmu236rqcl2qnlj9703hd2vpsdwyrtf',
} as const

const USDT_HYPERLANE_METADATA = {
  ...ETHEREUM_HYPERLANE_COMMON,
  routerAddress: '0x3C2064D78e4578E8F936E3db42aEF044E33FBF31',
  routerType: 'collateral',
  tokenAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
  destinationRouter: 'hyp_warp_token_usdt_v3.aleo/aleo1k2n4g0wr9ndczuqcut7l38njknck8nd2m5x2d6lx94pad8765sqqrqggjv',
  requiresApprovalReset: true,
} as const

function evmCollateralHyperlaneMetadata(
  routerAddress: string,
  tokenAddress: string,
  destinationRouter: string,
  hyperlaneConfigSource: string,
) {
  return {
    ...ETHEREUM_HYPERLANE_COMMON,
    routerAddress,
    routerType: 'collateral',
    tokenAddress,
    destinationRouter,
    registryCommit: NEW_WARP_ROUTES_REGISTRY_COMMIT,
    hyperlaneConfigSource,
  } as const
}

const BAT_HYPERLANE_METADATA = evmCollateralHyperlaneMetadata(
  '0x516e156e987175d74614cc2bC960f148A610f0b3',
  '0x0D8775F648430679A709E98d2b0Cb6250d2887EF',
  'hyp_warp_token_bat_v2.aleo/aleo1n6kjmle3t0prrwjgpwc87zytasmjdeud5rrwuuawk57ex85qr5fqcv8xzg',
  BAT_HYPERLANE_CONFIG_SOURCE,
)

const USDG_HYPERLANE_METADATA = evmCollateralHyperlaneMetadata(
  '0xe5A2cCf532919f93855F324c1F8a7996065f53Da',
  '0xe343167631d89B6Ffc58B88d6b7fB0228795491D',
  'hyp_warp_token_usdg_v2.aleo/aleo1s4r80dv7pcggdnzsavjv45r54zjydl2jn64dejerpk6pgnfj5cysj7zzuu',
  USDG_HYPERLANE_CONFIG_SOURCE,
)

function solanaCollateralHyperlaneMetadata(
  warpProgramAddress: string,
  tokenPda: string,
  dispatchAuthorityPda: string,
  collateralMintAddress: string,
  splTokenProgramAddress: string,
  escrowPda: string,
  destinationRouter: string,
  hyperlaneConfigSource: string,
) {
  return {
    routerType: 'spl-collateral',
    warpProgramAddress,
    tokenPda,
    dispatchAuthorityPda,
    splTokenProgramAddress,
    collateralMintAddress,
    escrowPda,
    mailboxProgramAddress: 'E588QtVUvresuXq2KoNEwAmoifCzYGpRBdHByN9KQMbi',
    mailboxOutboxPda: 'BvZpTuYLAR77mPhH4GtvwEWUTs53GQqkgBNuXpCePVNk',
    igpProgramAddress: 'BhNcatUDC2D5JTyeaqrdSukiVFsEHK7e3hVmKMztwefv',
    igpProgramDataPda: '8Cv4PHJ6Cf3xY7dse7wYeZKtuQv9SAN6ujt5w22a2uho',
    igpAccount: 'JAvHW21tYXE9dtdG83DReqU2b4LUexFuCbtJT5tF8X6M',
    igpOverheadAccount: 'AkeHBbE5JkwVppujCQQ6WuxsVsJtruBAjUo6fDCFp6fF',
    splNoopProgramAddress: 'noopb9bkMVfRPU8AsbpTUg8AQkHtKwMYZiFUjNRtMmV',
    destinationRouter,
    destinationDomain: 1634493807,
    // The deployed OverheadIgp adds 160,000 to the route's 300,000 base gas.
    // The resulting 460,000 payment was observed in the ZEC fixture.
    destinationGasAmount: '460000',
    registryCommit: NEW_WARP_ROUTES_REGISTRY_COMMIT,
    solanaReviewedAt: '2026-09-30T00:00:00Z',
    hyperlaneConfigSource,
    solanaConfigSource: hyperlaneConfigSource,
  } as const
}

const SOLANA_BAT_METADATA = solanaCollateralHyperlaneMetadata(
  '7CJFBsNC49upnVfMga2gj53deAjuuVchdceJQrJg5oA5',
  'DLMYtaKyG5w7djyib9XhrbkiSvMfV4AmniQHFnAetsZB',
  '7qDkiG7uwrQkyRKEQ85t65ZgrQoJjH3uh71xaUion4Su',
  'EPeUFDgHRxs9xxEPVaL6kfGQvCon7jmAWKVUHuux1Tpz',
  'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'NdEwkjA2w7cJ3EREVDPATJfqnEotdSMhJAJicv4Qni5',
  'hyp_warp_token_bat_v2.aleo/aleo1n6kjmle3t0prrwjgpwc87zytasmjdeud5rrwuuawk57ex85qr5fqcv8xzg',
  BAT_HYPERLANE_CONFIG_SOURCE,
)

const SOLANA_USDG_METADATA = solanaCollateralHyperlaneMetadata(
  'AhNVa6VpZwDwgD3U66CGUwCMRcFSFiTfBse2D495SPxW',
  'A94vqMwQQkZJ7maG9CwRrn2FFJTGcr6yqCeSP6oerc1R',
  '217ERg8p47w9DDLwETCasSpe5Rw1CTguFQYAsmjMVpdy',
  '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  'AijEjuEXnmgEWsBT9kyxosWG7iiFkU1dkeF6WEX5dZDg',
  'hyp_warp_token_usdg_v2.aleo/aleo1s4r80dv7pcggdnzsavjv45r54zjydl2jn64dejerpk6pgnfj5cysj7zzuu',
  USDG_HYPERLANE_CONFIG_SOURCE,
)

const SOLANA_ZEC_METADATA = {
  ...solanaCollateralHyperlaneMetadata(
    '2RBzic8nUNJ8KngRRbsCEjkeM9CtpQN2CCqU1cs1n2y5',
    'F3r7dPXQbCCEsgt7rz8WzPx9eGtiyoNWxtjyeYRdKDuR',
    'AHyE4g448qfMPXACBkmMkknAtMeWF8CB1Nh9ycUzii4H',
    'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS',
    'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    '8oir78sC2Xej3gfb57wfthTUPPYkAmGRnWYZ8k9DudiS',
    'hyp_warp_token_zec_v2.aleo/aleo1m3z3en2msfdk62yje9ty7fqydxeakgx0ec6ze672q86p2yxq0sqqyjr9jd',
    ZEC_HYPERLANE_CONFIG_SOURCE,
  ),
  solanaSampleTransferSource: ZEC_SOLANA_SAMPLE_TRANSFER_SOURCE,
} as const

// Pins the Aleo route independently of the registry's Eclipse jitoSOL route.
// Account bytes and Aleo mappings are captured in test/fixtures/jitosol-mainnet.json
// (SHA-256 347c86285301f690e02fd9e88a2f4b2062997a61afbd7eedae6a9ae693badc45).
// The registry commit below corroborates the collateral mint; the Solana
// router, reciprocal enrollment, and IGP come from finalized mainnet accounts.
const SOLANA_JITOSOL_METADATA = {
  routerType: 'spl-collateral',
  warpProgramAddress: 'gMNoFLzCT5qAyURkcuKrtjqs4ptZvc88PqFiC9Ws9kF',
  tokenPda: '2Bwri3FCjx5wY9bqsGHXyfxRWo7NiByyyhsefjNGXTbf',
  dispatchAuthorityPda: '4vmByP37yvEJCmwje4Gaz1ijyvRHqyC27KDjPDH5Lkhd',
  splTokenProgramAddress: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  collateralMintAddress: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
  escrowPda: 'F8sAgKcK5zR4UBhaC4XZv1BAyZJGmsB23FwwgZJ4YyaX',
  mailboxProgramAddress: 'E588QtVUvresuXq2KoNEwAmoifCzYGpRBdHByN9KQMbi',
  mailboxOutboxPda: 'BvZpTuYLAR77mPhH4GtvwEWUTs53GQqkgBNuXpCePVNk',
  igpProgramAddress: 'BhNcatUDC2D5JTyeaqrdSukiVFsEHK7e3hVmKMztwefv',
  igpProgramDataPda: '8Cv4PHJ6Cf3xY7dse7wYeZKtuQv9SAN6ujt5w22a2uho',
  igpAccount: 'JAvHW21tYXE9dtdG83DReqU2b4LUexFuCbtJT5tF8X6M',
  igpOverheadAccount: 'AkeHBbE5JkwVppujCQQ6WuxsVsJtruBAjUo6fDCFp6fF',
  splNoopProgramAddress: 'noopb9bkMVfRPU8AsbpTUg8AQkHtKwMYZiFUjNRtMmV',
  destinationRouter: 'hyp_warp_token_jitosol_v2.aleo/aleo1ddzfn6efsuud7lrskycw9mvyzus04jyfu2pqhe0h9jpur8c7dv9sg8e8dt',
  destinationDomain: 1634493807,
  // The token stores 60,000 gas and its OverheadIgp adds 400,000 for Aleo.
  destinationGasAmount: '460000',
  registryCommit: '44533d1c3a80ef5c94c30afd9dac19d054874fea',
  collateralConfigSource: 'https://github.com/hyperlane-xyz/hyperlane-registry/blob/44533d1c3a80ef5c94c30afd9dac19d054874fea/deployments/warp_routes/jitoSOL/eclipsemainnet-solanamainnet-config.yaml',
  solanaReviewedAt: '2026-12-03T00:00:00Z',
  solanaConfigSource: 'https://explorer.solana.com/address/2Bwri3FCjx5wY9bqsGHXyfxRWo7NiByyyhsefjNGXTbf',
  solanaSlot: 477073639,
  solanaGasSlot: 477073825,
  deploymentSnapshotSha256: '347c86285301f690e02fd9e88a2f4b2062997a61afbd7eedae6a9ae693badc45',
} as const

// Pins the deployed Token-2022 route from the finalized account snapshot in
// test/fixtures/nvdax-mainnet.json. No mutable registry lookup occurs at execution.
const SOLANA_NVDAX_METADATA = {
  routerType: 'spl-collateral',
  warpProgramAddress: '5BcC2tNPyc83HijmS2bosgwNWLXZRnj693FimKm923PL',
  tokenPda: 'BiwktxG2Q8L2Sq6mrD65XxFWqe7oL4gjtFRsQh74Xjhw',
  dispatchAuthorityPda: '8dZootaHfRovvPWtdpyEyBAoU3z4gDUQcZw6n9z2NhUF',
  splTokenProgramAddress: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
  collateralMintAddress: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
  escrowPda: 'Cxq9X19CfD4R5rt1We14QGgL4RwzcMYoTFni4iWmRqnA',
  mailboxProgramAddress: 'E588QtVUvresuXq2KoNEwAmoifCzYGpRBdHByN9KQMbi',
  mailboxInboxPda: 'H3EgdESu59M4hn5wrbeyi9VjmFiLYM7iUAbGtrA5uHNE',
  mailboxOutboxPda: 'BvZpTuYLAR77mPhH4GtvwEWUTs53GQqkgBNuXpCePVNk',
  mailboxDefaultIsm: 'CaLiNiZpuWz9ddBqthAdX22QMRELEiw2pm1UQnsRnC91',
  igpProgramAddress: 'BhNcatUDC2D5JTyeaqrdSukiVFsEHK7e3hVmKMztwefv',
  igpProgramDataPda: '8Cv4PHJ6Cf3xY7dse7wYeZKtuQv9SAN6ujt5w22a2uho',
  igpAccount: 'JAvHW21tYXE9dtdG83DReqU2b4LUexFuCbtJT5tF8X6M',
  igpOverheadAccount: 'AkeHBbE5JkwVppujCQQ6WuxsVsJtruBAjUo6fDCFp6fF',
  splNoopProgramAddress: 'noopb9bkMVfRPU8AsbpTUg8AQkHtKwMYZiFUjNRtMmV',
  destinationRouter: 'hyp_warp_token_nvdax_v2.aleo/aleo1ytv745rchfc3q7w3rk2hmuqkg8n8zautwfgwz4xnamwcryc9dcrqx6e272',
  destinationDomain: 1634493807,
  // The token's 60,000 gas plus the OverheadIgp's 400,000 gas for Aleo.
  destinationGasAmount: '460000',
  // Pins the decoding schema; the deployment itself is pinned by the snapshot.
  registryCommit: '45c0988962fd0c931fc18221bd21c60f458dd732',
  schemaSource: 'https://github.com/hyperlane-xyz/hyperlane-monorepo/blob/45c0988962fd0c931fc18221bd21c60f458dd732/typescript/sdk/src/token/adapters/serialization.ts',
  deploymentSnapshotSha256: '3c93ca53a32a3deda9fa16a7feed226f27fa019ba106f79c81fde668deda5526',
  solanaReviewedAt: '2026-12-04T00:00:00Z',
  solanaConfigSource: 'https://explorer.solana.com/address/BiwktxG2Q8L2Sq6mrD65XxFWqe7oL4gjtFRsQh74Xjhw',
  solanaSlot: 477518951,
  solanaGasSlot: 477518953,
} as const

// Intentionally non-live values used only to expose the Aleo transfer_remote ABI.
// execute refuses these routes while the flag is true.
const ALEO_PLACEHOLDER_ADDRESS = 'aleo1kypwp5m7qtk9mwazgcpg0tq8aal23mnrvwfvug65qgcg9xvsrqgspyjm6n'
const ALEO_PLACEHOLDER_BYTES32 = `[${Array.from({ length: 32 }, () => '0u8').join(', ')}]`

const ALEO_MAILBOX_METADATA = {
  aleoMailboxStateVerified: true,
  aleoHookManagerProgram: 'hyp_hook_manager.aleo',
  aleoHookManagerProgramSource: 'https://explorer.provable.com/program/hyp_hook_manager.aleo',
  aleoMailboxProgram: 'hyp_mailbox.aleo',
  aleoMailboxProgramEdition: 0,
  aleoMailboxProgramSource: ALEO_MAILBOX_PROGRAM_SOURCE,
  aleoMailboxMetadataSource: ALEO_MAILBOX_METADATA_SOURCE,
  aleoMailboxMetadataReviewedAt: '2026-08-17',
  aleoMailboxLocalDomain: 1634493807,
  aleoMailboxObservedNonce: 170,
  aleoMailboxObservedProcessCount: 291,
  aleoMailboxDefaultIsm: 'aleo1yvf5kcsdgnescqq2lar83mms79yh3ugvc3y0mdnlgvx4lyh5zugqr9hptk',
  aleoMailboxDefaultHook: 'aleo194tz0jmyq8rd9htvnqppqw4jqerk2p2zd8plzn3sxl06wcgsm5pq9fka74',
  aleoMailboxRequiredHook: 'aleo1yxevh9qgxehej46j7vueplwjcpfdfml2dje3ey4ukzknx7wzasgqnxgq82',
  aleoMailboxDispatchProxy: 'aleo1sge9kmjzs3d8fqrscy4hwn7vf9vw4jcxe877lv0m2w8hay78lsxsqg975s',
  aleoMailboxOwner: 'aleo1ypf8xgvz560ukw25hufj3d77gx69pdcy70nssdfdxd97j80d7cqs98d7x8',
} as const

function aleoHyperlanePlaceholders(program: string, destinationDomain: number) {
  return {
    aleoRouterProgram: program,
    aleoDestinationDomain: destinationDomain,
    aleoPlaceholderConfiguration: true,
    aleoTokenType: '0',
    aleoTokenOwner: ALEO_PLACEHOLDER_ADDRESS,
    aleoIsm: ALEO_PLACEHOLDER_ADDRESS,
    aleoHook: ALEO_PLACEHOLDER_ADDRESS,
    aleoTokenId: '0field',
    aleoRemoteRouterRecipient: ALEO_PLACEHOLDER_BYTES32,
    aleoRemoteRouterGas: '0',
    aleoRecipient: '[0u128, 0u128]',
    aleoAllowanceSpender0: ALEO_PLACEHOLDER_ADDRESS,
    aleoAllowanceAmount0: '0',
    aleoAllowanceSpender1: ALEO_PLACEHOLDER_ADDRESS,
    aleoAllowanceAmount1: '0',
    aleoAllowanceSpender2: ALEO_PLACEHOLDER_ADDRESS,
    aleoAllowanceAmount2: '0',
    aleoAllowanceSpender3: ALEO_PLACEHOLDER_ADDRESS,
    aleoAllowanceAmount3: '0',
    ...ALEO_MAILBOX_METADATA,
  } as const
}

const ALEO_WBTC_APP_METADATA = {
  aleoAppMetadataVerified: true,
  aleoProgramSource: ALEO_WBTC_PROGRAM_SOURCE,
  aleoAppMetadataSource: ALEO_WBTC_APP_METADATA_SOURCE,
  aleoAppMetadataReviewedAt: '2026-08-17',
  aleoProgramEdition: 0,
  aleoTokenType: '1',
  aleoTokenOwner: 'aleo14jauje2a5sncm9u5t3mt6qqv3eq2hatkddskccs0dvsy35a0x58q0d6f95',
  aleoIsm: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoHook: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoTokenId: '1505227928464760254508513036497943623956572091841806589002910775534260084309field',
  aleoLocalDecimals: 8,
  aleoRemoteDecimals: 8,
} as const

const ALEO_ETH_APP_METADATA = {
  aleoAppMetadataVerified: true,
  aleoProgramSource: ALEO_ETH_PROGRAM_SOURCE,
  aleoAppMetadataSource: ALEO_ETH_APP_METADATA_SOURCE,
  aleoAppMetadataReviewedAt: '2026-08-17',
  aleoProgramEdition: 0,
  aleoTokenType: '1',
  aleoTokenOwner: 'aleo1wq6f6qdqya44avznygz5hae40u3mjg64w0r93a4qfu4utpf8cg9q566f4r',
  aleoIsm: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoHook: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoTokenId: '133188123661477349522757068766864658505569365361420630212878794317749195359field',
  aleoLocalDecimals: 18,
  aleoRemoteDecimals: 18,
} as const

const ALEO_USDT_APP_METADATA = {
  aleoAppMetadataVerified: true,
  aleoProgramSource: ALEO_USDT_PROGRAM_SOURCE,
  aleoAppMetadataSource: ALEO_USDT_APP_METADATA_SOURCE,
  aleoAppMetadataReviewedAt: '2026-12-23',
  aleoProgramEdition: 0,
  aleoTokenType: '1',
  aleoTokenOwner: 'aleo1uq6qflrmqpmzj4wexqfvfsahdsenfvhzpeffhv08hwqmraxzt59sw3krpa',
  aleoIsm: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoHook: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoTokenId: '291271808523241830038895555606968818070777308163168944418747769605774944178field',
  aleoLocalDecimals: 6,
  aleoRemoteDecimals: 18,
  aleoScale: '1000000000000',
  aleoHyperlaneConfigSource: ALEO_USDT_HYPERLANE_CONFIG_SOURCE,
} as const

const ALEO_SOL_APP_METADATA = {
  aleoAppMetadataVerified: true,
  aleoProgramSource: ALEO_SOL_PROGRAM_SOURCE,
  aleoAppMetadataSource: ALEO_SOL_APP_METADATA_SOURCE,
  aleoAppMetadataReviewedAt: '2026-08-17',
  aleoProgramEdition: 0,
  aleoTokenType: '1',
  aleoTokenOwner: 'aleo1wr8rfr4ggedjxtg5e23s38zqkgy2j05uc9l8t4akjp5zcw3levpswkwk45',
  aleoIsm: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoHook: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoTokenId: '6148061383892805373029428966764338809222769879628268522058032128225601478383field',
  aleoLocalDecimals: 9,
  aleoRemoteDecimals: 9,
  aleoHyperlaneConfigSource: ALEO_SOL_HYPERLANE_CONFIG_SOURCE,
} as const

function newWarpRouteAleoAppMetadata(
  program: string,
  tokenId: string,
  localDecimals: number,
  remoteDecimals: number,
  hyperlaneConfigSource: string,
) {
  return {
    aleoAppMetadataVerified: true,
    aleoProgramSource: `https://explorer.provable.com/program/${program}`,
    aleoAppMetadataSource: `https://api.explorer.provable.com/v2/mainnet/program/${program}/mapping/app_metadata/true`,
    aleoAppMetadataReviewedAt: '2026-10-21',
    aleoProgramEdition: 0,
    aleoTokenType: '1',
    aleoIsm: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
    aleoHook: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
    aleoTokenId: tokenId,
    aleoLocalDecimals: localDecimals,
    aleoRemoteDecimals: remoteDecimals,
    aleoHyperlaneConfigSource: hyperlaneConfigSource,
  } as const
}

const ALEO_BAT_APP_METADATA = {
  ...newWarpRouteAleoAppMetadata(
    'hyp_warp_token_bat_v2.aleo',
    '8193754087214450113583165652573869677861364321518267024225788045720787201438field',
    18,
    18,
    BAT_HYPERLANE_CONFIG_SOURCE,
  ),
  aleoTokenOwner: 'aleo1x7gswtgsj4hj9ntckt39wmfrnvr60eje5feyak2pnpfghuxh8v9qmxv5da',
} as const

const ALEO_USDG_APP_METADATA = {
  ...newWarpRouteAleoAppMetadata(
    'hyp_warp_token_usdg_v2.aleo',
    '4364459415416156846201796031612641041087412365006702457109915656601258641029field',
    6,
    6,
    USDG_HYPERLANE_CONFIG_SOURCE,
  ),
  aleoTokenOwner: 'aleo1lad36r82wn80fs9vzmyykfgkne6045auy9dy50rppck98rvuk58s70xyfh',
} as const

const ALEO_ZEC_APP_METADATA = {
  ...newWarpRouteAleoAppMetadata(
    'hyp_warp_token_zec_v2.aleo',
    '220414605002186903241059728372192608429362177759171998609092499027319866844field',
    8,
    8,
    ZEC_HYPERLANE_CONFIG_SOURCE,
  ),
  aleoTokenOwner: 'aleo1yv5gy4l5g82dcu47260t6lpls4xvg29zpg2m06jdwvdtm8m06gzsysx6dy',
} as const

const ALEO_JITOSOL_APP_METADATA = {
  aleoAppMetadataVerified: true,
  aleoProgramSource: JITOSOL_PROGRAM_SOURCE,
  aleoAppMetadataSource: 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_jitosol_v2.aleo/mapping/app_metadata/true',
  aleoAppMetadataReviewedAt: '2026-12-07',
  aleoProgramEdition: 0,
  aleoProgramSha256: '3dba18f98dd47b90ef6da018ec84e335a51f6d75dee61d15e248c8e24498ef2a',
  aleoTokenProgramSha256: '6b07e38928bc728d7c2638622dd5c27ba4fdf9ca61a96644f5aedba5b6bcbc62',
  aleoTokenType: '1',
  aleoTokenOwner: 'aleo1m239fgeg7frrz6w3q5c7lygf57g5usq7262k6rkzqh5fsj5mpu8sat26le',
  aleoIsm: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoHook: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoTokenId: '5164705329748376016855377778341281224580418758819550543636912245638719685739field',
  aleoLocalDecimals: 9,
  aleoRemoteDecimals: 9,
} as const

const ALEO_NVDAX_APP_METADATA = {
  aleoAppMetadataVerified: true,
  aleoProgramSource: NVDAX_PROGRAM_SOURCE,
  aleoAppMetadataSource: 'https://api.explorer.provable.com/v2/mainnet/program/hyp_warp_token_nvdax_v2.aleo/mapping/app_metadata/true',
  aleoAppMetadataReviewedAt: '2026-12-07',
  aleoProgramEdition: 0,
  aleoProgramSha256: '6498d7406b62261e6d7ffe2355592ec8a02cde2cc2698302c3ae1f0629893c5d',
  aleoTokenProgramEdition: 2,
  aleoTokenProgramSha256: 'e084b0112f0a28a965e777ccb4acffc16b638c6d055bbd6fdea4cdcc4e1ddab3',
  aleoTokenType: '1',
  aleoTokenOwner: 'aleo13edp6ke6nycqevfyxp0xg2xa3wuvmsxwntjtw4r2uhuhx0fskuxqjz5h2q',
  aleoIsm: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoHook: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoTokenId: '2908268754145698160297223024617194637106227245492748258148106909519046170914field',
  aleoLocalDecimals: 8,
  aleoRemoteDecimals: 8,
} as const

function newWarpRouteAleoRemoteRouter(
  program: string,
  destinationDomain: number,
  recipient: string,
  gas: string,
) {
  return {
    aleoRemoteRouterVerified: true,
    aleoRemoteRouterSource: `https://api.explorer.provable.com/v2/mainnet/program/${program}/mapping/remote_routers/${destinationDomain}u32`,
    aleoRemoteRouterReviewedAt: '2026-09-30',
    aleoDestinationDomain: destinationDomain,
    aleoRemoteRouterRecipient: recipient,
    aleoRemoteRouterGas: gas,
    aleoAllowanceSpendersVerified: true,
    aleoUnusedAllowancesVerified: true,
    aleoAllowanceSpender0: 'aleo194tz0jmyq8rd9htvnqppqw4jqerk2p2zd8plzn3sxl06wcgsm5pq9fka74',
    aleoAllowanceSpender1: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
    aleoAllowanceSpender2: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
    aleoAllowanceSpender3: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
    aleoAllowanceAmount1: '0',
    aleoAllowanceAmount2: '0',
    aleoAllowanceAmount3: '0',
  } as const
}

const ALEO_BAT_ETHEREUM_REMOTE_ROUTER = {
  ...newWarpRouteAleoRemoteRouter(
    'hyp_warp_token_bat_v2.aleo',
    1,
    '[0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 81u8, 110u8, 21u8, 110u8, 152u8, 113u8, 117u8, 215u8, 70u8, 20u8, 204u8, 43u8, 201u8, 96u8, 241u8, 72u8, 166u8, 16u8, 240u8, 179u8]',
    '68000',
  ),
  aleoRemoteRouterEvmAddress: '0x516e156e987175d74614cc2bC960f148A610f0b3',
} as const

const ALEO_USDG_ETHEREUM_REMOTE_ROUTER = {
  ...newWarpRouteAleoRemoteRouter(
    'hyp_warp_token_usdg_v2.aleo',
    1,
    '[0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 229u8, 162u8, 204u8, 245u8, 50u8, 145u8, 159u8, 147u8, 133u8, 95u8, 50u8, 76u8, 31u8, 138u8, 121u8, 150u8, 6u8, 95u8, 83u8, 218u8]',
    '68000',
  ),
  aleoRemoteRouterEvmAddress: '0xe5A2cCf532919f93855F324c1F8a7996065f53Da',
} as const

const ALEO_BAT_SOLANA_REMOTE_ROUTER = {
  ...newWarpRouteAleoRemoteRouter(
    'hyp_warp_token_bat_v2.aleo',
    1399811149,
    '[92u8, 11u8, 2u8, 77u8, 223u8, 89u8, 80u8, 93u8, 96u8, 156u8, 172u8, 143u8, 8u8, 61u8, 198u8, 142u8, 152u8, 199u8, 250u8, 130u8, 173u8, 140u8, 154u8, 209u8, 175u8, 222u8, 50u8, 100u8, 145u8, 47u8, 150u8, 246u8]',
    '300000',
  ),
  aleoRemoteRouterSolanaAddress: '7CJFBsNC49upnVfMga2gj53deAjuuVchdceJQrJg5oA5',
} as const

const ALEO_USDG_SOLANA_REMOTE_ROUTER = {
  ...newWarpRouteAleoRemoteRouter(
    'hyp_warp_token_usdg_v2.aleo',
    1399811149,
    '[144u8, 16u8, 183u8, 105u8, 178u8, 120u8, 227u8, 39u8, 114u8, 178u8, 9u8, 147u8, 182u8, 124u8, 20u8, 110u8, 203u8, 85u8, 53u8, 210u8, 96u8, 74u8, 233u8, 86u8, 22u8, 175u8, 37u8, 94u8, 7u8, 159u8, 40u8, 147u8]',
    '300000',
  ),
  aleoRemoteRouterSolanaAddress: 'AhNVa6VpZwDwgD3U66CGUwCMRcFSFiTfBse2D495SPxW',
} as const

const ALEO_ZEC_SOLANA_REMOTE_ROUTER = {
  ...newWarpRouteAleoRemoteRouter(
    'hyp_warp_token_zec_v2.aleo',
    1399811149,
    '[21u8, 14u8, 14u8, 254u8, 170u8, 124u8, 94u8, 246u8, 229u8, 126u8, 105u8, 153u8, 117u8, 17u8, 66u8, 177u8, 20u8, 170u8, 61u8, 231u8, 51u8, 53u8, 114u8, 116u8, 158u8, 102u8, 137u8, 29u8, 53u8, 21u8, 213u8, 224u8]',
    '300000',
  ),
  aleoRemoteRouterSolanaAddress: '2RBzic8nUNJ8KngRRbsCEjkeM9CtpQN2CCqU1cs1n2y5',
  aleoSampleTransferSource: ZEC_SOLANA_SAMPLE_TRANSFER_SOURCE,
} as const

const ALEO_JITOSOL_SOLANA_REMOTE_ROUTER = {
  ...newWarpRouteAleoRemoteRouter(
    'hyp_warp_token_jitosol_v2.aleo',
    1399811149,
    '[10u8, 20u8, 176u8, 200u8, 193u8, 162u8, 31u8, 55u8, 17u8, 33u8, 148u8, 71u8, 30u8, 203u8, 222u8, 65u8, 249u8, 215u8, 237u8, 129u8, 239u8, 195u8, 109u8, 187u8, 15u8, 250u8, 12u8, 247u8, 15u8, 113u8, 247u8, 204u8]',
    '300000',
  ),
  aleoRemoteRouterReviewedAt: '2026-12-03',
  aleoRemoteRouterSolanaAddress: SOLANA_JITOSOL_METADATA.warpProgramAddress,
} as const

const ALEO_NVDAX_SOLANA_REMOTE_ROUTER = {
  ...newWarpRouteAleoRemoteRouter(
    'hyp_warp_token_nvdax_v2.aleo',
    1399811149,
    '[62u8, 38u8, 88u8, 114u8, 174u8, 211u8, 50u8, 44u8, 0u8, 58u8, 8u8, 182u8, 112u8, 99u8, 11u8, 69u8, 137u8, 150u8, 237u8, 60u8, 242u8, 248u8, 121u8, 157u8, 84u8, 185u8, 114u8, 176u8, 49u8, 237u8, 132u8, 255u8]',
    '300000',
  ),
  aleoRemoteRouterReviewedAt: '2026-12-04',
  aleoRemoteRouterSolanaAddress: SOLANA_NVDAX_METADATA.warpProgramAddress,
} as const

const ALEO_ETH_REMOTE_ROUTER = {
  aleoRemoteRouterVerified: true,
  aleoRemoteRouterSource: ALEO_ETH_REMOTE_ROUTER_SOURCE,
  aleoRemoteRouterReviewedAt: '2026-08-17',
  aleoSampleTransferSource: ALEO_ETH_SAMPLE_TRANSFER_SOURCE,
  aleoDestinationDomain: 1,
  aleoRemoteRouterEvmAddress: '0x38D447694f5c1f773ae3132cf93bF30B7Ec1Fa5A',
  aleoRemoteRouterRecipient: '[0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 56u8, 212u8, 71u8, 105u8, 79u8, 92u8, 31u8, 119u8, 58u8, 227u8, 19u8, 44u8, 249u8, 59u8, 243u8, 11u8, 126u8, 193u8, 250u8, 90u8]',
  aleoRemoteRouterGas: '44000',
  aleoAllowanceSpendersVerified: true,
  aleoUnusedAllowancesVerified: true,
  aleoAllowanceSpender0: 'aleo194tz0jmyq8rd9htvnqppqw4jqerk2p2zd8plzn3sxl06wcgsm5pq9fka74',
  aleoAllowanceSpender1: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceSpender2: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceSpender3: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceAmount1: '0',
  aleoAllowanceAmount2: '0',
  aleoAllowanceAmount3: '0',
} as const

const ALEO_WBTC_REMOTE_ROUTER = {
  aleoRemoteRouterVerified: true,
  aleoRemoteRouterSource: ALEO_WBTC_REMOTE_ROUTER_SOURCE,
  aleoRemoteRouterReviewedAt: '2026-08-17',
  aleoDestinationDomain: 1,
  aleoRemoteRouterEvmAddress: '0x20CDC85778b732073F7EecEF3DF25c0d310f8772',
  aleoRemoteRouterRecipient: '[0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 32u8, 205u8, 200u8, 87u8, 120u8, 183u8, 50u8, 7u8, 63u8, 126u8, 236u8, 239u8, 61u8, 242u8, 92u8, 13u8, 49u8, 15u8, 135u8, 114u8]',
  aleoRemoteRouterGas: '68000',
  aleoAllowanceSpendersVerified: true,
  aleoUnusedAllowancesVerified: true,
  aleoAllowanceSpender0: 'aleo194tz0jmyq8rd9htvnqppqw4jqerk2p2zd8plzn3sxl06wcgsm5pq9fka74',
  aleoAllowanceSpender1: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceSpender2: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceSpender3: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceAmount1: '0',
  aleoAllowanceAmount2: '0',
  aleoAllowanceAmount3: '0',
} as const

const ALEO_USDT_ETHEREUM_REMOTE_ROUTER = {
  aleoRemoteRouterVerified: true,
  aleoRemoteRouterSource: ALEO_USDT_ETHEREUM_REMOTE_ROUTER_SOURCE,
  aleoRemoteRouterReviewedAt: '2026-08-17',
  aleoSampleTransferSource: ALEO_USDT_SAMPLE_TRANSFER_SOURCE,
  aleoSampleTransferDestinationDomain: 56,
  aleoDestinationDomain: 1,
  aleoRemoteRouterEvmAddress: '0x3C2064D78e4578E8F936E3db42aEF044E33FBF31',
  aleoRemoteRouterRecipient: '[0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 0u8, 60u8, 32u8, 100u8, 215u8, 142u8, 69u8, 120u8, 232u8, 249u8, 54u8, 227u8, 219u8, 66u8, 174u8, 240u8, 68u8, 227u8, 63u8, 191u8, 49u8]',
  aleoRemoteRouterGas: '68000',
  aleoAllowanceSpendersVerified: true,
  aleoUnusedAllowancesVerified: true,
  aleoAllowanceSpender0: 'aleo194tz0jmyq8rd9htvnqppqw4jqerk2p2zd8plzn3sxl06wcgsm5pq9fka74',
  aleoAllowanceSpender1: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceSpender2: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceSpender3: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceAmount1: '0',
  aleoAllowanceAmount2: '0',
  aleoAllowanceAmount3: '0',
} as const

const ALEO_SOL_REMOTE_ROUTER = {
  aleoRemoteRouterVerified: true,
  aleoRemoteRouterSource: ALEO_SOL_REMOTE_ROUTER_SOURCE,
  aleoRemoteRouterReviewedAt: '2026-08-17',
  aleoSampleTransitionId: 'au15fg39h53h55tkj0nexrme3k6pvgxngxapcyajdhf06jcg3cyeugq5kd7hg',
  aleoDestinationDomain: 1399811149,
  aleoRemoteRouterSolanaAddress: '8YGT2pZwyZe94qBpGzWfY2TMEVcwaQ1bXAE7YAgpUaM7',
  aleoRemoteRouterRecipient: '[112u8, 4u8, 72u8, 22u8, 219u8, 143u8, 68u8, 202u8, 21u8, 197u8, 236u8, 182u8, 198u8, 142u8, 52u8, 96u8, 142u8, 38u8, 51u8, 113u8, 116u8, 143u8, 96u8, 123u8, 104u8, 126u8, 97u8, 73u8, 7u8, 6u8, 211u8, 122u8]',
  aleoRemoteRouterGas: '300000',
  aleoAllowanceSpendersVerified: true,
  aleoUnusedAllowancesVerified: true,
  aleoAllowanceSpender0: 'aleo194tz0jmyq8rd9htvnqppqw4jqerk2p2zd8plzn3sxl06wcgsm5pq9fka74',
  aleoAllowanceSpender1: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceSpender2: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceSpender3: 'aleo1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq3ljyzc',
  aleoAllowanceAmount1: '0',
  aleoAllowanceAmount2: '0',
  aleoAllowanceAmount3: '0',
} as const

const ALEO_WITHDRAWAL_ACTIVATION = {
  aleoPlaceholderConfiguration: false,
  aleoWithdrawalReviewedAt: '2026-08-26',
} as const

const NEW_WARP_ROUTE_ALEO_ACTIVATION = {
  aleoPlaceholderConfiguration: false,
  aleoWithdrawalReviewedAt: '2026-09-30',
} as const

// Reviewed Sealevel deployment for the Solana-origin SOL deposit route
// (`hyperlane:solana/sol->aleo/sol`). Cross-verified against two independent
// sources per account, per packages/bridge/src/solana/SEALEVEL_NOTES.md §2:
// the hyperlane-registry snapshot at commit 418056e21734d26a7d14692e0ec5e902cc9e86bf
// (mailbox and terminal IGP account, from chains/solanamainnet/addresses.yaml;
// warp program id, from deployments/warp_routes/SOL/aleo-config.yaml,
// ALEO_SOL_HYPERLANE_CONFIG_SOURCE above) confirms the accounts it carries,
// and the real mainnet deposit captured in
// test/fixtures/sealevel-transfer-remote.json (plus
// test/fixtures/sealevel-igp-account.json for the IGP account) confirms
// every account, including the program-derived addresses the registry does
// not itself carry. No discrepancy was found between the two sources for
// any account.
const SOLANA_SOL_DEPOSIT_METADATA = {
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
  solanaReviewedAt: '2026-08-31',
  solanaConfigSource: ALEO_SOL_HYPERLANE_CONFIG_SOURCE,
} as const

// Pause flags reviewed against deployed bytecode on 2026-10-30. Every program
// below asserts its flag inside `finalize`, so a true value fails the transfer.
// Programs built from the current Leo template store the flag in `pause__`
// under the key `false`; older programs use `pause` or `paused` under `true`.
function aleoPause(program: string, mapping: 'pause' | 'paused' | 'pause__', chainId = 'aleo'): AleoMappingPauseSource {
  return { chainId, kind: 'aleo-mapping', program, mapping, key: mapping === 'pause__' ? 'false' : 'true' }
}

function evmPaused(chainId: string, address: string): EvmPausedSource {
  return { chainId, kind: 'evm-paused', address }
}

// Hyperlane warp programs check their flag on both outbound transfer_remote
// and inbound handle, and the synthetic token program checks its own flag on
// mint and burn, so one list serves both directions of a route.
function hyperlanePauseSources(warpProgram: string, warpMapping: 'pause' | 'pause__', tokenProgram: string): BridgePauseSource[] {
  return [aleoPause(warpProgram, warpMapping), aleoPause(tokenProgram, 'pause__')]
}

// Ethereum warp routers expose no pause flag of their own and defer to the
// Mailbox, whose hook and ISM trees each hold one OpenZeppelin Pausable
// member. Walked on mainnet on 2026-10-30:
// - defaultHook (FallbackRouting 0x571f…7cb7) routes the Aleo domain to an
//   Aggregation hook (0xFB5E…EAE9) whose members are a PausableHook, the
//   MerkleTree hook, and the IGP. Aggregation runs every member, so pausing
//   the hook reverts every dispatch to Aleo.
// - defaultIsm (Aggregation 0xDD09…AE82, threshold 2 of 2) pairs a
//   PausableIsm with the routing ISM. The threshold makes it mandatory, so
//   pausing it blocks delivery of every inbound message.
// Either address changes if the Mailbox owner rewires the tree; re-walk it
// when a Hyperlane deployment is reviewed.
const HYPERLANE_ETHEREUM_PAUSABLE_HOOK = '0x3A66Dc852e56d3748838b3C27CF381105b83705b'
const HYPERLANE_ETHEREUM_PAUSABLE_ISM = '0x2D3F4dd71811c1bF27DD42f2003eC9dA2E43D770'

// Dispatch from Ethereum runs the PausableHook; delivery to Ethereum runs the PausableIsm.
function hyperlaneFromEthereum(aleoSources: readonly BridgePauseSource[]): BridgePauseSource[] {
  return [...aleoSources, evmPaused('ethereum', HYPERLANE_ETHEREUM_PAUSABLE_HOOK)]
}

function hyperlaneToEthereum(aleoSources: readonly BridgePauseSource[]): BridgePauseSource[] {
  return [...aleoSources, evmPaused('ethereum', HYPERLANE_ETHEREUM_PAUSABLE_ISM)]
}

const ETH_PAUSE_SOURCES = hyperlanePauseSources('hyp_warp_token_eth_v2.aleo', 'pause', 'arc20_eth.aleo')
const WBTC_PAUSE_SOURCES = hyperlanePauseSources('hyp_warp_token_wbtc_v2.aleo', 'pause', 'arc20_wbtc.aleo')
const USDT_PAUSE_SOURCES = hyperlanePauseSources('hyp_warp_token_usdt_v3.aleo', 'pause__', 'shield_arc22_usdt.aleo')
const SOL_PAUSE_SOURCES = hyperlanePauseSources('hyp_warp_token_sol_v2.aleo', 'pause', 'arc20_sol.aleo')
const BAT_PAUSE_SOURCES = hyperlanePauseSources('hyp_warp_token_bat_v2.aleo', 'pause__', 'shield_arc22_bat.aleo')
const USDG_PAUSE_SOURCES = hyperlanePauseSources('hyp_warp_token_usdg_v2.aleo', 'pause__', 'shield_arc22_usdg.aleo')
const ZEC_PAUSE_SOURCES = hyperlanePauseSources('hyp_warp_token_zec_v2.aleo', 'pause__', 'shield_arc22_zec.aleo')
const JITOSOL_PAUSE_SOURCES = hyperlanePauseSources('hyp_warp_token_jitosol_v2.aleo', 'pause__', 'shield_arc22_jitosol.aleo')
const NVDAX_PAUSE_SOURCES = hyperlanePauseSources('hyp_warp_token_nvdax_v2.aleo', 'pause__', 'shield_arc22_nvdax.aleo')

// xReserve mints and burns run through the bridge program and the stablecoin
// program on Aleo, and every EVM leg calls the xReserve contract, which is
// OpenZeppelin Pausable.
function xReservePauseSources(evmChainId: string, xReserveContract: string, aleoChainId: string, bridgeProgram: string, tokenProgram: string): BridgePauseSource[] {
  return [evmPaused(evmChainId, xReserveContract), aleoPause(bridgeProgram, 'paused', aleoChainId), aleoPause(tokenProgram, 'pause', aleoChainId)]
}

// CCTP burns and mints both go through MessageTransmitterV2, which is Pausable.
// TokenMessengerV2 exposes no pause flag of its own.
function cctpPauseSources(sourceChainId: string, destinationChainId: string): BridgePauseSource[] {
  return [
    evmPaused(sourceChainId, CCTP_MAINNET_METADATA.messageTransmitter),
    evmPaused(destinationChainId, CCTP_MAINNET_METADATA.messageTransmitter),
  ]
}

function route(
  id: string,
  protocol: BridgeProtocol,
  environment: BridgeEnvironment,
  sourceAssetId: string,
  destinationAssetId: string,
  availability: 'active' | 'metadata-required',
  deploymentId: string,
  metadata?: Readonly<Record<string, string | number | boolean>>,
  source?: string,
  pauseSources?: readonly BridgePauseSource[],
): ProtocolBridgeRoute {
  return {
    id,
    protocol,
    environment,
    sourceAssetId,
    destinationAssetId,
    availability,
    deploymentId,
    source: source ?? (protocol === 'xreserve' ? XRESERVE_SOURCE : protocol === 'cctp' ? CCTP_SOURCE : HYPERLANE_SOURCE),
    ...(metadata == null ? {} : { metadata }),
    ...(pauseSources == null ? {} : { pauseSources }),
  }
}

function pair(
  protocol: BridgeProtocol,
  environment: BridgeEnvironment,
  left: string,
  right: string,
  availability: 'active' | 'metadata-required',
  deploymentId: string,
  metadata?: Readonly<Record<string, string | number | boolean>>,
  reverseAvailability: 'active' | 'metadata-required' = availability,
  pauseSources?: readonly BridgePauseSource[],
): ProtocolBridgeRoute[] {
  return [
    route(`${protocol}:${left}->${right}`, protocol, environment, left, right, availability, deploymentId, metadata, undefined, pauseSources),
    route(`${protocol}:${right}->${left}`, protocol, environment, right, left, reverseAvailability, deploymentId, metadata, undefined, pauseSources),
  ]
}

const SHIELD_ARC22_FREEZELIST_PROGRAM = 'shield_arc22_freezelist.aleo'
// Pins the reviewed Shield Core commit enabling mainnet non-ALEO private Hyperlane routes.
const MAINNET_PRIVATE_HYPERLANE_COMMIT = 'b3eab7ee724d931ce1d4355b6f9a12670179e9b7'

function mainnetPrivateMintMetadata(warpProgram: string, destinationRouter?: string) {
  return {
    ...(destinationRouter === undefined ? {} : { destinationRouter }),
    privateMintEncoding: 'address_commitment_v1',
    privateMintAbi: 'claim_private_v1',
    privateMintProgram: warpProgram,
    privateMintMapping: 'claimable',
    privateMintFreezelistProgram: SHIELD_ARC22_FREEZELIST_PROGRAM,
    privateMintCommit: MAINNET_PRIVATE_HYPERLANE_COMMIT,
  } as const
}

function mainnetPrivateOutboundMetadata(tokenProgram: string) {
  return {
    aleoPrivateTransferAbi: 'transfer_remote_private_v1',
    aleoPrivateTransferCommit: MAINNET_PRIVATE_HYPERLANE_COMMIT,
    aleoPrivateTransferFeeMapping: 'private_transfer_fee_bps__',
    aleoPrivateTransferFeeKey: 'false',
    aleoPrivateTransferExecutionVerified: true,
    aleoPrivateTransferTokenProgram: tokenProgram,
    aleoPrivateTransferFreezelistProgram: SHIELD_ARC22_FREEZELIST_PROGRAM,
    aleoPrivateTransferPauseMapping: 'bridge_pause',
    aleoPrivateTransferPauseKey: 'true',
  } as const
}

const routes: ProtocolBridgeRoute[] = [
  ...pair('xreserve', 'mainnet', 'ethereum/usdc', 'aleo/usdcx', 'active', 'xreserve-usdcx-aleo', {
    xReserveContract: '0x8888888199b2Df864bf678259607d6D5EBb4e3Ce',
    sourceChainId: 1,
    sourceDomain: 0,
    ethereumDestinationDomain: 0,
    arcDestinationDomain: 26,
    remoteDomain: 10002,
    remoteToken: 'usdcx_stablecoin.aleo',
    remoteTokenBytes32: '0x11ea7dab1d29d5f61500582c63e98c42e1165f9ba050ea9d0c6af9f871987711',
    minimumAmountAtomic: '2000000',
    withdrawalFeeAtomic: '2000000',
    maxFeeAtomic: '100000',
    bridgeProgram: 'usdcx_bridge_v2.aleo',
    wrapperProgram: 'shielded_usdcx_wrapper.aleo',
    attestationBaseUrl: 'https://xreserve-api.circle.com/v1/attestations',
  }, 'active', xReservePauseSources('ethereum', '0x8888888199b2Df864bf678259607d6D5EBb4e3Ce', 'aleo', 'usdcx_bridge_v2.aleo', 'usdcx_stablecoin.aleo')),
  ...pair('xreserve', 'mainnet', 'arc/usdc', 'aleo/usdcx', 'active', 'xreserve-usdcx-aleo-arc', {
    xReserveContract: '0x8888888199b2Df864bf678259607d6D5EBb4e3Ce',
    sourceChainId: 5042,
    sourceDomain: 26,
    minimumBurnAmountAtomic: '2000000',
    withdrawalFeeAtomic: '16400',
    withdrawalFeeUrl: 'https://api.usdcx.aleo.org/api/estimate-burn-fee',
    withdrawalFeeChain: 'arc',
    withdrawalFeeSource: 'https://usdcx.aleo.org/assets/index-C4YEghH3.js',
    ethereumDestinationDomain: 0,
    arcDestinationDomain: 26,
    remoteDomain: 10002,
    remoteToken: 'usdcx_stablecoin.aleo',
    remoteTokenBytes32: '0x11ea7dab1d29d5f61500582c63e98c42e1165f9ba050ea9d0c6af9f871987711',
    minimumAmountAtomic: '2000000',
    maxFeeAtomic: '100000',
    bridgeProgram: 'usdcx_bridge_v2.aleo',
    wrapperProgram: 'shielded_usdcx_wrapper.aleo',
    attestationBaseUrl: 'https://xreserve-api.circle.com/v1/attestations',
    deploymentSource: ALEO_XRESERVE_SOURCE,
    onchainReviewedAt: '2026-09-28',
  }, 'active', xReservePauseSources('arc', '0x8888888199b2Df864bf678259607d6D5EBb4e3Ce', 'aleo', 'usdcx_bridge_v2.aleo', 'usdcx_stablecoin.aleo')),
  route('cctp:ethereum/usdc->arc/usdc', 'cctp', 'mainnet', 'ethereum/usdc', 'arc/usdc', 'active', 'cctp-v2-ethereum-arc', { ...CCTP_MAINNET_METADATA, destinationChainId: 5042, destinationDomain: 26, sourceChainId: 1, sourceDomain: 0 }, undefined, cctpPauseSources('ethereum', 'arc')),
  route('cctp:base/usdc->arc/usdc', 'cctp', 'mainnet', 'base/usdc', 'arc/usdc', 'active', 'cctp-v2-base-arc', { ...CCTP_MAINNET_METADATA, destinationChainId: 5042, destinationDomain: 26, sourceChainId: 8453, sourceDomain: 6 }, undefined, cctpPauseSources('base', 'arc')),
  route('cctp:arbitrum/usdc->arc/usdc', 'cctp', 'mainnet', 'arbitrum/usdc', 'arc/usdc', 'active', 'cctp-v2-arbitrum-arc', { ...CCTP_MAINNET_METADATA, destinationChainId: 5042, destinationDomain: 26, sourceChainId: 42161, sourceDomain: 3 }, undefined, cctpPauseSources('arbitrum', 'arc')),
  route('cctp:arc/usdc->ethereum/usdc', 'cctp', 'mainnet', 'arc/usdc', 'ethereum/usdc', 'active', 'cctp-v2-arc-ethereum', { ...CCTP_MAINNET_METADATA, sourceChainId: 5042, sourceDomain: 26, destinationChainId: 1, destinationDomain: 0 }, undefined, cctpPauseSources('arc', 'ethereum')),
  route('cctp:arc/usdc->base/usdc', 'cctp', 'mainnet', 'arc/usdc', 'base/usdc', 'active', 'cctp-v2-arc-base', { ...CCTP_MAINNET_METADATA, sourceChainId: 5042, sourceDomain: 26, destinationChainId: 8453, destinationDomain: 6 }, undefined, cctpPauseSources('arc', 'base')),
  route('cctp:arc/usdc->arbitrum/usdc', 'cctp', 'mainnet', 'arc/usdc', 'arbitrum/usdc', 'active', 'cctp-v2-arc-arbitrum', { ...CCTP_MAINNET_METADATA, sourceChainId: 5042, sourceDomain: 26, destinationChainId: 42161, destinationDomain: 3 }, undefined, cctpPauseSources('arc', 'arbitrum')),
  ...pair('xreserve', 'testnet', 'sepolia/usdc', 'aleo-testnet/usdcx', 'active', 'xreserve-usdcx-aleo-testnet', {
    xReserveContract: '0x008888878f94C0d87defdf0B07f46B93C1934442',
    sourceChainId: 11155111,
    sourceDomain: 0,
    ethereumDestinationDomain: 0,
    arcDestinationDomain: 26,
    remoteDomain: 10002,
    remoteToken: 'test_usdcx_stablecoin.aleo',
    remoteTokenBytes32: '0xb143ed52c774cd1d4a519d0e796f15916be5a9e1d45edcd9852dd23f68f53401',
    minimumAmountAtomic: '2000000',
    withdrawalFeeAtomic: '2000000',
    maxFeeAtomic: '100000',
    bridgeProgram: 'test_usdcx_bridge_v2.aleo',
    wrapperProgram: 'shielded_usdcx_wrapper.aleo',
    attestationBaseUrl: 'https://xreserve-api-testnet.circle.com/v1/attestations',
  }, 'active', xReservePauseSources('sepolia', '0x008888878f94C0d87defdf0B07f46B93C1934442', 'aleo-testnet', 'test_usdcx_bridge_v2.aleo', 'test_usdcx_stablecoin.aleo')),
  route('hyperlane:ethereum/eth->aleo/eth', 'hyperlane', 'mainnet', 'ethereum/eth', 'aleo/eth', 'active', 'ETH/aleo', { ...ETH_HYPERLANE_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_eth_v2.aleo') }, undefined, hyperlaneFromEthereum(ETH_PAUSE_SOURCES)),
  route('hyperlane:aleo/eth->ethereum/eth', 'hyperlane', 'mainnet', 'aleo/eth', 'ethereum/eth', 'active', 'ETH/aleo', { ...ETH_HYPERLANE_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_eth_v2.aleo', 1), ...ALEO_ETH_APP_METADATA, ...ALEO_ETH_REMOTE_ROUTER, ...ALEO_WITHDRAWAL_ACTIVATION, ...mainnetPrivateOutboundMetadata('arc20_eth.aleo') }, undefined, hyperlaneToEthereum(ETH_PAUSE_SOURCES)),
  route('hyperlane:ethereum/wbtc->aleo/wbtc', 'hyperlane', 'mainnet', 'ethereum/wbtc', 'aleo/wbtc', 'active', 'WBTC/aleo', { ...WBTC_HYPERLANE_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_wbtc_v2.aleo') }, undefined, hyperlaneFromEthereum(WBTC_PAUSE_SOURCES)),
  route('hyperlane:aleo/wbtc->ethereum/wbtc', 'hyperlane', 'mainnet', 'aleo/wbtc', 'ethereum/wbtc', 'active', 'WBTC/aleo', { ...WBTC_HYPERLANE_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_wbtc_v2.aleo', 1), ...ALEO_WBTC_APP_METADATA, ...ALEO_WBTC_REMOTE_ROUTER, ...ALEO_WITHDRAWAL_ACTIVATION, ...mainnetPrivateOutboundMetadata('arc20_wbtc.aleo') }, undefined, hyperlaneToEthereum(WBTC_PAUSE_SOURCES)),
  route('hyperlane:ethereum/usdt->aleo/usdt', 'hyperlane', 'mainnet', 'ethereum/usdt', 'aleo/usdt', 'active', 'USDT/aleo', { ...USDT_HYPERLANE_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_usdt_v3.aleo') }, undefined, hyperlaneFromEthereum(USDT_PAUSE_SOURCES)),
  route('hyperlane:aleo/usdt->ethereum/usdt', 'hyperlane', 'mainnet', 'aleo/usdt', 'ethereum/usdt', 'active', 'USDT/aleo', { ...USDT_HYPERLANE_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_usdt_v3.aleo', 1), ...ALEO_USDT_APP_METADATA, ...ALEO_USDT_ETHEREUM_REMOTE_ROUTER, ...ALEO_WITHDRAWAL_ACTIVATION, ...mainnetPrivateOutboundMetadata('shield_arc22_usdt.aleo') }, undefined, hyperlaneToEthereum(USDT_PAUSE_SOURCES)),
  route('hyperlane:ethereum/bat->aleo/bat', 'hyperlane', 'mainnet', 'ethereum/bat', 'aleo/bat', 'active', 'BAT/aleo', { ...BAT_HYPERLANE_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_bat_v2.aleo') }, BAT_HYPERLANE_CONFIG_SOURCE, hyperlaneFromEthereum(BAT_PAUSE_SOURCES)),
  route('hyperlane:aleo/bat->ethereum/bat', 'hyperlane', 'mainnet', 'aleo/bat', 'ethereum/bat', 'active', 'BAT/aleo', { ...BAT_HYPERLANE_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_bat_v2.aleo', 1), ...ALEO_BAT_APP_METADATA, ...ALEO_BAT_ETHEREUM_REMOTE_ROUTER, ...NEW_WARP_ROUTE_ALEO_ACTIVATION, ...mainnetPrivateOutboundMetadata('shield_arc22_bat.aleo'), hyperlaneConfigSource: BAT_HYPERLANE_CONFIG_SOURCE }, BAT_HYPERLANE_CONFIG_SOURCE, hyperlaneToEthereum(BAT_PAUSE_SOURCES)),
  route('hyperlane:ethereum/usdg->aleo/usdg', 'hyperlane', 'mainnet', 'ethereum/usdg', 'aleo/usdg', 'active', 'USDG/aleo', { ...USDG_HYPERLANE_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_usdg_v2.aleo') }, USDG_HYPERLANE_CONFIG_SOURCE, hyperlaneFromEthereum(USDG_PAUSE_SOURCES)),
  route('hyperlane:aleo/usdg->ethereum/usdg', 'hyperlane', 'mainnet', 'aleo/usdg', 'ethereum/usdg', 'active', 'USDG/aleo', { ...USDG_HYPERLANE_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_usdg_v2.aleo', 1), ...ALEO_USDG_APP_METADATA, ...ALEO_USDG_ETHEREUM_REMOTE_ROUTER, ...NEW_WARP_ROUTE_ALEO_ACTIVATION, ...mainnetPrivateOutboundMetadata('shield_arc22_usdg.aleo'), hyperlaneConfigSource: USDG_HYPERLANE_CONFIG_SOURCE }, USDG_HYPERLANE_CONFIG_SOURCE, hyperlaneToEthereum(USDG_PAUSE_SOURCES)),
  route('hyperlane:solana/sol->aleo/sol', 'hyperlane', 'mainnet', 'solana/sol', 'aleo/sol', 'active', 'SOL/aleo', { ...SOLANA_SOL_DEPOSIT_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_sol_v2.aleo', 'hyp_warp_token_sol_v2.aleo/aleo1aa0zt0vg9uwknekpqeefkvad55swp7833wc5crp2prv0lm4djuxs5r7k6v') }, undefined, SOL_PAUSE_SOURCES),
  route('hyperlane:aleo/sol->solana/sol', 'hyperlane', 'mainnet', 'aleo/sol', 'solana/sol', 'active', 'SOL/aleo', { ...aleoHyperlanePlaceholders('hyp_warp_token_sol_v2.aleo', 1399811149), ...ALEO_SOL_APP_METADATA, ...ALEO_SOL_REMOTE_ROUTER, ...ALEO_WITHDRAWAL_ACTIVATION, ...mainnetPrivateOutboundMetadata('arc20_sol.aleo') }, undefined, SOL_PAUSE_SOURCES),
  route('hyperlane:solana/bat->aleo/bat', 'hyperlane', 'mainnet', 'solana/bat', 'aleo/bat', 'active', 'BAT/aleo', { ...SOLANA_BAT_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_bat_v2.aleo') }, BAT_HYPERLANE_CONFIG_SOURCE, BAT_PAUSE_SOURCES),
  route('hyperlane:aleo/bat->solana/bat', 'hyperlane', 'mainnet', 'aleo/bat', 'solana/bat', 'active', 'BAT/aleo', { ...SOLANA_BAT_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_bat_v2.aleo', 1399811149), ...ALEO_BAT_APP_METADATA, ...ALEO_BAT_SOLANA_REMOTE_ROUTER, ...NEW_WARP_ROUTE_ALEO_ACTIVATION, ...mainnetPrivateOutboundMetadata('shield_arc22_bat.aleo'), hyperlaneConfigSource: BAT_HYPERLANE_CONFIG_SOURCE }, BAT_HYPERLANE_CONFIG_SOURCE, BAT_PAUSE_SOURCES),
  route('hyperlane:solana/usdg->aleo/usdg', 'hyperlane', 'mainnet', 'solana/usdg', 'aleo/usdg', 'active', 'USDG/aleo', { ...SOLANA_USDG_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_usdg_v2.aleo') }, USDG_HYPERLANE_CONFIG_SOURCE, USDG_PAUSE_SOURCES),
  route('hyperlane:aleo/usdg->solana/usdg', 'hyperlane', 'mainnet', 'aleo/usdg', 'solana/usdg', 'active', 'USDG/aleo', { ...SOLANA_USDG_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_usdg_v2.aleo', 1399811149), ...ALEO_USDG_APP_METADATA, ...ALEO_USDG_SOLANA_REMOTE_ROUTER, ...NEW_WARP_ROUTE_ALEO_ACTIVATION, ...mainnetPrivateOutboundMetadata('shield_arc22_usdg.aleo'), hyperlaneConfigSource: USDG_HYPERLANE_CONFIG_SOURCE }, USDG_HYPERLANE_CONFIG_SOURCE, USDG_PAUSE_SOURCES),
  route('hyperlane:solana/zec->aleo/zec', 'hyperlane', 'mainnet', 'solana/zec', 'aleo/zec', 'active', 'ZEC/aleo', { ...SOLANA_ZEC_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_zec_v2.aleo') }, ZEC_HYPERLANE_CONFIG_SOURCE, ZEC_PAUSE_SOURCES),
  route('hyperlane:aleo/zec->solana/zec', 'hyperlane', 'mainnet', 'aleo/zec', 'solana/zec', 'active', 'ZEC/aleo', { ...SOLANA_ZEC_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_zec_v2.aleo', 1399811149), ...ALEO_ZEC_APP_METADATA, ...ALEO_ZEC_SOLANA_REMOTE_ROUTER, ...NEW_WARP_ROUTE_ALEO_ACTIVATION, ...mainnetPrivateOutboundMetadata('shield_arc22_zec.aleo'), hyperlaneConfigSource: ZEC_HYPERLANE_CONFIG_SOURCE }, ZEC_HYPERLANE_CONFIG_SOURCE, ZEC_PAUSE_SOURCES),
  route('hyperlane:solana/jitosol->aleo/jitosol', 'hyperlane', 'mainnet', 'solana/jitosol', 'aleo/jitosol', 'active', 'jitoSOL/aleo', { ...SOLANA_JITOSOL_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_jitosol_v2.aleo') }, JITOSOL_PROGRAM_SOURCE, JITOSOL_PAUSE_SOURCES),
  route('hyperlane:aleo/jitosol->solana/jitosol', 'hyperlane', 'mainnet', 'aleo/jitosol', 'solana/jitosol', 'active', 'jitoSOL/aleo', { ...SOLANA_JITOSOL_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_jitosol_v2.aleo', 1399811149), ...ALEO_JITOSOL_APP_METADATA, ...ALEO_JITOSOL_SOLANA_REMOTE_ROUTER, ...mainnetPrivateOutboundMetadata('shield_arc22_jitosol.aleo'), aleoPlaceholderConfiguration: false, aleoWithdrawalReviewedAt: '2026-12-03' }, JITOSOL_PROGRAM_SOURCE, JITOSOL_PAUSE_SOURCES),
  route('hyperlane:solana/nvdax->aleo/nvdax', 'hyperlane', 'mainnet', 'solana/nvdax', 'aleo/nvdax', 'active', 'NVDAx/aleo', { ...SOLANA_NVDAX_METADATA, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata('hyp_warp_token_nvdax_v2.aleo') }, NVDAX_PROGRAM_SOURCE, NVDAX_PAUSE_SOURCES),
  route('hyperlane:aleo/nvdax->solana/nvdax', 'hyperlane', 'mainnet', 'aleo/nvdax', 'solana/nvdax', 'active', 'NVDAx/aleo', { ...SOLANA_NVDAX_METADATA, ...aleoHyperlanePlaceholders('hyp_warp_token_nvdax_v2.aleo', 1399811149), ...ALEO_NVDAX_APP_METADATA, ...ALEO_NVDAX_SOLANA_REMOTE_ROUTER, ...mainnetPrivateOutboundMetadata('shield_arc22_nvdax.aleo'), aleoPlaceholderConfiguration: false, aleoWithdrawalReviewedAt: '2026-12-04' }, NVDAX_PROGRAM_SOURCE, NVDAX_PAUSE_SOURCES),
  ...SET_B_WARP_DEPLOYMENTS.flatMap(deployment => deployment.legs.flatMap(leg => {
    const key = deployment.key
    const program = `hyp_warp_token_${key}_v2.aleo`
    const tokenProgram = `shield_arc22_${key}.aleo`
    const pauses = hyperlanePauseSources(program, 'pause__', tokenProgram)
    return [
      route(`hyperlane:${leg.chainId}/${key}->aleo/${key}`, 'hyperlane', 'mainnet',
        `${leg.chainId}/${key}`, `aleo/${key}`, 'active', `${deployment.symbol}/aleo`,
        { ...leg.metadata, ...ALEO_MAILBOX_METADATA, ...mainnetPrivateMintMetadata(program) }, leg.source,
        leg.chainId === 'ethereum' ? hyperlaneFromEthereum(pauses) : pauses),
      route(`hyperlane:aleo/${key}->${leg.chainId}/${key}`, 'hyperlane', 'mainnet',
        `aleo/${key}`, `${leg.chainId}/${key}`, 'active', `${deployment.symbol}/aleo`,
        { ...leg.metadata, ...aleoHyperlanePlaceholders(program, leg.domain), ...deployment.aleoMetadata,
          ...newWarpRouteAleoRemoteRouter(program, leg.domain, leg.recipient, leg.gas),
          ...mainnetPrivateOutboundMetadata(tokenProgram),
          aleoRemoteRouterReviewedAt: '2026-12-09', aleoWithdrawalReviewedAt: '2026-12-09',
          ...(leg.chainId === 'solana'
            ? { aleoRemoteRouterSolanaAddress: leg.metadata.warpProgramAddress! }
            : { aleoRemoteRouterEvmAddress: leg.metadata.routerAddress! }),
          aleoPlaceholderConfiguration: false }, leg.source,
        leg.chainId === 'ethereum' ? hyperlaneToEthereum(pauses) : pauses),
    ]
  })),
  ...pair('hyperlane', 'mainnet', 'aleo/aleo', 'ethereum/aleo', 'metadata-required', 'ALEO/aleo', ALEO_MAILBOX_METADATA),
  ...pair('hyperlane', 'mainnet', 'aleo/aleo', 'solana/aleo', 'metadata-required', 'ALEO/aleo', ALEO_MAILBOX_METADATA),
  ...pair('hyperlane', 'mainnet', 'aleo/aleo', 'base/aleo', 'metadata-required', 'ALEO/aleo', ALEO_MAILBOX_METADATA),
  ...pair('hyperlane', 'mainnet', 'aleo/aleo', 'hyperevm/aleo', 'metadata-required', 'ALEO/aleo', ALEO_MAILBOX_METADATA),
  route('hyperlane:ethereum/usad->aleo/usad', 'hyperlane', 'mainnet', 'ethereum/usad', 'aleo/usad', 'metadata-required', 'USAD/aleo', ALEO_MAILBOX_METADATA),
  route('hyperlane:aleo/usad->ethereum/usad', 'hyperlane', 'mainnet', 'aleo/usad', 'ethereum/usad', 'metadata-required', 'USAD/aleo', aleoHyperlanePlaceholders('hyp_warp_token_usad_v2.aleo', 1)),
  ...(['aleo', 'bsc'] as const).map((source): ProtocolBridgeRoute => ({
    id: `verulink:${source}/aleo->${source === 'aleo' ? 'bsc' : 'aleo'}/aleo`,
    protocol: 'verulink', environment: 'mainnet', availability: 'active',
    sourceAssetId: `${source}/aleo`, destinationAssetId: `${source === 'aleo' ? 'bsc' : 'aleo'}/aleo`,
    deploymentId: 'verulink-bsc-public-aleo-v3', source: VERULINK_SOURCE, metadata: VERULINK_METADATA,
    pauseSources: [
      { chainId: 'bsc', kind: 'evm-paused', address: VERULINK_METADATA.evmTokenService },
      { chainId: 'bsc', kind: 'evm-paused', address: VERULINK_METADATA.evmBridge },
      { chainId: 'aleo', kind: 'aleo-mapping', program: VERULINK_METADATA.aleoTokenService, mapping: 'status', key: `{ chain_id: ${VERULINK_METADATA.evmDomain}u128, token_id: ${VERULINK_METADATA.aleoTokenId} }` },
    ],
  })),
]

/**
 * Supplies the reviewed protocol-route snapshot.
 *
 * Active mainnet non-ALEO Hyperlane routes include private inbound claim and
 * private outbound transfer metadata alongside public route identifiers. Native
 * ALEO and incomplete Hyperlane routes remain `metadata-required` and
 * public-only until reviewed deployment identifiers are pinned. Reading this
 * registry does not contact any chain or bridge provider.
 *
 * @example
 * const bridge = createBridgeClient({ registry: DEFAULT_BRIDGE_REGISTRY })
 */
export const DEFAULT_BRIDGE_REGISTRY: BridgeRegistry = Object.freeze({
  version: '2026-12-23.hyperlane-private-mainnet.1',
  chains: Object.freeze(chains),
  assets: Object.freeze(assets),
  routes: Object.freeze(routes),
  sources: Object.freeze([...new Set(SET_B_WARP_DEPLOYMENTS.flatMap(deployment => [
    deployment.aleoMetadata.aleoProgramSource as string, deployment.aleoMetadata.aleoTokenOwnerSource as string,
    ...deployment.legs.map(leg => leg.source),
  ])), XRESERVE_SOURCE, ALEO_XRESERVE_SOURCE, HYPERLANE_SOURCE, CCTP_SOURCE, USDC_SOURCE, VERULINK_SOURCE, JITOSOL_PROGRAM_SOURCE, SOLANA_JITOSOL_METADATA.collateralConfigSource, NVDAX_PROGRAM_SOURCE, SOLANA_NVDAX_METADATA.solanaConfigSource]),
  getAssets(this: BridgeRegistry, params = {}) {
    const chains = new Map(this.chains.map((chain) => [chain.id, chain]))
    const chainId = params.chainId?.toLowerCase()
    const symbol = params.symbol?.toLowerCase()
    return this.assets.filter((asset) => {
      const chain = chains.get(asset.chainId)
      return (
        (params.environment == null || chain?.environment === params.environment) &&
        (chainId == null || asset.chainId.toLowerCase() === chainId) &&
        (symbol == null || asset.symbol.toLowerCase() === symbol)
      )
    })
  },
  getRoutes(this: BridgeRegistry, params = {}) {
    const assets = new Map(this.assets.map((asset) => [asset.id, asset]))
    const sourceChainId = params.sourceChainId?.toLowerCase()
    const destinationChainId = params.destinationChainId?.toLowerCase()
    const symbol = params.symbol?.toLowerCase()
    return this.routes.filter((route) => {
      const source = assets.get(route.sourceAssetId)!
      const destination = assets.get(route.destinationAssetId)!
      return (
        (params.includeUnavailable === true || route.availability !== 'disabled') &&
        (params.environment == null || route.environment === params.environment) &&
        (params.protocol == null || route.protocol === params.protocol) &&
        (sourceChainId == null || source.chainId.toLowerCase() === sourceChainId) &&
        (destinationChainId == null || destination.chainId.toLowerCase() === destinationChainId) &&
        (symbol == null || source.symbol.toLowerCase() === symbol || destination.symbol.toLowerCase() === symbol)
      )
    })
  },
})
