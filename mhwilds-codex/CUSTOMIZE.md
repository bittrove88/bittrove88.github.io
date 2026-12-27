# 3分でできるカスタマイズ＆拡張ガイド（CUSTOMIZE.md）

本サイトは **Zero-Build（ビルド不要）** 構成のため、GitHub の Web UI から JSON や CSS を直接編集してコミットするだけで、そのまま攻略サイトを更新・拡張できます。

## 1. テーマ・色・質感を変える（`css/tokens.css`）
`css/tokens.css` の **Layer 1（編集ゾーン 30変数）** を変更するだけで安全に着せ替えできます。
- ノイズ質感を完全に消してフラットにしたい場合：`--grain-opacity: 0;`
- 角丸をさらにシャープにしたい場合：`--radius-control: 2px;`

## 2. 自分専用の装備・モンスター・クエスト・メモを追加する（`data/custom/my-addon.json`）
公式データファイルを書き換えず、`data/custom/my-addon.json` に追記するのが最も安全です（本体データ更新時のコンフリクトを防ぎます）。

- **新規追加**: `id` に `custom_` プレフィックスを付けて配列に追加します。
- **既存データの一部上書き（パッチ）**: 変更したいフィールドだけ書いて `"_patch": true` を付けます。
  ```json
  { "id": "mon_arkveld", "_patch": true, "tips": "自分のメモを上書き" }
  ```
- **既存データの非表示化**: `{ "id": "対象ID", "_hidden": true }` を入れます。
- **画面から追加したデータをGitへ還元**: 設定画面の「`my-addon.json` を書き出す」でダウンロードしたJSONを `data/custom/my-addon.json` に上書きコミットすると、次回読込時にローカル側の重複を自動検知して整理できます。

## 3. 将来の大型拡張『アセンダンス』や別作品パックを追加する
1. `data/<new-addon-id>/` フォルダ（または単一JSON）を作成
2. `data/registry.json` の `addons` 配列へ `"format": "single-file"` または `"format": "directory"` として1エントリ追加
3. 既存の個人進捗データ（`mhwilds_sw2_guide::state`）を壊さず、設定画面からON/OFF切替できます。

## 4. 外部オープンアイコンを追加する（4ステップ）
MIT / ISC / CC0 ライセンスのSVGアイコン（Lucide / Tabler / Phosphor / 自作）を追加する手順：
1. `viewBox="0 0 24 24"` へ統一し、不要な `width`/`height` を除去（目安 300B以下・SVGO `floatPrecision: 1`）
2. 固定色をすべて `currentColor` に置換
3. `assets/icons.svg` 1ファイルのみに `<symbol id="ic-custom-...">...</symbol>` を追記
4. `CREDITS.md` に出典・ライセンスを1行追記

## 5. 任意のモンスター画像（WebP）を使う
手順は [assets/img/README.md](./assets/img/README.md) を参照してください。ローカル配置専用（`assets/img/custom/`）で、公開リポジトリへの誤pushを防ぐため `.gitignore` で除外設定できます。
