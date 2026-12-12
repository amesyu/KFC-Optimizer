# KFC Optimizer

メニューを単品ベクトルとして表現し、必要個数を満たす最安の組み合わせをブラウザ内で計算します。RenderやAPIサーバーへの接続は不要です。

## 構成

```text
config/menu_catalog_lunch.json           ランチ用カタログ
config/menu_catalog_dinner.json          ディナー用カタログ
frontend/src/domain/catalog.js           階層カタログ・ベクトル展開・入力制約
frontend/src/application/optimize.js     GLPKモデル生成・最適化
frontend/src/workers/optimizer.worker.js Web Workerの実行境界
frontend/src/catalogStore.js             同梱カタログとlocalStorage
frontend/src/components                  最適化画面とメニュー管理画面
verification/pulp_reference.py           PuLPによる検算用実装
```

最適化本体はGLPK.jsのWebAssembly、PuLPは同一カタログに対する検算用として残しています。

## 起動

```bash
cd frontend
npm install
npm run dev
```

本番ビルド:

```bash
cd frontend
npm run build
npm run preview
```

生成された `frontend/dist` をGitHub Pagesなどの静的ホスティングへ配置できます。

## メニューの選び方

画面右上でランチ（10〜15時）またはディナー（通常価格）を選びます。初回はランチで、次回からは最後の選択を使います。時間による自動切り替えはありません。商品と価格の出典は[カタログの公開手順](docs/catalog-release.md)に記載しています。

カテゴリや商品名で絞り込み、商品カードを押して追加します。注文内容で数量を直接入力できます。スマートフォンでは下部の「注文内容を見る」から開きます。

「最安の組み合わせを計算」で注文するメニューと内訳を表示します。余分な商品を含めたくない場合は「完全一致」をオンにしてください。単品合計はカタログの単品価格を使った参考額です。

計算結果の「注文するメニュー」では、注文する個数と各セットの中身を確認できます。「選んだ商品と比較」では商品ごとの合計数の違いが分かります。「注文内容をコピー」で最安の組み合わせと合計金額をコピーできます。

画像の差し替え方法とファイル名は [商品画像の対応表](docs/menu-images.md) にまとめています。

## 入力上限

単品の種類は最大100、各単品の数量は0〜1000、合計数量は1000までです。ポテトはS（80g）・L（160g）・BOX（400g）から選びます。入力上限は各サイズとも1つを1点として数えます。最安計算ではSを1、Lを2、BOXを5として合計量を比較します。完全一致でも、Sを2つ選んだときに同量のLを1つ提案する場合があります。メニュー定義から生成するベクトル数にも上限を設けています。計算はWeb Workerで行うため、通常の画面操作をブロックしません。

## 管理画面

「管理画面」で「単品」または「セット・パック」を選び、一覧から商品を開いて編集します。販売状態は一覧から切り替えられます。「管理設定」ではプリセット、販売グループ、JSONの入出力を扱えます。変更はこの端末のブラウザに保存されます。操作方法は [管理画面README](docs/admin/README.md) を参照してください。

mainブランチの公開カタログを更新する手順は [カタログ公開手順](docs/catalog-release.md) を参照してください。

## 検算

PuLPを使った基準実装を実行する場合:

```bash
python -m pip install -r verification/requirements.txt
python verification/pulp_reference.py
```
