# モンスターハンターワイルズ（Nintendo Switch 2版）個人攻略＆装備コレクションサイト 全体設計書（v4 Final）

> **ステータス**: **v4 最終確定版（外部エージェントによるレビュー＆見直し 全3回完了 / 実装Go判定）**
> **対象タイトル**: 『モンスターハンターワイルズ』Nintendo Switch 2版（TU1〜TU4+収録 / 2027年大型拡張『アセンダンス』対応）

---

## 1. コンセプト・設計方針

### 1.1 プロダクトコンセプト
**「Git で管理でき、Switch 2 での狩りの合間に片手でサクッと使える、自分だけのモンハンワイルズ攻略＆装備コレクション帳」**

- **狩猟ループが一気通貫で気持ちよく回る**:
  - `目標装備を選ぶ（今作る / いつか作る）` → `必要素材＆鑑定枠を自動逆算` → `狩るべき大型モンスターと必要部位破壊を把握` → `狩猟中に弱点・肉質・傷口・早見表を参照` → `素材を記録し、揃ったら1タップで生産済（所有済＋素材自動消費＋2択Undo）` を途切れなく繋ぐ。
- **Switch 2 版プレイヤーのリアルな課題解決**:
  - クロスセーブ非対応で新規スタートかつ発売時点から全アプデ（TU1〜TU4+）収録による「序盤のネタバレ＆情報洪水」を、**進行度フィルター（ネタバレ防止）** と **初回10秒ハンターセットアップ** で即解消。
  - 携帯モードの横のスマホ（幅360px〜片手親指操作）／TVモード中のPC・タブレット閲覧の双方で快適なミニマルUI。
- **Git ベースのカスタマイズ性＆将来拡張性**:
  - **Zero-Build 静的サイト**（GitHub Pages対応）＋**細粒度JSON分割**（武器種14分割＋カテゴリ分割、各数百行）で、GitHub Web UI から直接編集しても安全・快適。
  - `basePackId` ＋ `enabledAddons[]` の合成アーキテクチャにより、2027年大型拡張『アセンダンス（マスターランク）』や個人カスタムアドオン（`data/custom/my-addon.json`）を既存進捗を壊さず追加できる。

### 1.2 技術・GitHub Pages 実運用方針
- **技術スタック**: HTML5 + Vanilla CSS + Vanilla JS（ES Modules）。外部ビルドツール・ランタイム依存ゼロ。
- **GitHub Pages サブパス互換＆成果物分離**:
  - すべてのデータ・アセット参照を `new URL('./...', document.baseURI)` / `import.meta.url` の相対解決に統一（ルート相対パス `/` 禁止）。`manifest.json` も `"start_url": "./"` `"scope": "./"`。
  - `pages.yml` は公開対象（`index.html`, `manifest.json`, `assets/`, `css/`, `js/`, `data/`）のみを `_site/` へコピーしてデプロイ（`tests/` や `scripts/` を公開しない）。
- **完全キャッシュバスティング（ソース非汚染）**:
  - `data/registry.json` のみ `fetch(..., { cache: 'no-cache' })` で取得。
  - デプロイ時、`_site/data/registry.json` の `buildVersion` へ短縮コミットSHAを自動注入し、**同時に `_site/index.html` の CSS/JS エントリーURLにも `?v=${buildVersion}` を付与**（データJSONも `?v=${buildVersion}` で取得）。Git上のソースファイルは一切汚さず、デプロイ直後のJS/CSS/JSONキャッシュ不整合を防ぐ。
- **起動時一括並列ロード（シンプル＆バグゼロ）**:
  - データファイルはGit編集性のため細粒度分割しつつ、ブラウザ起動時は **`Promise.all()` で一括並列ロード**する（gzip＋HTTP/2で数十KB、キャッシュ後0ms）。これにより部分ロード起因の孤立ID誤爆・コレクション率分母ズレ・横断検索漏れを原理的に排除する。
- **エラーセーフモード＆`file://` 起動検知**:
  - `index.html` の最小インライン検知で `file://` 直開き時は簡易サーバー起動コマンド（`python3 -m http.server 8000` 等）を案内。
  - 手編集によるJSON構文エラー発生時でも全画面クラッシュさせず、**壊れたファイル名とエラー箇所を表示しつつ、`localStorage` 個人進捗の緊急エクスポートだけは必ず操作可能**にする。
