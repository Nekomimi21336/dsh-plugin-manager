/**
 * Host half of dsh-advanced-module-plugin-switcher. Everything runs in the browser (client/client.js),
 * which talks to the Host through the shipped plugin manager; this entry only gives the Loader a package.
 */
export const name = 'dsh-advanced-module-plugin-switcher'

/** No Host-side registrations. */
export function apply() {}
