import { randomInt } from 'node:crypto'

/** Passwords handed to applicants: long and random, without characters that look alike. */

const CHARACTER_SETS = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnopqrstuvwxyz', '23456789', '!@#$%^&*_-+=?']
const LENGTH = 16

const pick = (characters: string) => characters[randomInt(characters.length)]!

/** At least one character of every set, in random order. */
export function generateApplicantPassword(): string {
  const all = CHARACTER_SETS.join('')
  const characters = CHARACTER_SETS.map(pick)
  while (characters.length < LENGTH) characters.push(pick(all))
  for (let index = characters.length - 1; index > 0; index--) {
    const other = randomInt(index + 1)
    ;[characters[index], characters[other]] = [characters[other]!, characters[index]!]
  }
  return characters.join('')
}
