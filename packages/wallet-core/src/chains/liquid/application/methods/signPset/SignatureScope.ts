const ALL = 1
const NONE = 2
const SINGLE = 3
const ANYONECANPAY = 0x80

/** What a signature narrower than the whole transaction leaves open; inputs and outputs count from 1. */
export type SignatureScopeFacts =
  | { kind: 'unrecognised'; input: number }
  | {
      kind: 'partial'
      input: number
      /** `one`: only the signed input; `all`: every input. */
      inputs: 'one' | 'all'
      /** `paired`: only the output at the input's position. */
      outputs: 'all' | 'paired' | 'none'
      consequence: 'add-inputs' | 'send-anywhere' | 'change-everything' | 'change-other-outputs'
    }

export class SignatureScope {
  constructor(
    private readonly sighashType: number,
    private readonly input: number,
    private readonly outputCount: number,
  ) {}

  /** Undefined for a signature over the whole transaction. */
  get scope(): SignatureScopeFacts | undefined {
    const base = this.sighashType & 0x1f
    const anyoneCanPay = (this.sighashType & ANYONECANPAY) !== 0
    const input = this.input + 1

    if (this.sighashType === 0 || (base === ALL && !anyoneCanPay)) return undefined
    if (![ALL, NONE, SINGLE].includes(base)) return { kind: 'unrecognised', input }

    const pairedOutput = base === SINGLE && this.input < this.outputCount

    return {
      kind: 'partial',
      input,
      inputs: anyoneCanPay ? 'one' : 'all',
      outputs: base === ALL ? 'all' : pairedOutput ? 'paired' : 'none',
      consequence: this.consequence(base === ALL, pairedOutput, anyoneCanPay),
    }
  }

  private consequence(
    all: boolean,
    pairedOutput: boolean,
    anyoneCanPay: boolean,
  ): 'add-inputs' | 'send-anywhere' | 'change-everything' | 'change-other-outputs' {
    if (all) return 'add-inputs'
    if (!pairedOutput) return 'send-anywhere'

    return anyoneCanPay ? 'change-everything' : 'change-other-outputs'
  }
}
