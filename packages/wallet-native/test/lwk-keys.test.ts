// Mirrors the extension's key, account and identity adapters
// (apps/extension/src/core/chains/liquid/adapters/lwk/**) through the UniFFI API.

import { describe, expect, test } from 'bun:test'
import { createHash, pbkdf2Sync } from 'node:crypto'

import { ABANDON, ABANDON_SLIP77, REGTEST_POLICY_ASSET } from './fixtures'
import {
  Address,
  Bip,
  ContractHash,
  DerivationPath,
  LwkError,
  Mnemonic,
  Network,
  OutPoint,
  Signer,
  Wollet,
  WolletDescriptor,
  assetIdFromIssuance,
  assetIdFromString,
} from './generated'

const ABANDON_TESTNET_DESCRIPTOR =
  "ct(slip77(9c8e4f05c7711a98c838be228bcb84924d4570ca53f35fa1c793e58841d47023),elwpkh([73c5da0a/84'/1'/0']tpubDC8msFGeGuwnKG9Upg7DM2b4DaRqg3CUZa5g8v2SRQ6K4NSkxUgd7HsL2XVWbVm39yBA4LAxysQAm397zwQSQoQgewGiYZqrA9DsP4zbQ1M/<0;1>/*))#2e4n992d"

const ABANDON_BIP84_XPUB =
  '[73c5da0a/84h/1h/0h]tpubDC8msFGeGuwnKG9Upg7DM2b4DaRqg3CUZa5g8v2SRQ6K4NSkxUgd7HsL2XVWbVm39yBA4LAxysQAm397zwQSQoQgewGiYZqrA9DsP4zbQ1M'

const FIRST_TESTNET_ADDRESS =
  'tlq1qq2xvpcvfup5j8zscjq05u2wxxjcyewk7979f3mmz5l7uw5pqmx6xf5xy50hsn6vhkm5euwt72x878eq6zxx2z58hd7zrsg9qn'

/** The base64url text of `entropy`, the shape of generated local root material. */
const base64Url = (entropy: Uint8Array) => Buffer.from(entropy).toString('base64url')

const caught = (run: () => unknown): unknown => {
  try {
    run()
  } catch (error) {
    return error
  }
  throw new Error('expected the call to throw')
}

describe('createLwkMnemonic.ts', () => {
  test('reads a BIP-39 phrase, and generated base64url entropy as the mnemonic it encodes', () => {
    expect(new Mnemonic(ABANDON).toString()).toBe(ABANDON)

    // Generated root material is not a phrase, so the adapter falls back to its entropy.
    const zeroes = base64Url(new Uint8Array(16))
    expect(LwkError.Generic.instanceOf(caught(() => new Mnemonic(zeroes)))).toBe(true)
    expect(Mnemonic.fromEntropy(Buffer.from(zeroes, 'base64url')).toString()).toBe(ABANDON)
    expect(Mnemonic.fromEntropy(new Uint8Array(32).fill(0xff)).toString()).toBe(
      `${'zoo '.repeat(23)}vote`,
    )
  })

  test('refuses entropy BIP-39 cannot encode', () => {
    // 17 bytes decode from base64url but are not a BIP-39 entropy length.
    expect(
      LwkError.Generic.instanceOf(caught(() => Mnemonic.fromEntropy(new Uint8Array(17)))),
    ).toBe(true)
  })
})

describe('identity/createLwkLiquidIdentityBackend.ts', () => {
  test('the mnemonic text derives the BIP-39 seed the identity keys come from', () => {
    const mnemonic = Mnemonic.fromEntropy(new Uint8Array(16))
    const seed = pbkdf2Sync(mnemonic.toString().normalize('NFKD'), 'mnemonic', 2048, 64, 'sha512')

    expect(seed.toString('hex')).toBe(
      '5eb00bbddcf069084889a8ab9155568165f5c453ccb85e70811aaed6f6da5fc19a5ac40b389cd370d086206dec8aa6c43daea6690f20ad3d8d48b2d2ce9e38e4',
    )
  })
})

