import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { checkInvalidTranslations, checkMissingTranslations } from '@lingual/i18n-check'

type Catalog = Record<string, string>

const root = fileURLToPath(new URL('../', import.meta.url))
const resources = path.join(root, 'src/localization/resources')
const reference = path.join(resources, 'en.json')
const options = { format: 'i18next' } as const
// A complete i18next placeholder: {{name}}, {{- name}}, {{name, format(...)}}.
const PLACEHOLDER = /\{\{\s*-?\s*[\w.]+\s*(?:,[^{}]*)?\}\}/g

function findMessageError(message: string): string | undefined {
  if (!message.trim()) return 'Message is empty.'
  if (/[{}]/.test(message.replace(PLACEHOLDER, ''))) {
    return 'Malformed interpolation. See: https://www.i18next.com/misc/json-format'
  }
}

function main() {
  const args = process.argv.slice(2)
  const unknown = args.find(arg => !['--fix', '--help', '-h'].includes(arg))
  if (unknown) throw new Error(`Unknown argument: ${unknown}`)
  if (args.includes('--help') || args.includes('-h')) {
    console.log('Usage: bun scripts/lint-locales.ts [--fix]')
    return
  }

  const files = readdirSync(resources, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
    .map(entry => path.join(resources, entry.name))
    .sort()
  if (!files.includes(reference)) {
    throw new Error(`Source locale not found: ${reference}`)
  }

  let errors = 0
  let fixed = 0
  const catalogs = new Map<string, Catalog>()
  const report = (filename: string, rule: string, message: string) => {
    console.error(`${path.relative(root, filename)}:0:0  error  i18n/${rule}\n${message}`)
    errors += 1
  }

  for (const filename of files) {
    const text = readFileSync(filename, 'utf8')
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch (error) {
      report(filename, 'valid-json', error instanceof Error ? error.message : String(error))
      continue
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      report(filename, 'valid-catalog', 'Expected a flat object of strings.')
      continue
    }
    const entries = Object.entries(parsed)
    const invalidEntry = entries.find(([, value]) => typeof value !== 'string')
    if (invalidEntry) {
      report(filename, 'valid-catalog', `Expected a string at ${JSON.stringify(invalidEntry[0])}.`)
      continue
    }
    const catalog = parsed as Catalog
    for (const [key, value] of Object.entries(catalog)) {
      const error = findMessageError(value)
      if (error) report(filename, 'valid-message', `${JSON.stringify(key)}: ${error}`)
    }
    const sorted = Object.fromEntries(
      Object.entries(catalog).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    )
    const keys = Object.keys(catalog)
    const sortedKeys = Object.keys(sorted)
    if (keys.some((key, index) => key !== sortedKeys[index])) {
      if (args.includes('--fix')) {
        writeFileSync(filename, JSON.stringify(sorted, null, 2) + '\n')
        fixed += 1
      } else {
        report(filename, 'sorted-keys', 'Keys must be sorted alphabetically.')
      }
    }
    catalogs.set(filename, catalog)
  }

  const source = catalogs.get(reference)
  if (source) {
    for (const [filename, catalog] of catalogs) {
      if (filename === reference) continue
      const missing = checkMissingTranslations(source, { [filename]: catalog }, options)
      // Reverse comparison finds extra base/context keys without imposing
      // English plural categories on other locales.
      const extra = checkMissingTranslations(catalog, { [filename]: source }, options)
      const invalid = checkInvalidTranslations(source, { [filename]: catalog }, options)
      for (const key of missing[filename] ?? []) {
        report(filename, 'missing-key', JSON.stringify(key))
      }
      for (const key of extra[filename] ?? []) {
        report(filename, 'extra-key', JSON.stringify(key))
      }
      for (const { key, msg } of invalid[filename] ?? []) {
        report(filename, 'invalid-message', `${JSON.stringify(key)}: ${msg}`)
      }
    }
    if (files.length === 1) {
      console.log('Cross-locale comparisons skipped: only en.json is present.')
    }
  }

  console.log(`Locales: ${files.length} file(s), ${errors} error(s), ${fixed} fixed file(s).`)
  process.exitCode = errors > 0 ? 1 : 0
}

try {
  main()
} catch (error) {
  console.error(error)
  process.exitCode = 2
}
