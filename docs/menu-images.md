# 注文画面の商品画像

内蔵の image_gen で作成したイメージです。公式の商品写真ではありません。下記のプロンプトで生成した画像を商品ごとに切り出し、WebP 形式で `frontend/public/images/menu/` に保存しています。画像の対応は `frontend/src/components/menuItems.js` で設定します。

現在、注文・計算結果・管理画面では商品写真の読み込みを停止しています。再表示するときは [menuItems.js](../frontend/src/components/menuItems.js) の `SHOW_MENU_PHOTOS` を `true` に変更してください。

## 商品画像の差し替え

[商品画像フォルダ](../frontend/public/images/menu/) で、下表のファイルを同名の WebP 画像に置き換えてください。白背景または透過背景で、横と縦の比率が 3 対 2 程度の画像が目安です。画像は縦横比を保って表示します。

ドリンクの S・M・L とコールスローの S・M は、それぞれ同じ画像を参照します。サイズ別に分ける場合や PNG・JPEG を使う場合は、[menuItems.js](../frontend/src/components/menuItems.js) の `products` で該当商品のファイル名を変更してください。未登録の商品は「その他」に表示し、商品名と価格だけを表示します。

| カテゴリ | 単品名 | ファイル名 |
| --- | --- | --- |
| チキン | オリジナルチキン | `chicken.webp` |
| チキン | 骨なしケンタッキー | `boneless.webp` |
| チキン | レモン香るパリパリ旨塩チキン | `lemon.webp` |
| チキン | クリスピー | `tenders.webp` |
| チキン | ナゲット | `nuggets.webp` |
| サイド | ポテトS | `fries-s.webp` |
| サイド | ポテトL | `fries-l.webp` |
| サイド | BOXポテト | `fries-box.webp` |
| サイド | ビスケット | `biscuit.webp` |
| サイド | コールスローS | `coleslaw.webp` |
| サイド | コールスローM | `coleslaw.webp` |
| サイド | チョコパイ | `pie.webp` |
| バーガー | チキンフィレバーガー | `filet.webp` |
| バーガー | チーズチキンフィレバーガー | `cheese.webp` |
| バーガー | ダブルチキンフィレバーガー | `double.webp` |
| バーガー | 和風チキンカツバーガー | `katsu.webp` |
| バーガー | 辛口チキンフィレバーガー | `spicy.webp` |
| バーガー | 竜田バーガー | `tatsuta.webp` |
| ツイスター | てりやきツイスター | `teriyaki.webp` |
| ツイスター | ペッパーマヨツイスター | `pepper.webp` |
| ドリンク | ドリンクS | `cola.webp` |
| ドリンク | ドリンクM | `cola.webp` |
| ドリンク | ドリンクL | `cola.webp` |
| ドリンク | ホットコーヒー | `coffee.webp` |
| ドリンク | リプトンホットティー | `tea.webp` |
| ドリンク | ちゅる～りぃ(ブルーハワイ) | `blue.webp` |
| その他 | キッズグッズ | `kids.webp` |

## 生成時のプロンプト

### チキン・サイド・ドリンク

```text
Use case: product-mockup. Asset type: one landscape rectangular PNG sprite atlas for a Japanese fried chicken restaurant ordering app, landscape ratio 3:2. Ultra-realistic delicious professional fast food menu photography. All images strictly isolated on a pure white #ffffff seamless background, only very subtle short soft contact shadows. No text or letters or logos, no lines, no dividers or borders. Lighting: bright warm commercial studio, golden crunchy texture, sharp focus. Each cell must be equal width and equal height. Exactly one separate product arrangement centered in each cell. Leave white space on every side, each object fills about 76% width OR 80% height of its own cell. Nothing touching, no cut off. No plates or props. View slightly from above and front.
Strict 4 COLUMNS x 4 ROWS equal grid (16 food images total):
Row 1: (1) single mouthwatering golden brown original recipe fried chicken drumstick lying diagonally with the meaty end on the left, (2) one thick boneless piece of crunchy breaded fried chicken filet, (3) single crispy lighter golden fried chicken thigh with a small lemon wedge, (4) two long crunchy chicken tenders stacked.
Row 2: (1) small stack of five golden chicken nuggets, (2) small French fries sticking out from a low white paper sleeve with bold red stripes lying at an angle, (3) large golden French fries upright in red carton with two white vertical stripes, (4) a broad open box of fries in a white low cardboard box with vertical red stripes.
Row 3: (1) Japanese style golden flakey biscuit with hole in center and honey drizzling down, (2) white paper bowl of finely chopped green coleslaw with tiny orange carrot flecks, (3) dark chocolaty deep fried chocolate hand pie broken in half with gooey chocolate showing, (4) two thick golden french fries piles together, no wrapper.
Row 4: (1) cola and ice in white paper soda cup with two vertical red stripes, (2) hot black coffee in a black paper takeaway cup no lid, (3) amber hot tea in white paper cup with teabag tag, (4) bright blue slush soda in clear cup with red straw.
```

### バーガー・ツイスター・キッズグッズ

```text
Use case: product-mockup. Asset type: one landscape rectangular PNG sprite atlas for a Japanese fried chicken restaurant ordering app, landscape ratio 3:2. Ultra-realistic delicious professional fast food menu photography. All images strictly isolated on a pure white #ffffff seamless background, only very subtle short soft contact shadows. No text or letters or logos, no lines, no dividers or borders. Lighting: bright warm commercial studio, golden crunchy texture, sharp focus. Each cell must be equal width and equal height. Exactly one separate product arrangement centered in each cell. Leave white space on every side, each object fills about 76% width OR 80% height of its own cell. Nothing touching, no cut off. No plates or props. View slightly from above and front.
Strict 3 COLUMNS x 3 ROWS equal grid (9 product images total):
Row 1: (1) classic Japanese fried chicken filet burger with fresh lettuce, mayonnaise and shiny sesame brioche bun, (2) similar chicken burger with slice of melting cheddar cheese and fresh green lettuce, (3) double stacked crunchy fried chicken burger with two chicken filets mayonnaise and lettuce sesame bun.
Row 2: (1) Japanese chicken katsu burger, thick glossy brown tonkatsu sauce and shredded cabbage in a bun, (2) spicy crispy fried chicken burger with bright red chili sauce and lettuce, (3) Japanese chicken tatsuta burger, craggy chicken thigh with shredded cabbage on smooth round shiny bun.
Row 3: (1) single teriyaki crispy chicken tortilla wrap with lettuce and brown sauce lying diagonally red paper sleeve on bottom half, (2) single pepper mayo crispy chicken tortilla wrap with shredded lettuce and red tomato salsa on top diagonally with white paper sleeve, (3) small folded carry box with handle for a kid's meal in white with vertical red stripes, yellow star on front.
```
