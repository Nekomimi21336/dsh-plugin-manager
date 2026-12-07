# dsh-advanced-module-plugin-switcher

チャット欄の上に「**N個のプラグインが有効**」と表示し、押すと小さなポップアップでプラグインを一覧表示。スイッチで即座に有効/無効を切り替えられます。

- 一覧は有効なものが上、検索ボックスで絞り込み、⚙ でプラグインページへ。
- 切り替えは「プラグイン」ページと同じ `remote.pluginManager.setBundleEnabled` を使います（再起動が必要なものは注記が出ます）。
- 設定（プラグインページの当プラグイン設定）: 表示のオン/オフ、チャット欄の上/下のステータス行、公式プラグインを一覧から隠す。
- クライアントのみ。ホスト側の登録はありません。

## 導入（1コマンド）

DSH を一度起動してプロファイルを作った後、別PCで次を実行します（Node.js と pnpm が必要）。

```
npx -y github:Nekomimi21336/dsh-plugin-manager
```

`~/.dsh/plugins/` にプラグインを置き、プロファイル(`~/.dsh/profiles/web/package.json`)に登録して `pnpm install` します。
`package.json` は `.bak-日時` として退避します。実行後に DSH を再起動してください。

オプション: `--profile <名前>`（既定 web）、`--home <~/.dsh の場所>`、`--dir <配置先>`、`--no-install`。

手動で入れる場合は、このフォルダを置き、プロファイルの `package.json` に `link:` 依存と `dsh.profile.bundles` の項目を追加して `pnpm install` します。

認証情報や設定は含みません（プラグイン本体のみ）。