describe('createLwkNetwork.ts', () => {
  test('maps chain settings to networks with their policy assets', () => {
    const mainnet = Network.mainnet()
    const testnet = Network.testnet()

    expect([mainnet.isMainnet(), mainnet.isTestnet(), mainnet.isRegtest()]).toEqual([
      true,
      false,
      false,
    ])
    expect(mainnet.policyAsset()).toBe(
      '6f0279e9ed041c3d710a9f57d0c02928416460c4b722ae3457a11eec381c526d',
    )
    expect([testnet.isMainnet(), testnet.isTestnet()]).toEqual([false, true])
    expect(testnet.policyAsset()).toBe(
      '144c654344aa716d6f3abcc1ca90e5641e4e2a7f633bc09fe3baf64585819a49',
    )
    expect(Network.regtestDefault().policyAsset()).toBe(REGTEST_POLICY_ASSET)
    expect(testnet.equals(Network.testnet())).toBe(true)
    expect(testnet.equals(mainnet)).toBe(false)
  })

  test('a regtest chain with its own policy asset uses that asset', () => {
    const custom = '0000460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'
    const regtest = Network.regtest(assetIdFromString(custom.toUpperCase()))

    expect(regtest.isRegtest()).toBe(true)
    // Asset ids come back normalized to lowercase hex.
    expect(regtest.policyAsset()).toBe(custom)
    expect(LwkError.Generic.instanceOf(caught(() => assetIdFromString('not an asset')))).toBe(true)
  })
})

describe('wallet/resolveAccount.ts and wallet/withAccountMnemonic.ts', () => {
  test('account group 0 is the master wallet, with a DWID fixed by its descriptor', () => {
    const network = Network.testnet()
    const signer = new Signer(new Mnemonic(ABANDON), network)
    const descriptor = signer.wpkhSlip77Descriptor(0)
    const wollet = new Wollet(network, descriptor)

    expect(descriptor.toString()).toBe(ABANDON_TESTNET_DESCRIPTOR)
    expect(descriptor.isMainnet()).toBe(false)
    expect(wollet.dwid()).toBe('5f42-ad62-d515-96f8-ed85-5d5f-0e86-467e')
    // The stored descriptor string restores the same wallet.
    expect(new Wollet(network, new WolletDescriptor(descriptor.toString())).dwid()).toBe(
      wollet.dwid(),
    )
  })

  test('later account groups are BIP-85 child wallets with their own descriptor and DWID', () => {
    const network = Network.testnet()
    const master = new Signer(new Mnemonic(ABANDON), network)
    const masterDwid = new Wollet(network, master.wpkhSlip77Descriptor(0)).dwid()

    // BIP-85 vector for this seed, index 0, 12 words.
    expect(master.deriveBip85Mnemonic(0, 12).toString()).toBe(
      'prosper short ramp prepare exchange stove life snack client enough purpose fold',
    )

    const child = master.deriveBip85Mnemonic(1, 12)
    expect(child.toString().split(' ')).toHaveLength(12)
    expect(master.deriveBip85Mnemonic(1, 12).toString()).toBe(child.toString())

    const account = new Signer(child, network)
    const descriptor = account.wpkhSlip77Descriptor(0)
    expect(account.fingerprint()).not.toBe(master.fingerprint())
    expect(descriptor.toString()).not.toBe(ABANDON_TESTNET_DESCRIPTOR)
    expect(new Wollet(network, descriptor).dwid()).not.toBe(masterDwid)
  })
})

describe('wallet/getWalletDescriptor/index.ts', () => {
  test('discloses the BIP-84 key origin and xpub, which derive the wallet scripts', () => {
    const signer = new Signer(new Mnemonic(ABANDON), Network.testnet())
    const keyoriginXpub = signer.keyoriginXpub(Bip.bip84())

    expect(keyoriginXpub).toBe(ABANDON_BIP84_XPUB)
    expect(signer.keyoriginXpub(Bip.bip49())).toStartWith('[73c5da0a/49h/1h/0h]tpub')

    // The disclosed multipath key, with the wallet's blinding key, is the wallet descriptor.
    const disclosed = new WolletDescriptor(
      `ct(slip77(${ABANDON_SLIP77}),elwpkh(${keyoriginXpub}/<0;1>/*))`,
    )
    expect(disclosed.toString()).toBe(ABANDON_TESTNET_DESCRIPTOR)
    expect(new Wollet(Network.testnet(), disclosed).address(0).address().toString()).toBe(
      FIRST_TESTNET_ADDRESS,
    )
  })
})

