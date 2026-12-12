# カタログの公開手順

| 時間帯 | ファイル | `meal_period` |
| --- | --- | --- |
| ランチ（10〜15時） | [menu_catalog_lunch.json](../config/menu_catalog_lunch.json) | `lunch` |
| ディナー（通常価格） | [menu_catalog_dinner.json](../config/menu_catalog_dinner.json) | `dinner` |

各ファイルは単品、セット、販売グループ、購入条件を含み、単独で読み込めます。共通商品の変更は両方に反映してください。

1. 画面右上で対象の時間帯を選び、管理画面で変更を保存します。
2. 「管理設定」→「データ管理」→「JSONを書き出す」で対応するファイルを保存します。
3. `config/` 内の同名ファイルを置き換えます。価格の参照日が変わった場合は `as_of` も更新します。
4. ルートで `node --test verification/*.test.mjs`、`frontend/` で `npm run build` を実行します。
5. mainへのpushでGitHub Actionsがビルドし、GitHub Pagesに公開します。

公開後は画面右上で「ランチ」か「ディナー」を選ぶと更新版を使えます。編集版とユーザーが保存したプリセットはブラウザごとのlocalStorageに残ります。別の端末に移すにはJSONを書き出してください。

## 2026年12月12日版の根拠

- [店頭メニューPDF（12月2日〜18日）](https://assets.ctfassets.net/cz4py23vd67e/63wp3CFoyyTXMcDQp5LNgU/8a1a5ddac86ae95f42aa20d751cdccaa/b1213c21-9b4c-44e7-8423-0e352555a275.pdf)から通常セット、サイド選択、追加料金、パック購入者向けの価格を採用しました。
- [ケンタランチ](https://www.kfc.co.jp/lp/kfc_burgers_lunch_2026)と[公式メニュー一覧](https://www.kfc.co.jp/menu)のランチ欄を照合し、和風チキンカツバーガーセットも含めました。限定商品とクリスピー半額も一覧に合わせました。
- 期間限定品の構成は[フライングクリスマス](https://japan.kfc.co.jp/news_release/8204)、[ドゥーム バーレル](https://japan.kfc.co.jp/news_release/8197)、[生姜香る温辛チキン](https://japan.kfc.co.jp/news_release/8188)も参照しました。期間終了による自動停止はありません。「販売グループ」で対象のキャンペーンを停止できます。
- このアプリではポテトSを80g、Lを160g、BOXを400gとして比較します。オリジナルチキンの骨なしへの変更は扱いません。通常のポテトS付きセットは＋200円でLに変更でき、ドリンクMは＋50円でL、追加料金なしでコーヒー2種かホットティーに変更できます。
- ナゲットは5ピースで1点、クレイジーディップチキンは4ピースで1点です。ドゥームの付属品はまとめて1点とします。店舗限定品、デリバリー専用商品、クーポンは対象外です。