- **データ永続化（オリジン衝突防止）＆ゼロサーバー端末同期**:
  - GitHub Pages 同一オリジン配下の別リポジトリとの衝突を防ぐため、すべての `localStorage` キーに固有プレフィックス **`mhwilds_sw2_guide::`**（例：`mhwilds_sw2_guide::state`, `mhwilds_sw2_guide::backup_v{n}`）を強制する。
  - `setItem` は `try/catch` で保護し、容量上限・プライベートモード時はメモリフォールバック＋警告バナー表示。
  - **JSONファイル Export / Import**（完全復元 or 決定論スマートマージ）に加え、**1タップ同期コード**（`MHWZ1:`＝`CompressionStream` gzip+Base64URL / 未対応環境フォールバック `MHWJ1:` 非圧縮Base64URL、4,000文字超時はファイル書き出し推奨ガイド表示）でスマホ⇔PC間を3秒同期。
  - `store.js` に薄い `SyncProvider` インターフェースを確保し、将来的な GitHub Gist プライベート同期等を非破壊で後付け可能。

---

## 2. 情報設計（IA）と画面構成

グローバルナビゲーションは **4つのメイン画面 + 設定**（スマホ：下部タブバー、PC：左サイドナビ）に絞り、常駐ヘッダーに3つの1タップユーティリティを配置する。

```mermaid
flowchart LR
    TopBar["常駐ヘッダー\n・進行度フィルター(ネタバレ防止)\n・ギルド手帳(焚き火/やられ/安全キャンプ)\n・必要素材ドロワー(不足バッジ)"]
    Hub["ホーム / ハンターハブ\n(初回10秒設定・進行サマリ・完成間近・次モンスター)"]
    Equip["装備コレクション\n(武器/防具αβγ/護石/装飾品/アーティア)"]
    Progress["攻略進捗\n(Ch.1-6・アプデ・必須解放/やり込み・キャンプ)"]
    Monster["モンスター図鑑\n(弱点/肉質/傷口/必要部位破壊/メモ)"]
    Settings["設定・カスタマイズ\n(アドオン管理/同期コード・復元/クイック追加)"]

    TopBar --- Hub
    Hub --> Equip
    Hub --> Progress
    Hub --> Monster
    Hub --> Settings
    Equip <-->|"素材・部位破壊の双方向リンク"| Monster
```

### 2.1 常駐ユーティリティ
1. **進行度フィルター（ネタバレ防止トグル）**:
   - プロフィールの現在ステージ（`ch1`〜`ch6` / `hr_end` / `tu1`〜`tu4`）と連動。
   - **ON（攻略中デフォルト）**:
     - 未到達ステージのモンスター名・弱点・ドロップ詳細をマスク（または非表示）。
     - 素材の `sources` 内に未到達モンスターが含まれる場合も **`？？？（未到達）`** にマスクしてネタバレ漏れを完全防御。
     - 護石はシリーズ全体だけでなく **各Lvごとの `unlockStage`** を判定し、未到達Lvを隠す。
     - **保護例外**: すでに所有済または目標登録済の装備はフィルターONでも非表示にせず操作可能性を維持。
   - **OFF（計画・周回勢向け）**: 全データを制限なく表示。
2. **ギルド手帳クイックシート（1タップ開閉）**:
   - `tips.json` 駆動の軽量シート（お気に入り登録・カスタマイズ可）：
     - **携帯焚き火料理のおすすめ食材コンボ**（攻撃・防御・採取・報酬UP＋マイレシピ登録）
     - **状態異常・属性やられ解除早見表**（裂傷・狂竜症・龍やられ・糸拘束・環境ダメージ）
     - **マップ別 安全キャンプおすすめエリア番号**
3. **必要素材まとめドロワー（どの画面からでも1タップ開閉）**:
   - デフォルトは `今作る（優先）` 目標のみ集計（トグルで `いつか作る` 込みの全目標に切替可）。
   - **2セクション構成**:
     1. **素材で生産（モンスター狩猟・採取）**: 所持数 `+/-` 即更新、必要数達成ハイライト、作成可能になった装備へ **`[作成可能！]` バッジ＋1タップ `[生産済にする]` ボタン**。武器は未所有の前段階強化素材も自動遡及して内訳表示（直接生産可能武器は「直接生産ルートに切替」トグル提供）。
     2. **鑑定・マカ錬金で狙う（装飾品／アーティアパーツ）**: 目標数未達の装飾品を鑑定枠別（`古びた珠・剣` / `古びた珠・鎧` / `マカ錬金指定可`）に整理＋目標アーティア用パーツ・ゴグマ素材を表示。

