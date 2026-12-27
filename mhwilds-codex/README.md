# 禁足地ギルド・コーデックス（Forbidden Field Codex）

『モンスターハンターワイルズ（Nintendo Switch 2版）』向けの、**Zero-Build・超軽量・Gitカスタマイズ可能な個人攻略＆装備コレクション帳**です。

## 主な機能
- **装備コレクション（全5カテゴリ）**: 生産武器（14武器種・派生遡及/直接生産）、防具（下位・上位 α/β/γ・重ね着タイプ1/2）、護石（Lv差分管理）、装飾品（武器/防具分離・複合スキル）、アーティア／巨戟アーティア（5枠チップ入力・目標比較）
- **狩猟ループ完結**: 目標登録（`★今作る` / `☆いつか作る`）→ 必要素材＆鑑定枠の自動集計 → 推奨大型モンスター＆`[要: 頭破壊 / 尻尾切断]` 自動表示 → 作成可能装備を1タップ生産済（素材自動消費＋2択Undo）
- **進行度フィルター（ネタバレ防止）**: Switch 2版の全アプデ収録による序盤ネタバレを防止（護石Lv別・素材入手元までマスク）
- **モンスター図鑑＆ギルド手帳**: 弱点・物理肉質（メイン武器系統強調）・傷口露出・その場ドロップ記録・携帯焚き火料理・やられ対策・安全キャンプ早見
- **ゼロサーバー端末同期**: `localStorage` 永続化＋1タップ同期コード（`MHWZ1:`/`MHWJ1:`）＋決定論スマートマージ対応JSONインポート/エクスポート

## ローカル起動方法
ビルドツール不要です。ES Modules を使用しているため、簡易HTTPサーバーで起動してください：

```bash
cd mhwilds-codex
python3 -m http.server 8000
# ブラウザで http://localhost:8000/ を開く
```

## 検証・自動テスト（Node.js 22+・外部依存ゼロ）
```bash
node scripts/validate-data.mjs
node --test tests/*.test.mjs
```

## カスタマイズ＆設計資料
- 3分カスタマイズ手順：[CUSTOMIZE.md](./CUSTOMIZE.md)
- ライセンス・権利表記：[CREDITS.md](./CREDITS.md)
- 設計ドキュメント：[docs/design_plan.md](./docs/design_plan.md) / [docs/design_concepts.md](./docs/design_concepts.md) / [docs/ui_design_spec.md](./docs/ui_design_spec.md)
