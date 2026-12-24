/** Preserves canonical route hashes from Veil 61c8c46 for September registry recovery. */
export const SEPTEMBER_ROUTE_HASHES: Readonly<Record<string, string>> = {
  'xreserve:ethereum/usdc->aleo/usdcx': '0xa44b4fddb24ef7b6bf9b9b1c412995dd2ae23a8ac062174bad4e5e728b287174',
  'xreserve:aleo/usdcx->ethereum/usdc': '0xd4afb499f403e6b78b8de118f5c0fe9be43343e6b098c69019b93ac5eaf1466b',
  'xreserve:arc/usdc->aleo/usdcx': '0xe2a37bbdde3b7262ed87d18b1b6fcb520c07fcb4da0d216dcd332e1ef9f81c41',
  'xreserve:aleo/usdcx->arc/usdc': '0x78dd0baaced8f33a084a4ea19768c1771f668ae2599ae7665b4292d1a032a1db',
  'cctp:ethereum/usdc->arc/usdc': '0xf69fa7970f64756124f0da2e3b47a4b424a14b1748ac1a9146c25fb0d7966ad0',
  'cctp:base/usdc->arc/usdc': '0xdb2e91ace6eee39f726f0a929384dd5f0968eccdb69f975eeeee5f4ad564f4de',
  'cctp:arbitrum/usdc->arc/usdc': '0x00403b53205fdd343683e252ec794d686c0d3315a218763d6124f62d208bd8af',
  'cctp:arc/usdc->ethereum/usdc': '0xf8e6691b4d72fba2aeb084fcbf635487d7c46f2c1dd74d043b7425fdd2be3a75',
  'cctp:arc/usdc->base/usdc': '0x38ccaa7ec19aa858c066750577ce1eb5c5277de2019ad6fd29c4f231b870acd0',
  'cctp:arc/usdc->arbitrum/usdc': '0x84af98eec91a26c7458c22fa874b84396c51c91af25c4bd55188b488fcc05932',
  'xreserve:sepolia/usdc->aleo-testnet/usdcx': '0xdc223b4d3415692948d238ec30592174009612be1d803ef6137e0fc865d73c0a',
  'xreserve:aleo-testnet/usdcx->sepolia/usdc': '0x12545bf00d3cbd40f58e9d260f7a4e33abf786fb278e738872f0f9de6ba5860c',
  'hyperlane:ethereum/eth->aleo/eth': '0x68f54e7e80290d14efb04f96615acbfc7f62f3ae3258a871c8d0ed337385d374',
  'hyperlane:aleo/eth->ethereum/eth': '0x1bb78fc35866c861c91bafad2d86a80f6721421f8c1634ea37922f7bcdf1313f',
  'hyperlane:ethereum/wbtc->aleo/wbtc': '0xb9e5183ffe3ee6de045cb455791df38f4cd3e857a807b0684388e8daf52377a8',
  'hyperlane:aleo/wbtc->ethereum/wbtc': '0xaa826701601dbdca39851f553a64a06f8d09b766437ada933bfa9d92ffdd8b5b',
  'hyperlane:ethereum/usdt->aleo/usdt': '0xe5bf77a295e6336e2dcba97a245ce088951caa9072c64b1b9b77bcb24f24a393',
  'hyperlane:aleo/usdt->ethereum/usdt': '0xd11ffde0d249872f4e60a9ebf20011e943b0c9feb5a0adfae91a7c860eac61c6',
  'hyperlane:ethereum/bat->aleo/bat': '0x2f4f3cc67134f77acf0fe302103d7275b28e2ef57f56b6bde1318493c48770d3',
  'hyperlane:aleo/bat->ethereum/bat': '0x133b408f679be76dc70061594c8015aaacc431ad05aa6200d4631d3d6c60fc49',
  'hyperlane:ethereum/usdg->aleo/usdg': '0xca773e6381538fada99de9a10e9459e55329cadc17e4a2c9061c5835f9da4c77',
  'hyperlane:aleo/usdg->ethereum/usdg': '0xecc305b235236a5bf3ab7c3e14708c080822f6584258207ab7c973e29c6fcec8',
  'hyperlane:solana/sol->aleo/sol': '0xbaf4d8a05f32249a097e5d4236ac0161213e37eabca9991ffda248183b2c55a1',
  'hyperlane:aleo/sol->solana/sol': '0x69b42a471fba4bc105da8d3b2762150178dc6fb1362d3e277fd08c7092c8006a',
  'hyperlane:solana/bat->aleo/bat': '0xd8aa2632ca5b2782d179f4eab02b60372c8d58cc751fb36855c1e2db50faca5e',
  'hyperlane:aleo/bat->solana/bat': '0xd1dd51a63da63adc12737e8a9bb0f6380be62789afe8b48645a1b3645e109d6e',
  'hyperlane:solana/usdg->aleo/usdg': '0x69f55576d88e3a32e0761c5231722ecbfbbe9c47103096b612a3ba91d497c432',
  'hyperlane:aleo/usdg->solana/usdg': '0x8e3b2d3c2e25f70be2fbbef589b9cd540431c13fca680604978f0a52061ab62a',
  'hyperlane:solana/zec->aleo/zec': '0xd9f866f74baa07917d778d5542cbf9e02ad7a7e5420cc4db8bd0574f5f911cc9',
  'hyperlane:aleo/zec->solana/zec': '0x8695c2a784a45b00247af9683360d096ef28f7d5f56c0e85bac194139f2c4d62',
  'hyperlane:aleo/aleo->ethereum/aleo': '0xe829c0747305bfd6f57b4ec643abff9234a5d5a6e4b910cf85514255d3184d78',
  'hyperlane:ethereum/aleo->aleo/aleo': '0x22c51726ccb69a7bd9bc0c930a77ba16a6b65ab59b3cca503b5dd55f5d95c33a',
  'hyperlane:aleo/aleo->solana/aleo': '0x07d9040b8484c89347601b5ecf6a362c0fb64a9afec634a90c0f5bf4964e0969',
  'hyperlane:solana/aleo->aleo/aleo': '0x847973f4186d6a03fe976a237799093e789ad536703d0d39673930e354149c23',
  'hyperlane:aleo/aleo->base/aleo': '0xc82742b13ee44a5f2ff4697ed7fcd88baf4faaed7b6d49778df238bf056b11ba',
  'hyperlane:base/aleo->aleo/aleo': '0xeeaae2aec3c0c1c1faf42b2a1fbd70e0a82b34af78ebe16fb9c1ec0394d38358',
  'hyperlane:aleo/aleo->hyperevm/aleo': '0x7e3cfc7407d5e136108d2a4ac1b3125b211080a880023329e723dddfb890d1d0',
  'hyperlane:hyperevm/aleo->aleo/aleo': '0x6f841ad12206d30fa1d7501bb175bdd22463e2755079e77a66bb7d737c677080',
  'hyperlane:ethereum/usad->aleo/usad': '0xdbe044e86456de025a3895341d2bee19f2f1443ae35b0c727ce1ff95fb8ca6a6',
  'hyperlane:aleo/usad->ethereum/usad': '0x7ca2bf58c99ea3a9528b4aad047e2fc47e17bae1453c3acf8f1a7ded7f682d02'
}