### 2.2 ホーム / ハンターハブ
- **初回「10秒ハンターセットアップ」インラインカード**（初回のみハブ最上部に表示、モーダルで邪魔せず1タップで収納）：
  - ①現在の進行ステージ（ネタバレ保護連動） ②メイン武器＆サブ武器の2本選択 ③テーマ選択 → **`[狩りを始める]`** で即パーソナライズ完了。
- **ハンターカード**: HR・現在ステージ・メイン武器＆サブ武器（2本持ちアイコン）。
- **進捗サマリ**: ストーリー達成率、装備コレクション率、今作る目標の進捗。
- **完成間近の目標装備**: あと1素材・あと1部位で作れる装備を優先表示。
- **次に狩るべき大型モンスター（自動算出）**:
  - `今作る` 目標の不足素材をドロップする**大型モンスター**を対象に、「重複する目標装備数 × 素材レア度重み」でスコアリングし上位を表示（小型モンスター素材・鉱石等は別欄「採取・小型素材メモ」に分離）。
  - 各カードに目標から逆算した **`[要: 頭破壊 / 尻尾切断]`** バッジを自動付与。

### 2.3 装備コレクション（コア機能）

#### A. 対応カテゴリ（ワイルズ全5カテゴリ）
1. **生産武器（14武器種）**: 武器スキル、スロット、攻撃/会心/属性、最大斬れ味バー、武器種別スペック（`spec`: 砲撃・ビン・旋律・装着ビン・猟虫Lv・主力弾種）。派生強化（`parentId` + `upgradeMaterials`）と直接生産（`craftMaterials`）両対応。
2. **防具（下位 / 上位 α・β・γ）**: 防具スキル、シリーズスキル（2/4部位）、グループスキル（3部位）、スロット、耐性。上位防具所有で「重ね着解放済」表示＋設定で「タイプ1 / タイプ2（デザイン2種）個別管理」オプション切替（デフォルトOFF）。
3. **護石**: シリーズ単位で1行表示し、**所有Lv / 目標Lv** をステッパー操作。差分強化素材を自動集計。
4. **装飾品（武器装飾品 / 防具装飾品）**: 武器用・防具用分離、Lv3複合スキル（複数スキル配列）対応、**所持数 / 目標数** を1タップ `+/-` 管理、鑑定元表示。
5. **アーティア / 巨戟アーティア武器**: ユーザーが **「目標スペック（理想個体）」** と **「所有個体」** を複数登録・比較できるコレクションビュー。キーボード不要の**チップ選択UI**（武器種・レア度/巨戟区分・属性・生産パーツ3枠・復元ボーナス5枠・付与シリーズ/グループスキル）で手元から5秒記録。

#### B. 状態遷移・不変条件・Undoルール
- **目標優先度**: `[★ 今作る]`（集計対象） / `[☆ いつか作る]`（長押しorサブ切替・保留） / `[✓ 所有済]`。
- **目標 → 所有済の自動連動**:
  - 目標中装備を `[✓ 所有済]` にすると、自動で **①所有済追加 ②目標解除 ③必要素材を `ownedQty` から減算（下限0）**。
  - 直後に2アクション付きUndoトーストを表示：`「〇〇を所有済にしました（素材を消費）」` → **`[元に戻す]`** **`[素材は減らさない]`**。
- **武器派生の一括生産ルール**:
  - `craftMode === "upgrade"` で未所有の親武器を経由して生産済にした場合、未所有の先祖〜対象までの強化素材を合算減算し、**通過した先祖武器も自動で `ownedIds`（派生経由作成済）に追加**（Undoで一括復元）。
  - `craftMode === "direct"`（直接生産）の場合は `craftMaterials` のみ減算し親武器は変更しない。
- **重ね着デザイン2種の正本ルール（不変条件）**:
  - `ownedIds` を常に **「1種以上所有」の正本（Source of Truth）** とし、`ownedDesignTypes[id]` は `{ type1: boolean, type2: boolean }` の詳細補足とする。OFF→ON切替時は既存 `ownedIds` を自動的に `{ type1: true, type2: false }` 扱いとし矛盾を排除。

