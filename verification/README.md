# PuLP検算ツール

本番の最適化はフロントエンドのGLPK.js（WebAssembly）が担当します。PuLPは同じカタログと制約で結果を比較するための基準実装として残しています。メニュー属性と属性による購入条件も検算します。

```bash
python -m pip install -r verification/requirements.txt
python verification/pulp_reference.py
```

## テスト

```bash
node --test verification/
```

`pulp-compare.test.mjs` は GLPK.js と PuLP の結果を比較します。標準カタログの注文に加え、注文上限・換算先・数量の独自設定も比較します。`python3` で `pulp` を読み込めない環境ではスキップします。別の Python を使う場合は `PYTHON=/path/to/python` を指定してください。

`python verification/pulp_reference.py --stdin` は `[{catalog, target, exact}]` 形式の JSON を標準入力から受け取り、各ケースの結果を JSON で出力します。