/**
 * Preserves route fingerprints from Veil 5bce609 for November registry recovery.
 * Reuses the unchanged September deployments and pins the two added Verulink directions.
 * @example const fingerprint = NOVEMBER_ROUTE_HASHES['verulink:aleo/aleo->bsc/aleo']
 */
export const NOVEMBER_ROUTE_HASHES: Readonly<Record<string, string>> = {
  ...SEPTEMBER_ROUTE_HASHES,
  'verulink:aleo/aleo->bsc/aleo': '0x5303977b3913ea8017add719ddeb2d3a6fe7aef19d8170fc460c44c86b7d031d',
  'verulink:bsc/aleo->aleo/aleo': '0x3ff85b998b1071e6dff266fdcf0b1f2f0440d023a590433344514c8af19aee31',
}

/**
 * Preserves route fingerprints from Veil 4c9b129 for jitoSOL registry recovery.
 * Reuses the unchanged November deployments and pins both jitoSOL directions.
 * @example const fingerprint = JITOSOL_ROUTE_HASHES['hyperlane:solana/jitosol->aleo/jitosol']
 */
export const JITOSOL_ROUTE_HASHES: Readonly<Record<string, string>> = {
  ...NOVEMBER_ROUTE_HASHES,
  'hyperlane:solana/jitosol->aleo/jitosol': '0x31c7f383d19b5273aa008f736265e348206bf47620f09ece6b8698ee83c8d652',
  'hyperlane:aleo/jitosol->solana/jitosol': '0x59f0874fb561d493e337f584a73a865e2d44f694a9dae0cc7088862e929c1ba7',
}

