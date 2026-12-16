import dayjs from 'dayjs'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

// Calendar days between a time and today.
function daysAgo(at: dayjs.Dayjs) {
  return dayjs().startOf('day').diff(at.startOf('day'), 'day')
}

/**
 * Labels for when a transaction or a Lightning record happened, relative to
 * today, in the active language. Times are Unix milliseconds: a wallet block
 * time (seconds) is multiplied by 1000.
 */
export function useActivityDates() {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language
  // Hermes implements `Intl.DateTimeFormat.prototype.format` on iOS and Android
  // alike; `formatToParts` is not relied on. A month formatted alone takes its
  // standalone (nominative) form, as section titles need.
  const formats = useMemo(
    () => ({
      month: new Intl.DateTimeFormat(language, { month: 'long' }),
      monthYear: new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }),
      monthDay: new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric' }),
      monthDayYear: new Intl.DateTimeFormat(language, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    }),
    [language],
  )

  /** The section a confirmed transaction is listed under. */
  const day = (ms: number) => {
    const at = dayjs(ms)
    const days = daysAgo(at)

    if (days <= 0) return t('Today')
    if (days === 1) return t('Yesterday')
    if (days < 7) return t('Last week')

    const format = at.year() === dayjs().year() ? formats.month : formats.monthYear

    return format.format(at.toDate())
  }

  /** When a confirmed transaction happened, as shown in its row. */
  const time = (ms: number) => {
    const at = dayjs(ms)
    const days = daysAgo(at)
    const clock = at.format('HH:mm')

    if (days <= 0) return t('Today at {{time}}', { time: clock })
    if (days === 1) return t('Yesterday at {{time}}', { time: clock })

    const format = at.year() === dayjs().year() ? formats.monthDay : formats.monthDayYear

    return t('{{date}} at {{time}}', { date: format.format(at.toDate()), time: clock })
  }

  /** The full date of a transaction or a Lightning record (created, paid, expires), as shown in its details. */
  const date = (ms: number) => {
    const at = dayjs(ms)

    return `${formats.monthDayYear.format(at.toDate())} ${at.format('HH:mm')}`
  }

  return { day, time, date }
}