#### C. モバイル最適（幅360px〜）コレクトUI
- **マイ武器種クイックチップ**: 武器種フィルタ最左端に **`[マイ武器種（メイン＋サブ）]`** を固定配置。
- **防具シリーズ 2段コンパクト行（混合装備・360pxスマホ対応）**:
  - **上段**: シリーズ名 ＋ α/β/γバッジ ＋ 発動中/進行中スキルバッジ（例：`シリーズ 2/4`）＋ 展開矢印。
  - **下段**: 6等分グリッド **`[頭][胴][腕][腰][脚][全]`**（各ボタン最小 `44px × 44px`、全体高さ約84〜92px）。
  - 展開せずに1タップで個別部位の所有/目標を切替でき、行タップで詳細（スキル・スロット・素材・α/β比較）を展開。`[全]` ボタンは「未達成部位があれば全ON、全部位ONならUndo付き全OFF」。
- **検索・絞り込み**: 状態、ランク、α/β/γ、スキル種別逆引き（武器/防具/シリーズ/グループ）、キーワード即時検索。

### 2.4 攻略進捗トラッカー
- **フェーズ別アコーディオン**: Ch.1〜3（下位）、Ch.4〜6（上位）、HR解放・歴戦・TU1〜TU4+、**サイドミッション＆機能解放**（`essential: 機能解放` と `optional: やり込み` を明確分離）、**簡易キャンプ**（エリア番号・安全度 `安全/普通/危険`・「発見済 / 設営中」切替）。
- **カスタム進捗タスク**: 画面から独自チェック項目を追加・完了管理。

### 2.5 モンスター図鑑＆狩猟メモ
- **目標連動バナー（双方向ループ）**: 一覧カードおよび詳細上部に **`「このモンスターで狙う素材＆推奨部位破壊」`** バナーを自動表示。
- **狩猟中クイック早見**: 弱点属性（◎/○/△/×）、**部位別物理肉質トップ2（斬/打/弾）**、有効状態異常・アイテム、破壊可能部位、**傷口・弱点露出ポイント（集中弱点攻撃チャンス）**、生息地。
- **ドロップ素材＆関連装備逆引き**: 入手条件（ランク・部位破壊・尻尾剥ぎ取り・調査枠）を表示し関連装備へジャンプ。
- **個人記録＆メモ**: 狩猟数カウンタ、最小/最大金冠、立ち回り自由メモ。

### 2.6 設定・カスタマイズ・データ管理（シンプル＆拡張両立）
- **ベースパック＆アドオン管理**: `basePackId`（`mhwilds-switch2`）に対し、`enabledAddons[]`（例：`my-custom`, 将来 `mhwilds-ascendance`）を独立ON/OFF。既存進捗は維持。
- **カスタマイズ導線の適正分離（過剰GUIを排除）**:
  - **画面UIで作成・編集するもの（Phase 1）**: ①アーティア／巨戟アーティア個体（チップUI）、②カスタム進捗タスク、③モンスター個人メモ＆マイ焚き火料理レシピ、④軽量「クイックカスタム装備追加（武器/防具の基本項目）」＋ `my-addon.json` 書き出し/読み込み＆Git反映済み整理。
  - **複雑なマスター追加・上書き（モンスター/素材/護石/装飾品等）**: GitHub Web UI で `data/custom/my-addon.json` または分割JSONを直接編集する運用（`CUSTOMIZE.md` に3分手順を同梱）を正とし、管理画面肥大化を防ぐ。
- **データ同期・バックアップ＆孤立ID確認**:
  - 1タップ同期コード（`MHWZ1:` / `MHWJ1:`）コピー/貼付、JSONファイル Export / Import（**完全復元** / **決定論スマートマージ**＋実行前自動バックアップ）、孤立IDの確認・整理UI。
- **表示・操作設定**: テーマ（禁足地ダーク / ギルド羊皮紙ライト）、進行度フィルター既定値、重ね着タイプ1/2個別管理ON/OFF。

---

## 3. アーキテクチャ＆ディレクトリ構成

