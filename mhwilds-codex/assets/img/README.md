# 任意サムネイル画像（標本プレート）の運用ガイド

本サイトは **画像0枚（0KB）** でも種族紋章SVGフォールバックによって美しく完結するよう設計されています。
ローカル環境で自分の Nintendo Switch 2 スクリーンショット等を標本プレート（`56×56px`）に表示したい場合は、以下の規約に従ってください。

## 推奨規格（軽量＆CLS=0）
- **配置先**: `assets/img/custom/`（`.gitignore` によりパブリックGitリポジトリへの誤pushを防止）
- **形式・サイズ**: 正方形 `240×240px` 以下・WebP（`q=75〜80`）・**1枚 15KB 以下**
- **外部ホットリンク禁止**: 外部Wiki等のURL直リンクは使用しないでください。

## 30秒変換レシピ
### コマンドライン（`cwebp`）
```bash
cwebp -resize 240 240 -q 78 input.png -o assets/img/custom/mon_arkveld.webp
```
### ブラウザツール（Squoosh）
1. https://squoosh.app/ を開いて画像をドロップ
2. Resize を `240 × 240`（正方形トリミング後）、圧縮形式を `WebP`・Quality `78` にして保存
3. `data/custom/my-addon.json` で `{ "id": "mon_arkveld", "_patch": true, "image": "assets/img/custom/mon_arkveld.webp" }` のように指定

> **権利に関する注意**: 撮影したゲーム画面等の公開・再配布を行う場合は、カプコン社の動画・静止画利用ガイドラインを必ずご確認ください。
