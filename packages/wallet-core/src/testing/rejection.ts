/**
 * The reason `promise` rejected with; throws when it resolves. Tests assert on it with plain
 * matchers (`expect(await rejectionOf(p)).toMatchObject(...)`), which the `await-thenable` lint
 * rule accepts where Bun's `.rejects` chain is not typed as a promise. Tests only.
 */
export async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }

  throw new Error('Expected the promise to reject')
}