```text
mhwilds-guide/
├── index.html                        # SPAシェル（file://検知・エラーセーフモード含む）
├── manifest.json                     # PWAマニフェスト（start_url: "./", scope: "./"）
├── README.md                         # 使い方・GitHub Pages公開手順
├── CUSTOMIZE.md                      # 3分でできるGitHub Web UIカスタマイズ＆拡張ガイド
├── assets/
│   └── icons/                        # 14武器種・防具部位・属性・状態異常SVGアイコン
├── css/
│   ├── tokens.css                    # デザイントークン（着せ替えカスタマイズ拠点）
│   ├── base.css                      # リセット・タイポグラフィ・tabular-nums
│   ├── layout.css                    # ヘッダー・モバイル下部タブ・PCサイドナビ
│   └── components.css                # 2段防具チップ・ドロワー・早見シート・トースト
├── js/
│   ├── main.js                       # 起動・ビュープラグイン登録・エラーセーフ起動
│   ├── store.js                      # 状態管理（mhwilds_sw2_guide::* + マイグレーション + Undo + SyncProvider口）
│   ├── dataLoader.js                 # Promise.all一括並列読込・3層マージ・エイリアス解決
│   ├── calculator.js                 # 純粋関数（遡及集計・循環ガード・護石差分・推奨モンスター算出）
│   ├── router.js                     # Hashルーター（AbortController自動クリーンアップ）
│   ├── utils/
│   │   ├── dom.js                    # escapeHtml / 安全HTMLテンプレートヘルパー（XSS防御）
│   │   └── syncCodec.js              # MHWZ1:(gzip) / MHWJ1:(非圧縮) 同期コード変換
│   ├── components/                   # 共通UI（FilterBar, MaterialDrawer, QuickTipsSheet, Toast）
│   └── views/                        # 機能ビュー（プラグイン登録方式）
│       ├── hubView.js
│       ├── equipmentView.js
│       ├── progressView.js
│       ├── monsterView.js
│       └── settingsView.js
├── data/
│   ├── registry.json                 # ベースパック・アドオン一覧(format明示) ＋ buildVersion
│   ├── mhwilds-switch2/              # MH Wilds Switch 2版ベースパック
│   │   ├── meta.json                 # ステージ定義(order 1〜11)・フィールド・スキル辞書・idAliases・ファイル索引
│   │   ├── progress.json             # チャプター/アプデ/サイド(essential・optional)/簡易キャンプ
│   │   ├── monsters.json             # モンスター弱点・肉質・傷口・部位・生息地
│   │   ├── materials.json            # 素材マスター（入手条件・部位）
│   │   ├── tips.json                 # ギルド手帳（焚き火・やられ・安全キャンプ）
│   │   └── equipment/                # ★細粒度分割（GitHub Web UI快適編集 × 起動時Promise.all一括ロード）
│   │       ├── weapons/              # 14武器種ごとに分割（great_sword.json ... bow.json）
│   │       ├── armors-low.json       # 下位防具
│   │       ├── armors-high.json      # 上位・アプデ防具（α/β/γ）
│   │       ├── charms.json           # 護石（Lv別unlockStage対応）
│   │       └── decorations.json      # 装飾品（武器/防具・複合スキル）
│   └── custom/
│       └── my-addon.json             # ★同梱スターターテンプレート（自分専用カスタム追記枠）
├── tests/                            # Node標準 node --test 単体テスト（外部依存ゼロ）
│   ├── calculator.test.mjs           # 派生遡及・循環ガード・護石差分・推奨算出テスト
│   └── dataLoader.test.mjs           # 3層マージ・パッチ・エイリアス・孤立ID保護テスト
├── scripts/
│   └── validate-data.mjs             # データ整合性検証スクリプト（Node標準のみ）
└── .github/
    └── workflows/
        └── pages.yml                 # validate-data ＋ node --test ＋ _site/組立て＆buildVersion注入 ＋ Pagesデプロイ
```

### 3.1 3層データマージ＆拡張規約
```text
[Layer 1: Base Pack (Git)]       data/mhwilds-switch2/*
        ↓ IDベース合成（single-file / directory 両対応）
[Layer 2: Add-on Packs (Git)]    enabledAddons[]（例: my-custom, 将来 mhwilds-ascendance）
        ↓ フィールド単位パッチ / 新規追加 / 非表示化
[Layer 3: User Custom Overlay]   localStorage["mhwilds_sw2_guide::state"].packs[basePackId].customData
```

