import { expect, test } from 'bun:test'

import { isWalletConnectUri } from './walletConnectUri'

const TOPIC = 'c9e6d30fb34afe70a15c14e9337ba8e4d5a35dd695c39b94884b0ee60c69d168'
const SYM_KEY = '7ff3e362f825ab868e20e767fe580d0311181632707e7c878cbeca0238d45b8b'
const future = () => Math.floor(Date.now() / 1000) + 300

test('accepts v2 pairing URIs the SDK can pair with', () => {
  expect(isWalletConnectUri(`wc:${TOPIC}@2?relay-protocol=irn&symKey=${SYM_KEY}`)).toBe(true)
  expect(
    isWalletConnectUri(
      `wc:${TOPIC}@2?relay-protocol=irn&symKey=${SYM_KEY}&expiryTimestamp=${future()}`,
    ),
  ).toBe(true)
})

test('rejects URIs without a symmetric key or relay protocol', () => {
  expect(isWalletConnectUri(`wc:${TOPIC}@2?relay-protocol=irn`)).toBe(false)
  expect(isWalletConnectUri(`wc:${TOPIC}@2?symKey=${SYM_KEY}`)).toBe(false)
})

test('rejects expired URIs', () => {
  expect(
    isWalletConnectUri(`wc:${TOPIC}@2?relay-protocol=irn&symKey=${SYM_KEY}&expiryTimestamp=1`),
  ).toBe(false)
})

test('rejects other schemes, v1 URIs and URIs without a topic', () => {
  expect(isWalletConnectUri(`https://example.com/wc:${TOPIC}@2?relay-protocol=irn&symKey=00`)).toBe(
    false,
  )
  expect(isWalletConnectUri(`${TOPIC}@2?relay-protocol=irn&symKey=${SYM_KEY}`)).toBe(false)
  expect(isWalletConnectUri(`wc:${TOPIC}@1?bridge=https%3A%2F%2Fbridge&key=00`)).toBe(false)
  expect(isWalletConnectUri(`wc:@2?relay-protocol=irn&symKey=${SYM_KEY}`)).toBe(false)
  expect(isWalletConnectUri('wc:%E0%A4%A')).toBe(false)
})
