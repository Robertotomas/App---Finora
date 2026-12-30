import { describe, expect, it } from 'vitest'
import { ReminderRepeat, reminderOccursOn } from './reminder'

const { Never, Monthly, Annual } = ReminderRepeat

// Espelho de CalendarReminderTests.cs
describe('reminderOccursOn', () => {
  it.each([
    ['2027-01-31', Never, '2027-01-31', true],
    ['2027-01-31', Never, '2027-02-28', false],
    ['2027-01-31', Monthly, '2026-12-31', false],
    ['2027-01-31', Monthly, '2027-02-28', true],
    ['2027-01-31', Monthly, '2027-04-30', true],
    ['2027-01-31', Monthly, '2027-03-30', false],
    ['2027-01-15', Monthly, '2027-02-15', true],
    ['2028-02-29', Annual, '2029-02-28', true],
    ['2028-02-29', Annual, '2032-02-28', false],
    ['2028-02-29', Annual, '2032-02-29', true],
    ['2027-05-10', Annual, '2028-06-10', false],
  ])('%s (%s) em %s → %s', (date, repeat, day, expected) => {
    expect(reminderOccursOn({ date, repeat }, day)).toBe(expected)
  })
})
