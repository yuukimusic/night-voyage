# Night Voyage

1日1回サイコロを振って、日本から世界197か国を旅するすごろくゲーム。国名・国旗・国の形・位置・首都を覚えるのが目的です。スマホの縦画面向けで、オフラインでも遊べます。

## ブランチ

- `develop`：開発用。Claude のアーティファクト版と同じ内容
- `main`：本番。GitHub Pages で公開している版。develop の内容を確認してからマージする

## ファイル

- `index.html`：ゲーム本体（地図と国のデータを埋め込んだ1ファイル）
- `sw.js`：オフライン用。更新すると「新しいバージョンがあります」と出る。更新のたびに `CACHE` と index.html の `VER` をそろえて上げる
- `manifest.webmanifest`、`icons/`：ホーム画面に追加したときの名前とアイコン
- `src/game.html`：ゲームのコード（データを埋め込む前）
- `src/assemble.js`：`node src/assemble.js` で `src/game.html` に `src/data/data.json` を埋め込み、`index.html` を作る
- `src/data/`：地図データを作るスクリプト（`geo.js` → `merge.js`）と、国の日本語データ（`ja1〜4.txt`）、首都の座標（`capitals.json`）

地図データは Natural Earth（world-atlas）と world-countries を元にしています。
