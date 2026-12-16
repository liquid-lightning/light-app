export type KeyedSerialQueue = {
  /**
   * Runs `task` after every task queued earlier under `key` has settled. Tasks under different
   * keys run concurrently; a rejected task does not stop the ones queued after it.
   */
  run<TResult>(key: string, task: () => Promise<TResult>): Promise<TResult>
}

export function createKeyedSerialQueue(): KeyedSerialQueue {
  const tails = new Map<string, Promise<void>>()

  return {
    run(key, task) {
      const run = (tails.get(key) ?? Promise.resolve()).then(task)
      const tail = run.then(noop, noop)

      tails.set(key, tail)
      void tail.then(() => {
        if (tails.get(key) === tail) tails.delete(key)
      })

      return run
    },
  }
}

function noop(): void {}
