import { expect, test } from 'bun:test'

import { isWalletConnectUri } from './walletConnectUri'

const TOPIC = 'c9e6d30fb34afe70a15c14e9337ba8e4d5a35dd695c39b94884b0ee60c69d168'

test('accepts v2 pairing URIs', () => {
  expect(isWalletConnectUri(`wc:${TOPIC}@2?relay-protocol=irn&symKey=7ff3e362f8`)).toBe(true)
  expect(isWalletConnectUri(`wc://${TOPIC}@2?symKey=7ff3e362f8`)).toBe(true)
})

test('rejects other schemes, v1 URIs and URIs without a topic', () => {
  expect(isWalletConnectUri(`https://example.com/wc:${TOPIC}@2`)).toBe(false)
  expect(isWalletConnectUri(`wc:${TOPIC}@1?bridge=https%3A%2F%2Fbridge&key=00`)).toBe(false)
  expect(isWalletConnectUri('wc:@2?symKey=00')).toBe(false)
  expect(isWalletConnectUri(`wc:${TOPIC}@2 trailing`)).toBe(false)
})