1. **ID衝突防止**: UI上から新規作成したアイテムには自動で `custom_<timestamp36>_<rand>` IDを付与。
2. **フィールド単位の浅いパッチ**: 既存ID修正は `{ "id": "...", "_patch": true, ...changedFields }`、非表示化は `{ "id": "...", "_hidden": true }` とし、Git側の公式更新を握り潰さない。
3. **Git還元＆重複整理**: UIで作成したカスタム装備を `my-addon.json` 形式で書き出してGitへコミット後、次回ロード時に Layer 1/2 に同一IDを検知したら「Git反映済みのローカルカスタムN件を整理」バナーで二重化を解消。
4. **孤立ID保護＆エイリアス解決**: `meta.json` の `idAliases` で旧IDを自動追従。未解決ID（アドオン一時OFF時等）は削除せず保持したまま集計・表示から安全に除外し、設定画面で確認・整理可能。

### 3.2 ビュー・プラグイン契約＆セキュリティ規約
- **ビュー契約**: 各ビューは `{ id, label, icon, order, mount(container, ctx) }` をexport。ルーターが画面遷移時に `ctx.signal`（`AbortController`）を自動 `abort()` し、クリーンアップ関数も実行することで **メモリリークとイベント二重発火を原理的に防止**。
- **XSS防御規約**: `js/utils/dom.js` の `escapeHtml()` / 安全テンプレートタグ経由を徹底し、JSONデータおよびユーザー入力値の無エスケープ `innerHTML` 展開を全面禁止。

### 3.3 品質保証・自動検証（CI）
`pages.yml` でデプロイ前に以下を実行し、合格した場合のみ `_site/` を公開：
1. **`scripts/validate-data.mjs`（6項目必須検証）**: JSON構文＆必須型、ベース＋全アドオン合成後ID重複、全外部キー参照（`skillId`, `materialId`, `monsterId`, `fields`, `unlockStage`, `parentId`, `seriesSkillId`, `groupSkillId`）、武器 `parentId` DAG循環参照検証、護石 `levels` 連番＆防具 `(seriesId, part)` 重複検証、ネタバレ整合性警告。
2. **`node --test tests/*.test.mjs`（外部依存ゼロ単体テスト）**: `calculator.js`（派生遡及・循環ガード・直接生産・護石差分・素材消費Undo・推奨モンスター算出）と `dataLoader.js`（3層マージ・`_patch`/`_hidden`・`idAliases`・孤立ID保護）。

---

## 4. データモデル＆初期データセット収録方針

### 4.1 主要スキーマ（`registry.json` / `meta.json`）

#### `data/registry.json`
```json
{
  "buildVersion": "dev",
  "defaultBasePackId": "mhwilds-switch2",
  "basePacks": [
    {
      "id": "mhwilds-switch2",
      "title": "モンスターハンターワイルズ（Switch 2版）",
      "shortTitle": "ワイルズ Switch2",
      "version": "1.0.0",
      "path": "./data/mhwilds-switch2"
    }
  ],
  "addons": [
    {
      "id": "my-custom",
      "targetBasePackId": "mhwilds-switch2",
      "format": "single-file",
      "title": "マイカスタム拡張",
      "description": "自分専用の追加装備・メモ・クエスト用アドオン枠",
      "defaultEnabled": true,
      "path": "./data/custom/my-addon.json"
    }
  ]
}
```

