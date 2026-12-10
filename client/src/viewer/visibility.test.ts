import { expect, test } from 'vitest'
import { showItems } from './visibility'

test('showing one wall of hidden walls hides the other walls one by one', () => {
  const classes = new Set(['IFCWALL', 'IFCDOOR'])
  const items = new Set([9])
  const reopened = showItems([2, 9], classes, items, new Map([['IFCWALL', [1, 2, 3]], ['IFCDOOR', [7]]]))
  expect(reopened).toEqual(['IFCWALL'])
  expect([...classes]).toEqual(['IFCDOOR'])
  expect([...items].sort()).toEqual([1, 3])
})
