import { customType } from 'drizzle-orm/mysql-core'

/**
 * Column types the database needs beyond Drizzle's built-ins.
 *
 * Times: the Laravel backend stores every DATETIME and TIMESTAMP as Taipei
 * wall-clock time (session time zone +08:00, see client.ts). Drizzle's own
 * timestamp()/datetime() read and write those values as UTC, which would
 * shift every time by 8 hours, so time columns use the types below.
 */

const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000

/** 'YYYY-MM-DD HH:MM:SS' in Taipei time -> Date. */
export function fromTaipeiDateTime(value: string): Date {
  return new Date(`${value.replace(' ', 'T')}+08:00`)
}

/** Date -> 'YYYY-MM-DD HH:MM:SS' in Taipei time. Taiwan has no daylight saving time, so the offset is fixed. */
export function toTaipeiDateTime(date: Date): string {
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid Date')
  return new Date(date.getTime() + TAIPEI_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ')
}

/** Date -> ISO 8601 in Taipei time, as Laravel's toIso8601String(): 2026-12-24T17:06:48+08:00. */
export function toTaipeiIsoString(date: Date): string {
  return `${toTaipeiDateTime(date).replace(' ', 'T')}+08:00`
}

/** TIMESTAMP column holding Taipei time. */
export const taipeiTimestamp = customType<{ data: Date; driverData: string }>({
  dataType: () => 'timestamp',
  toDriver: toTaipeiDateTime,
  fromDriver: fromTaipeiDateTime,
})

/** DATETIME column holding Taipei time. */
export const taipeiDatetime = customType<{ data: Date; driverData: string }>({
  dataType: () => 'datetime',
  toDriver: toTaipeiDateTime,
  fromDriver: fromTaipeiDateTime,
})

/**
 * JSON column (MariaDB: LONGTEXT with a json_valid() check). Pass the stored
 * shape as the type argument.
 *
 * Needs the connection's jsonStrings option (client.ts sets it), so the value
 * always arrives as JSON text and is parsed exactly once, like Laravel's
 * json_decode. If the driver had parsed it already, a stored JSON string
 * could not be told apart from JSON text, so that is refused.
 */
export function json<TData = unknown>(name: string) {
  return customType<{ data: TData; driverData: string }>({
    dataType: () => 'json',
    toDriver: (value) => JSON.stringify(value),
    fromDriver: (value) => {
      if (typeof value !== 'string') {
        throw new TypeError(`JSON column ${name} arrived already parsed: create the mysql2 pool with jsonStrings: true`)
      }
      return JSON.parse(value) as TData
    },
  })(name)
}