#### `data/mhwilds-switch2/meta.json`（欠番なし `stages` 定義）
```json
{
  "packId": "mhwilds-switch2",
  "files": {
    "progress": "progress.json",
    "monsters": "monsters.json",
    "materials": "materials.json",
    "tips": "tips.json",
    "armors": ["equipment/armors-low.json", "equipment/armors-high.json"],
    "charms": "equipment/charms.json",
    "decorations": "equipment/decorations.json",
    "weaponsByType": {
      "great_sword": "equipment/weapons/great_sword.json",
      "long_sword": "equipment/weapons/long_sword.json",
      "sword_and_shield": "equipment/weapons/sword_and_shield.json",
      "dual_blades": "equipment/weapons/dual_blades.json",
      "hammer": "equipment/weapons/hammer.json",
      "hunting_horn": "equipment/weapons/hunting_horn.json",
      "lance": "equipment/weapons/lance.json",
      "gunlance": "equipment/weapons/gunlance.json",
      "switch_axe": "equipment/weapons/switch_axe.json",
      "charge_blade": "equipment/weapons/charge_blade.json",
      "insect_glaive": "equipment/weapons/insect_glaive.json",
      "light_bowgun": "equipment/weapons/light_bowgun.json",
      "heavy_bowgun": "equipment/weapons/heavy_bowgun.json",
      "bow": "equipment/weapons/bow.json"
    }
  },
  "idAliases": {},
  "stages": [
    { "id": "ch1", "order": 1, "label": "Ch.1 下位序盤" },
    { "id": "ch2", "order": 2, "label": "Ch.2 下位中盤" },
    { "id": "ch3", "order": 3, "label": "Ch.3 下位終盤" },
    { "id": "ch4", "order": 4, "label": "Ch.4 上位序盤" },
    { "id": "ch5", "order": 5, "label": "Ch.5 上位中盤" },
    { "id": "ch6", "order": 6, "label": "Ch.6 上位終盤" },
    { "id": "hr_end", "order": 7, "label": "HR解放・歴戦" },
    { "id": "tu1", "order": 8, "label": "アプデ第1弾（TU1）" },
    { "id": "tu2", "order": 9, "label": "アプデ第2弾（TU2）" },
    { "id": "tu3", "order": 10, "label": "アプデ第3弾（TU3）" },
    { "id": "tu4", "order": 11, "label": "アプデ第4弾（TU4・巨戟）" }
  ],
  "skills": {}
}
```

*(武器 `upgradeMaterials`/`craftMaterials`/`spec`、防具 `seriesSkillId`/`groupSkillId`、護石Lv別 `unlockStage`、装飾品 `decoType`/`skills[]`/`sourceType`、素材 `sources[]`、モンスター `bestHitzones`/`focusWeakPoints`、およびユーザーデータ `schemaVersion: 3` の詳細構造は v2・v3 の仕様をそのまま採用)*

#### マイグレーション＆決定論スマートマージ仕様
- **逐次マイグレーション**: `saved.schemaVersion < CURRENT` の場合、`mhwilds_sw2_guide::backup_v{old}` へ自動退避してから順次変換。`saved.schemaVersion > CURRENT` のインポートは破損防止のため拒否しサイト更新を案内。
- **インポート2モード（いずれも実行前自動バックアップ）**:
  - **完全復元（上書き）**: インポートファイルの内容で状態を再構築。
  - **決定論スマートマージ（対話ダイアログなし・非破壊）**: 所有/完了/目標＝和集合、素材/装飾品所持数＝最大値、モンスターメモ＝両方が異なり空でない場合は区切り線（`\n---\n`）で連結保持。

### 4.2 v1.0 初期データセット収録ポリシー（品質基準）
「数件のダミー」にも「不確かな数値の捏造」にも陥らない現実的かつ実用的な基準を定める：
- **攻略進捗・キャンプ・ギルド手帳**: Ch.1〜3（下位）、Ch.4〜6（上位）、HR解放・歴戦、TU1〜TU4+、必須機能解放サイド、全5フィールドの安全キャンプ、携帯焚き火料理・やられ対策をひと通り網羅。
- **モンスター図鑑**: 下位〜上位〜アプデの主要大型モンスター一式（弱点属性・物理肉質傾向・破壊可能部位・集中弱点露出・代表素材）を収録。
- **装備コレクション**: 全14武器種に代表派生ライン（序盤〜上位〜エンドゲーム）＋主要防具シリーズ（下位/上位α・β・γ）＋主要護石＋主要装飾品（武器/防具・複合珠）を収録。細かな追加装備は分割JSONおよび `data/custom/my-addon.json` で自分の狩りに合わせて育てていける設計とする。

---

## 5. ビジュアルデザイン＆アクセシビリティ方針