describe('wallet/signMessage.ts', () => {
  const network = Network.testnet()
  const signer = new Signer(new Mnemonic(ABANDON), network)
  const wollet = new Wollet(network, signer.wpkhSlip77Descriptor(0))

  /** The adapter's findDerivationPath: scan receive then change addresses for the script. */
  const findDerivationPath = (script: string) => {
    for (const derive of [(i: number) => wollet.address(i), (i: number) => wollet.change(i)]) {
      for (let index = 0; index <= 20; index++) {
        const derived = derive(index)
        if (derived.address().scriptPubkey().toString() === script) return derived.derivationPath()
      }
    }
    return undefined
  }

  test('signs with the key of the wallet address the dapp names', async () => {
    const named = wollet.change(3).address().toString()
    const address = Address.parse(named, network)
    const path = findDerivationPath(address.scriptPubkey().toString())

    expect(path?.toString()).toBe("84'/1'/0'/1/3")
    const signature = await signer.signMessage('Lightspear sign-in', path!)
    expect(signature).toBe(
      await signer.signMessage('Lightspear sign-in', new DerivationPath("m/84'/1'/0'/1/3")),
    )
    expect(signature).not.toBe(
      await signer.signMessage('Lightspear sign-in', new DerivationPath("m/84'/1'/0'/0/3")),
    )

    // Bitcoin signmessage: a 65-byte recoverable signature with a compressed-key header.
    const bytes = Buffer.from(signature, 'base64')
    expect(bytes).toHaveLength(65)
    expect(bytes[0]).toBeGreaterThanOrEqual(31)
    expect(bytes[0]).toBeLessThanOrEqual(34)
  })

  test('finds no key for an address outside the wallet', () => {
    const foreign = new Wollet(
      network,
      new Signer(Mnemonic.fromEntropy(new Uint8Array(16).fill(1)), network).wpkhSlip77Descriptor(0),
    )
    const script = Address.parse(foreign.address(0).address().toString(), network)
      .scriptPubkey()
      .toString()

    expect(findDerivationPath(script)).toBeUndefined()
  })
})

describe('wallet/verifyRegistryEntry.ts', () => {
  /** The adapter's canonicalJson: keys sorted, no whitespace. */
  const canonicalJson = (value: unknown): string => {
    if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
    if (value !== null && typeof value === 'object') {
      const entries = Object.entries(value).toSorted(([left], [right]) => (left < right ? -1 : 1))
      return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`
    }
    return JSON.stringify(value)
  }

  const assetIdOf = (contract: object, prevout: string) =>
    assetIdFromIssuance(
      new OutPoint(prevout),
      ContractHash.fromBytes(createHash('sha256').update(canonicalJson(contract)).digest()),
    )

  // Registry entry from LWK's registry tests.
  const contract = {
    version: 0,
    ticker: 'BSOPS',
    precision: 0,
    name: 'TestOps',
    issuer_pubkey: '02fd002ce3bb8bb5d626aec4b3821d100c0e2cae226f8199860767cb70b69a3305',
    entity: { domain: 'nitramiz.github.io' },
  }
  const prevout = 'ff0cbfa8d97a192a0e296451afee8028c9d414aae6dee145f4d71d35518c9962:1'

  test('accepts an entry whose contract and issuance prevout commit to the asset id', () => {
    expect(assetIdOf(contract, prevout)).toBe(
      '8363084c77fbaebce672092d301fc103495546457468b88a0830ce4797562c03',
    )
  })

  test('rejects an entry whose contract was altered', () => {
    expect(assetIdOf({ ...contract, ticker: 'FAKE' }, prevout)).not.toBe(
      '8363084c77fbaebce672092d301fc103495546457468b88a0830ce4797562c03',
    )
    expect(
      assetIdOf(contract, 'ff0cbfa8d97a192a0e296451afee8028c9d414aae6dee145f4d71d35518c9962:0'),
    ).not.toBe('8363084c77fbaebce672092d301fc103495546457468b88a0830ce4797562c03')
  })

  test('the contract hash reads back in the display order issuance tools use', () => {
    // Liquid USDt: its contract hash and issuance prevout, as in the Simplex chain vectors.
    const usdt = {
      entity: { domain: 'tether.to' },
      issuer_pubkey: '0337cceec0beea0232ebe14cba0197a9fbd45fcf2ec946749de920e71434c2b904',
      name: 'Tether USD',
      precision: 8,
      ticker: 'USDt',
      version: 0,
    }
    const hash = ContractHash.fromBytes(createHash('sha256').update(canonicalJson(usdt)).digest())

    expect(hash.toString()).toBe('3c7f0a53c2ff5b99590620d7f6604a7a3a7bfbaaa6aa61f7bfc7833ca03cde82')
    expect(ContractHash.fromString(hash.toString()).toBytes()).toEqual(hash.toBytes())
    expect(
      assetIdOf(usdt, '9596d259270ef5bac0020435e6d859aea633409483ba64e232b8ba04ce288668:0'),
    ).toBe('ce091c998b83c78bb71a632313ba3760f1763d9cfcffae02258ffa9865a37bd2')
  })
})
