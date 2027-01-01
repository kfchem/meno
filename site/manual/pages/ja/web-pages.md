# 自分のWebページにMenoを置く

`<meno-workspace>`は、MenoのキャンバスをWebページの1つの要素として表示し、構造式、3D構造、ワークスペース全体の閲覧、回転、計測と、ページの作成者が許可した場合の編集を可能にします。研究室のサイト、補足資料のページ、講義ノートなどの自分のWebページに、この要素を置く方法を説明します。

## 表示のされ方 {#looks}

Webページには、Menoのキャンバス（ワークスペースの作業領域）だけが表示されます。ウィンドウの枠、ツールバー、タブ、アイコンはありません。構造式は、文章の中に置いた画像のように表示されます。ポインターを合わせるだけで操作でき、構造式の移動、拡大・縮小、選択、コピーや、3D構造の回転、計測ができます。閲覧する人は、何もインストールする必要がありません。

![文章の中に構造式、3D構造、反応スキームを置いたWebページ](page.webp)

[Meno in a web page](https://kfchem.github.io/meno/embed/)（英語）では、実際に動く5つの例を、それぞれの記述とともに確認できます。

## 最小限の記述 {#least}

必要なファイルは、パッケージ`@kfchem/meno`に入っています。`npm install @kfchem/meno`でインストールすると、パッケージのフォルダーは`node_modules/@kfchem/meno`にあります。このフォルダーを`meno`という名前にして、自分のサイトの、Webページと同じ場所に置きます。次に、スクリプトと要素を1つずつ書きます。

```html
<!doctype html>
<meta charset="utf-8">
<title>Aspirin</title>
<script type="module" src="{{script}}"></script>

<p>Aspirin is the acetate of salicylic acid.</p>
<meno-workspace smiles="CC(=O)Oc1ccccc1C(=O)O"></meno-workspace>
```

スクリプトは、構造式がいくつあっても、1つのページに1回だけ書きます。以下の例では省略します。ページは、サイトで公開するときと同じように、サーバーを通して開いてください。ファイルをダブルクリックして開いたページでは、ブラウザーがこのスクリプトを読み込みません。

MenoのライセンスはApache License 2.0です。パッケージに含まれるすべてのソフトウェアとフォントのライセンスは、パッケージのフォルダーに入っています。コピーするときは、ライセンスのファイルも残してください。

### ビルドするサイトで使う {#built}

ビルドして作るサイトでは、パッケージをサイトのプロジェクトにインストールします。

```sh
npm install @kfchem/meno
```

次に、サイトのスクリプトで読み込みます。

```js
import "@kfchem/meno";
```

このスクリプトを読み込むすべてのページに、`<meno-workspace>`を書けます。TypeScriptの型定義は、パッケージに入っています。

- `new URL("…", import.meta.url)`と書かれたアドレスを処理できるビルドが必要です。フォントと、時間のかかる処理を行うワーカーが、別々のファイルになっているためです。
- ビルドしたファイルは、Webページと同じサイトに置きます。ブラウザーは、別のサイトにあるワーカーを起動しません。

どちらかを満たせない場合は、上の方法で、パッケージのフォルダーをそのまま使ってください。

### ファイルを別のサイトに置く {#elsewhere}

パッケージのフォルダーは、Webページとは別のサイトにも置けます。ただし、そのサイトが、ほかのサイトからのファイルの読み込みを許可している必要があります。この場合は、`src`に、`meno-workspace.js`のアドレス全体を、バージョンを含めて書きます。ほかのファイルは、このアドレスを基準にして読み込まれます。コンテンツセキュリティポリシー（CSP）に必要な指定は、[サイトに厳しい制限がある場合](#rules)で説明します。

## 表示する内容 {#given}

`smiles`にSMILESを書くと、Menoで描いたときと同じ構造式が表示されます。ファイルから読み込んだ構造式では、原子の位置は変わりません。

MOLファイルやRXNファイルの内容は、ページに直接書けます。

```html
<meno-workspace label="Ethanol">
  <script type="text/plain">
ethanol
  drawn by hand

  3  2  0  0  0  0  0  0  0  0999 V2000
    0.0000    0.0000    0.0000 C   0  0
    1.2990    0.7500    0.0000 C   0  0
    2.5981    0.0000    0.0000 O   0  0
  1  2  1  0
  2  3  1  0
M  END
</script>
</meno-workspace>
```

サイトに置いたファイルのアドレスを、`src`に書くこともできます。Menoで保存したワークスペース（`.meno`）も、この方法で表示します。スキーム、テキスト、表、画像、3D構造、スライドがそのまま表示されます。

```html
<meno-workspace src="scheme.meno" style="width: 100%; height: 360px"></meno-workspace>
```

- `src`で指定できるのは、MOL、SD、RXN、XYZ、PDBファイルと`.meno`ファイルです。複数の分子を含むSDファイルでは、Menoと同じように分子を順に表示できます。
- Menoが取得するのは、指定したファイルとMeno自身のファイルだけです。ほかのサイトにあるファイルは、そのサイトが外部からの読み込みを許可している場合にだけ表示されます。
- `label`には、スクリーンリーダーで読み上げる名前を書きます。省略すると、分子式が読み上げられます。
- 読み取れない内容は表示されません。右上に小さな印が表示され、ポインターを合わせると理由を確認できます。

## 閲覧と編集 {#edit}

初期設定では閲覧専用で、置いた内容は変わりません。閲覧する人は、次の操作ができます。

- ドラッグして構造式を移動します。クリックしてからホイールを回すと、拡大・縮小します。クリックするまでは、ホイールを回すとWebページがスクロールします。指で操作するときも、タップするまではWebページがスクロールします。
- 選択して、⌘CまたはCtrl+Cでコピーします。貼り付け先がテキストならSMILES、文書なら画像、Menoなら構造式になります。何も選択していないときは、全体がコピーされます。
- 3D構造を回転します。原子を選択すると、距離、角度、ねじれ角を計測できます。
- テキストや表を右側のパネルで読みます。右クリックメニューの「Present」を選ぶと、スライドを順に表示できます。
- Webページのほかの場所をクリックするか、Escapeを押すと、キー操作がWebページに戻ります。

`edit="on"`と書くと、Menoと同じポインター操作、キー、メニューで編集できます（[構造式を描く](drawing)）。

```html
<meno-workspace edit="on" smiles="COc1cc(C=O)ccc1O"></meno-workspace>
```

- 編集しても、Webページとサイト上のファイルは変わりません。描いた内容は、保存するか、Webページ側で受け取らないかぎり、ページを離れると失われます（[フォームの入力欄として使う](#form)、[自分のボタンを付ける](#buttons)）。
- ⌘SまたはCtrl+Sを押すと、閲覧している人のコンピューターに`.meno`ファイルが保存されます。⌘OまたはCtrl+Oを押すか、ファイルを要素の上にドロップすると、ファイルが開きます。
- `smiles`と`src`を省略すると、何もないキャンバスから始まります。

![編集できる要素。環の原子に結合を1本付け加えたところ](edited.webp)

## 背景と大きさ {#look}

背景は白です。`ground="transparent"`と書くと、Webページの背景色の上に構造式が直接表示されます。ほかの色は変わりません。黒い結合は黒のままなので、明るい背景色を選んでください。

```html
<div style="background: #dcefe9; padding: 24px">
  <meno-workspace ground="transparent" smiles="CN1C=NC2=C1C(=O)N(C)C(=O)N2C"></meno-workspace>
</div>
```

- 構造式は学術誌と同じ大きさで表示され、ページ内のすべての構造式で結合の長さがそろいます。`zoom="1.5"`と書くと1.5倍、`zoom="fit"`と書くと枠に合わせた大きさになります。
- 枠の大きさは、構造式と同じです。変更するときは、ページのほかの部分と同じように`style`で指定します。編集できる要素は、240×180ピクセルより小さくなりません。
- `drawing-style`に`acs1996`、`rsc`、`wiley`、`nature`のいずれかを書くと、SMILESやファイルの構造式が、Menoのそのスタイルで表示されます。
- ページを印刷すると、構造式は本文と同じ細かさで印刷されます。3D構造と編集中の構造式は、画面に最後に表示された状態で印刷されます。まだスクロールして表示していない3D構造は空白になるため、印刷の前にページを最後までスクロールしてください。

## 3D構造 {#molecules}

原子の空間座標を含むファイルは、3Dで表示されます。`turning="on"`と書くと、分子が20秒で1周する速さで自動的に回転します。閲覧する人が要素を押すか、要素の上でホイールやキーを使うと、回転は止まります。システムの設定で画面の動きを減らしている人には、回転を表示しません。

```html
<meno-workspace src="adamantane.sdf" turning="on" style="width: 320px; height: 260px"></meno-workspace>
```

`edit="on"`と書くと、距離、角度、ねじれ角を変更することもできます（[3D構造](3d)）。

## フォームの入力欄として使う {#form}

`name`を書くと、要素はフォームの入力欄になります。描いた構造式は、SMILESとして送信されます。`form-value="molfile"`と書くと、MOLファイルの形式で送信されます。

```html
<form action="/answers" method="post">
  <p>Draw the product of the reaction of benzaldehyde with methylmagnesium bromide, after work-up.</p>
  <meno-workspace edit="on" name="product" style="width: 420px; height: 260px"></meno-workspace>
  <p><button>Send</button> <button type="reset">Begin again</button></p>
</form>
```

何も描かれていないときは、空の値が送信されます。要素または外側の`fieldset`に`disabled`を書くと、閲覧専用になります。

## 自分のボタンを付ける {#buttons}

ファイルを開くボタンと保存するボタンは、要素には表示されません。スマートフォンではキーも使えないため、必要に応じてWebページ側にボタンを付けます。

```html
<p>
  <button onclick="drawing.open()">Open</button>
  <button onclick="drawing.save()">Save</button>
  <button onclick="drawing.undo()">Undo</button>
  <button onclick="drawing.cleanUp()">Clean up</button>
</p>
<meno-workspace id="drawing" edit="on" smiles="CC(=O)Nc1ccc(O)cc1"></meno-workspace>
```

描いた内容をWebページで使うには、`change`イベントを受け取ります。`change`は、編集操作のたびに発生します。

```html
<meno-workspace id="shown" edit="on" smiles="c1ccccc1"></meno-workspace>
<p>SMILES: <output id="smiles"></output></p>
<script>
  const say = async () => {
    smiles.textContent = await shown.get("smiles");
  };
  shown.addEventListener("ready", say);
  shown.addEventListener("change", say);
</script>
```

- `get`に`"smiles"`、`"molfile"`、`"sdf"`、`"rxn"`を指定すると構造が、`"svg"`を指定すると画像が得られます。戻り値はPromiseです。その形式で表せない場合は、理由とともに拒否されます。たとえば、3D構造は`"sdf"`でだけ得られます。
- スクリプトで`smiles`と`molfile`を読み取ると、その時点で描かれている構造が、Promiseを使わずに得られます。閲覧する人がまだ要素を操作していない場合と、その形式で表せない場合は、`null`になります。
- スクリプトで`value`にSMILESまたはファイルの内容を設定すると、表示がその内容に変わります。読み取った場合に得られるのは設定した内容で、その後に描かれた内容ではありません。

## 使わない機能を省く {#parts}

要素では、ブラウザーで動作するMenoの機能をすべて使えます。`parts`に使う機能を書くと、ほかの機能はメニューからもキーからも使えなくなります。

```html
<meno-workspace edit="on" parts="drawing" smiles="OC(=O)c1ccccc1O"></meno-workspace>
```

- `drawing`は常に含まれ、構造式、矢印、文字、記号を扱います。ほかに`molecules`、`pictures`、`files`、`texts`、`slides`、`steps`、`results`があります。複数を指定するときは、スペースで区切ります。
- `parts="picture"`と書くと、画像だけになります。できる操作は全体のコピーだけで、ページの読み込みが軽くなります。多数の構造式を並べる一覧に向いています。

## 用意した画像を先に表示する {#beforehand}

3D構造は、表示されるまでに少し時間がかかります。要素の中に`img`を書くと、用意した画像を先に表示できます。画像は、閲覧する人がポインターを合わせるまで表示されます。

```html
<meno-workspace src="adamantane.sdf" label="Adamantane" style="width: 320px; height: 260px">
  <img src="adamantane.webp" alt="Adamantane" width="320" height="260">
</meno-workspace>
```

Menoで書き出したSVGも、同じように要素の中に書けます。SVGはスクリプトが動作する前から表示され、スクリプトを無効にした環境でも表示されます。`smiles`または`src`に構造も書いておくと、閲覧する人が操作できます。

## サイトに厳しい制限がある場合 {#rules}

Menoの動作に`unsafe-eval`は必要ありません。また、閲覧する人のブラウザーには何も保存されません。サイトがコンテンツセキュリティポリシー（CSP）を送信していて、Menoのファイルが同じサイトにある場合は、次のポリシーで動作します。

```policy
default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'
```

- `'unsafe-inline'`は、このページの例のように、要素の大きさを`style`で指定する場合に必要です。サイトのスタイルシートで大きさを指定する場合は、省略できます。
- Menoのファイルは、できるだけ自分のサイトに置いてください。ほかのサイトに置く場合は、ファイルを`Access-Control-Allow-Origin`ヘッダー付きで送信し、ポリシーの`script-src`、`font-src`、`connect-src`にそのサイトを加えます。
- 大きな構造式の配置は、ページとは別に動くワーカーで計算されます。ポリシーでワーカーが禁止されている場合はページ内で計算され、同じ構造式が表示されます。
- ポリシーに`require-trusted-types-for 'script'`を含むページでは、構造は表示されません。要素の右上に小さな印が表示され、ポインターを合わせると、ブラウザーが示す理由を確認できます。
- パッケージのフォルダーは、ファイル名を変えずにそのまま置いてください。各ファイルは、自分の場所を基準にほかのファイルを読み込みます。

## ブラウザーでは使えない機能 {#not-there}

次の機能にはコンピューター上のプログラムが必要なため、アプリでだけ使えます。

- プラグインと、構造式からの3D構造の作成や、Meno自体では読み取れない化合物名の検索など、プラグインが行う処理
- 計算の実行と、アシスタントとの会話
- PDFの表示。PDFを含むワークスペースでは、PDFの位置に名前だけの白い枠が表示されます。ページから保存したファイルに、PDF自体は含まれません。

「Settings」、タブ、タイトルバーもありません。スライドの発表は1つの画面で行い、発表者用の画面は表示されません。

## 確認したブラウザー {#browsers}

このページのすべての例を、コンピューター上のGoogle Chromeで確認しています。Safari、Firefox、スマートフォンでは確認していません。使う前に、自分のページの表示と動作を確認してください。

## 書ける項目の一覧 {#names}

- **属性**：`smiles`、`src`、`label`、`edit`、`ground`、`zoom`、`drawing-style`、`turning`、`parts`、`name`、`form-value`、`disabled`
- **スクリプトで扱う値**：読み取りと設定ができるのは、`value`と、属性と同じ名前の`smiles`、`src`、`label`、`edit`、`ground`、`zoom`、`drawingStyle`、`turning`、`parts`、`name`、`formValue`、`disabled`です。読み取りだけができるのは、`molfile`、`empty`と、内容が表示されると完了するPromiseの`ready`です。
- **スクリプトで呼び出す関数**：`get`、`copy`、`open`、`save`、`undo`、`redo`、`clear`、`cleanUp`。`copy`、`open`、`save`は、ボタンのクリックなど、閲覧する人の操作から呼び出したときにだけ動作します。`open`と`save`には`edit="on"`が必要です。`parts`を書いた場合は、`files`も必要です。
- **イベント**：`ready`、編集操作のたびに発生する`change`（`detail.structures`に構造式の数、`detail.empty`に構造式がないかどうかが入ります）、`edit`が変わると発生する`editchange`（`detail.edit`に変更後の値が入ります）、問題があると発生する`error`（`detail.said`に問題の内容、`detail.code`に種類が入ります。種類は、`structure`、`file`と、Menoの一部を読み込めなかったことを示す`part`です）