/**
 * Preserves route fingerprints from Veil 7d69bc2d for NVDAx registry recovery.
 * Reuses the unchanged jitoSOL deployments and pins both NVDAx directions.
 * @example const fingerprint = NVDAX_ROUTE_HASHES['hyperlane:solana/nvdax->aleo/nvdax']
 */
export const NVDAX_ROUTE_HASHES: Readonly<Record<string, string>> = {
  ...JITOSOL_ROUTE_HASHES,
  'hyperlane:solana/nvdax->aleo/nvdax': '0xa4ad5f4c4c09fa253fde3de616475119b5e9fa50508e73345445aa202d07181d',
  'hyperlane:aleo/nvdax->solana/nvdax': '0x4b92176112eadfafa43bc9519e055c4372f7ac3c2bbd0b306dc36fa8cc17c833',
}

/**
 * Preserves December 7 owner-corrected route fingerprints from Veil fc529a5b.
 * Keeps saved plans and checkpoints valid only while their deployments match.
 * @example const fingerprint = OWNER_METADATA_ROUTE_HASHES['hyperlane:aleo/nvdax->solana/nvdax']
 */
export const OWNER_METADATA_ROUTE_HASHES: Readonly<Record<string, string>> = {
  ...NVDAX_ROUTE_HASHES,
  'hyperlane:aleo/jitosol->solana/jitosol': '0x03d83930cae08b00f8c3e9609de50436788fde84e3ee2b8d8e89b33e509b5fdd',
  'hyperlane:aleo/nvdax->solana/nvdax': '0xfc760540e965270674963b19bfc0f98268776bfaefc834d71d433bdc4a657325',
}

/**
 * Preserves the initial set B route fingerprints from Veil 136413c27.
 * Rejects plans saved with admin owners before the on-chain migration published them.
 * @example const fingerprint = SET_B_INITIAL_ROUTE_HASHES['hyperlane:aleo/hype->hyperevm/hype']
 */
export const SET_B_INITIAL_ROUTE_HASHES: Readonly<Record<string, string>> = {
  ...OWNER_METADATA_ROUTE_HASHES,
  'hyperlane:hyperevm/hype->aleo/hype': '0x3dbdf54f1eae703cb5f0a3d85f742ed802c3b4cc8bde1bd00e7a2cb12d6daa3d',
  'hyperlane:aleo/hype->hyperevm/hype': '0x5a24313385db55c418c7f63511a1c62b799207c0aca0e4e8d1b75c41af9519b5',
  'hyperlane:ethereum/paxg->aleo/paxg': '0x86384199726ec71617242cf7cd0083c5b2b2fd081480fb7610795ef2f1d410e7',
  'hyperlane:aleo/paxg->ethereum/paxg': '0x8d223a5f3ce50f12a0920a1afd7bf5f628487ec028e774f73d79868fde70a05e',
  'hyperlane:solana/paxg->aleo/paxg': '0xac36a414f1d03a6db9a9a65ce7ee46fcb3217830cc1f1fe3e414b9742dd109f0',
  'hyperlane:aleo/paxg->solana/paxg': '0x1170754c33c62b19ad420dc3574efc3e0fca3249864935fddd2d6b01ba4887ff',
  'hyperlane:solana/tslax->aleo/tslax': '0xdc3f778df9a911f3a79c61a0d70a8d27c9925204424b827141b360f20f8f093e',
  'hyperlane:aleo/tslax->solana/tslax': '0x184c41eb1620d10501ff50ef2bfcdb3db32bf54a65cf9c5ae0f4123c03b8caf3',
  'hyperlane:solana/spyx->aleo/spyx': '0x94bfb1454b3740e84553c83ec98876b40fc343e34db63d48d326a5220ceffefa',
  'hyperlane:aleo/spyx->solana/spyx': '0x8646124674335d177667490e1d904ac8bc5be9d96e6da9783a0003fec93177b2',
  'hyperlane:solana/qqqx->aleo/qqqx': '0xafac8c84dac229649aac5cf9f77a4d42bd7199a52aaa0a3c9cbf7199619153bb',
  'hyperlane:aleo/qqqx->solana/qqqx': '0x7df1a13e95ae002191365891c2b1ee66c4b4c9eaefcb7ae5ffcd6a3995cfe3f1',
}

