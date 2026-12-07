import test from 'node:test'
import assert from 'node:assert/strict'
import { name, apply } from '../lib/index.js'

test('host entry names the package and registers nothing', () => {
  assert.equal(name, 'dsh-advanced-module-plugin-switcher')
  assert.equal(apply(), undefined)
})
