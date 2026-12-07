#!/usr/bin/env node
// One-command installer: copies this plugin next to your DSH profile and registers it.
//   npx -y github:Nekomimi21336/dsh-plugin-manager
// Options: --profile <name> (default web)  --home <~/.dsh>  --dir <install folder>  --no-install
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const NAME = 'dsh-advanced-module-plugin-switcher'
const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d }
const home = opt('home', process.env.DSH_HOME || path.join(os.homedir(), '.dsh'))
const profile = opt('profile', 'web')
const dest = path.resolve(opt('dir', path.join(home, 'plugins', NAME)))
const profileDir = path.join(home, 'profiles', profile)
const pkgPath = path.join(profileDir, 'package.json')

if (!fs.existsSync(pkgPath)) {
  console.error(`DSH のプロファイルが見つかりません: ${pkgPath}\n一度 DSH を起動してプロファイルを作ってから、もう一度実行してください（--profile / --home で場所を指定できます）。`)
  process.exit(1)
}

// 1. copy the plugin (never node_modules / tests / git data)
for (const f of ['lib', 'client', 'cordis.patch.yml', 'package.json', 'README.md', 'LICENSE']) {
  const from = path.join(pkgRoot, f)
  if (fs.existsSync(from)) fs.cpSync(from, path.join(dest, f), { recursive: true })
}
console.log(`プラグインを配置: ${dest}`)

// 2. register it in the profile (a backup of package.json is kept)
const raw = fs.readFileSync(pkgPath, 'utf8')
const pkg = JSON.parse(raw)
pkg.dependencies = { ...pkg.dependencies, [NAME]: 'link:' + dest.split(path.sep).join('/') }
pkg.dsh = pkg.dsh || {}
pkg.dsh.profile = pkg.dsh.profile || {}
const bundles = pkg.dsh.profile.bundles || (pkg.dsh.profile.bundles = [])
if (!bundles.includes(NAME)) bundles.push(NAME)
if (JSON.stringify(pkg) !== JSON.stringify(JSON.parse(raw))) {
  fs.writeFileSync(pkgPath + '.bak-' + new Date().toISOString().replace(/\D/g, '').slice(0, 14), raw)
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
  console.log(`プロファイルに登録: ${pkgPath}`)
} else console.log('プロファイルには登録済みです')

// 3. link it
if (!args.includes('--no-install')) {
  const r = spawnSync('pnpm', ['install'], { cwd: profileDir, stdio: 'inherit', shell: true })
  if (r.status !== 0) { console.error('pnpm install に失敗しました。プロファイルのフォルダで手動実行してください: ' + profileDir); process.exit(2) }
}
console.log('完了。DSH を再起動してください。')