/**
 * Preserves published-owner route fingerprints from Veil bc305e771.
 * Keeps unchanged checkpoints compatible across the admin-owner migration.
 * @example const fingerprint = SET_B_ONCHAIN_ROUTE_HASHES['hyperlane:aleo/hype->hyperevm/hype']
 */
export const SET_B_ONCHAIN_ROUTE_HASHES: Readonly<Record<string, string>> = {
  ...SET_B_INITIAL_ROUTE_HASHES,
  'hyperlane:aleo/hype->hyperevm/hype': '0xff9b960180ca028dadb924c74c0956edb3bd1a17b4612d11f9c27db6a8eecc37',
  'hyperlane:aleo/paxg->ethereum/paxg': '0xe41ae7b9d28942755db22def0c5e94371dc4d0ceda3541d4cf1c603f7ffb77f8',
  'hyperlane:aleo/paxg->solana/paxg': '0xd944618d82c04aa01f39eb96c4471e78b4c49e36072ec9f8607607aabea9a4a3',
  'hyperlane:aleo/tslax->solana/tslax': '0x469ab1bcab6a2093fecb0813036664364cba4fdad346708ba75a512e8a26ca3b',
  'hyperlane:aleo/spyx->solana/spyx': '0xea3aa0964a940aa84d87a4c316dd8098eee02f4583f869c4411c7ac2826b503e',
  'hyperlane:aleo/qqqx->solana/qqqx': '0x2397e6c7dcf2633a3c8939e297123f802f872fd33fc0de64751b3a7407825c08',
}

/**
 * Preserves admin-owner route fingerprints from the December 10 registry snapshot.
 * Keeps unchanged public plans and checkpoints valid across additive private Hyperlane metadata.
 * @example const fingerprint = SET_B_ADMIN_OWNER_ROUTE_HASHES['hyperlane:aleo/hype->hyperevm/hype']
 */
export const SET_B_ADMIN_OWNER_ROUTE_HASHES: Readonly<Record<string, string>> = {
  ...SET_B_ONCHAIN_ROUTE_HASHES,
  'hyperlane:aleo/hype->hyperevm/hype': '0x3c58f46373592e38f625b53538052c9fcd25c01174c249c6eac317064135d985',
  'hyperlane:aleo/paxg->ethereum/paxg': '0x25833eec5af869972a78320bf2748508926ec80c78ac8bcf789408607d53b659',
  'hyperlane:aleo/paxg->solana/paxg': '0x2e8f908d89b28c023a4687391033243087110762d5aef2fbd79f341ba702dcec',
  'hyperlane:aleo/tslax->solana/tslax': '0xb5f830810e290c21573d23bc367e7ae425a06eab6ded608108584ca4471a763b',
  'hyperlane:aleo/spyx->solana/spyx': '0x100ca259044f9686c297b204fc83f8294255dab715bcf4a6f0b11564ce079d09',
  'hyperlane:aleo/qqqx->solana/qqqx': '0xb0721a57fa82e7455ec43fe2d8deb52a2824661f4849012963ce2af0ca58ab87',
}