- **カラー＆UI詳細仕様（唯一の正本）**: 10案×20回レビューおよび詳細デザイン設計3回レビューを経て確定した **「禁足地ギルド・コーデックス（Forbidden Field Codex）」** の完全仕様（`css/tokens.css` WCAG/色覚検証済みトークン、60アイコン単一SVGスプライト、任意WebP標本プレート、360px/1280px精密レイアウト）は [ui_design_spec.md](file:///home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/a183fd2e-ecd9-48b5-914b-93ff9107e700/ui_design_spec.md) を唯一の正本（Single Source of Truth）とする。
- **基本原則**: 暖鉱物黒曜（Dark）× 生成り石紙（Light）の無彩色構造（85%以上）＋意味色独占、Webフォント0KB、全タップ要素最小 `44px × 44px`、`tabular-nums`、`aria-pressed` / `aria-expanded` / `aria-live="polite"` 標準装備。

---

## 6. 開発フェーズ（ロードマップ）

- **Phase 1（MVP実装 — シンプルかつ即戦力）**:
  - 静的サイト基盤（相対URL・`_site/`分離キャッシュバスティング・`file://`検知・エラーセーフ・`AbortSignal`ルーター・XSS防御・`mhwilds_sw2_guide::`名前空間）
  - 一括並列3層データローダー＋`calculator.js`＋`validate-data.mjs`（6項目）＋`node --test`＋`pages.yml`
  - 全5ビュー（ハブ＋初回10秒セットアップ、装備コレクション5カテゴリ＋2段防具チップ＋アーティアチップUI、攻略進捗、モンスター図鑑、設定＋1タップ同期コード＋決定論スマートマージ＋軽量クイックカスタム装備追加）＋ギルド手帳早見シート＋進行度フィルター
  - Switch 2版初期攻略データセット（4.2収録ポリシー準拠）＋ `data/custom/my-addon.json` ＋ `CUSTOMIZE.md`
- **Phase 2（ビルド深化）**:
  - マイセットビルダー（メイン/サブ2本持ち＋防具5部位＋護石＋装飾品＋シリーズ/グループスキル自動発動計算）、武器派生ツリービジュアルビュー
- **Phase 3（拡張・外部同期）**:
  - 2027年大型拡張『アセンダンス』公式追加アドオン（`format: "directory"`）、GitHub Gistプライベート同期（`SyncProvider` 実装）、Service Workerによる完全オフライン対応

---

## 7. 外部エージェントによるレビュー＆見直し履歴（全3回）

| 回数 | 版 | 重点レビュー観点 | 主な見直し・反映内容 |
| :--- | :--- | :--- | :--- |
| **第1回** | v1 → v2 | モンハンワイルズ攻略実用性・UX・装備コレクト・狩猟ループ | 所有済化時の素材自動消費＋2択Undo、武器派生遡及＆直接生産切替、護石Lv差分、装飾品目標数＆鑑定/マカ錬金2セクション分離、進行度ネタバレフィルター、目標2段階優先度＆重ね着管理、図鑑⇔素材の双方向部位破壊バナー、アーティア5枠チップUI、ギルド手帳早見シート、大型モンスター優先算出。 |
| **第2回** | v2 → v3 | カスタマイズ性・拡張性・Git静的サイト運用・整合性 | 装備JSONの武器種14分割＆カテゴリ分割、`basePackId`＋`enabledAddons[]` 3層パッチマージ（`_patch`/`_hidden`/Git還元整理）、GitHub Pages相対URL＆キャッシュバスティング＆`file://`検知＆エラーセーフモード、`idAliases`＋孤立ID保護＋マイグレーション、派生先祖自動所有＆`ownedIds`正本＆護石Lv/素材ソースのネタバレ完全防御、`validate-data.mjs`6項目＋`node --test`、`AbortSignal`契約＆XSS防御、幅360px 2段防具チップ、同期コード＆`CUSTOMIZE.md`同梱。 |
| **第3回（最終）** | v3 → v4 | シンプルさ監査・MVPスコープ最適化・実装直前の地雷除去 | 武器種オンデマンド読込を廃止し**起動時 `Promise.all()` 一括並列ロード**へシンプル化（孤立ID誤爆・分母ズレ・横断検索漏れを根絶）、Phase 1の過剰な8エンティティGUI編集＆対話マージを削ぎ落とし**軽量UI＋決定論スマートマージ**に整理、`pages.yml`の`_site/`分離＆CSS/JSキャッシュバスティング、`stages`連番補完（`tu1〜tu4`）、`mhwilds_sw2_guide::` キー衝突防止＋アドオン`format`明示、同期コードの`MHWZ1:`/`MHWJ1:`フォールバック、初回「10秒ハンターセットアップ」カード、v1.0初期データ収録ポリシー策定。 |
