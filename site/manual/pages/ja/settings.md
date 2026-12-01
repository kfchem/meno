# 設定

Menoの設定の開き方と、各セクションにある設定項目を説明します。設定の変更は、このコンピューターに自動で保存されます。

## 設定を開く {#opening}

ウィンドウ右上の「Settings」ボタンを押すと、設定が専用のタブで開きます。このタブは、ほかのタブと同じように閉じられます。タブの上部には、「General」「Drawing」「3D」「Chemistry」「Files」「Calculations」「Conversations」「Plugins」「Dictionary」「Network」の各セクションが並びます。

## ワークスペースごとのスタイル {#workspace}

ここで指定した構造式と3D構造のスタイルは、新規ワークスペースの初期設定になります。各ワークスペースは、作成時のスタイルを自身のファイルに保存しています。スタイルを変更するには、そのワークスペースのキャンバス（ワークスペースの作業領域）の空白部分を右クリックし、「Styles…」を選びます。そこで「Use Settings' styles」を選ぶと、設定のスタイルが再び使われます。ワークスペースを開いている間に設定のスタイルを変更すると、確認画面（「Settings has a new style」）が表示されます。「Keep its style」か「Apply to this workspace」を選びます。

## General {#general}

- 「The wheel turned upwards」：マウスホイールを上に回したときの動作。「Zooms in」または「Zooms out」。
- 「Drawing resolution」：キャンバスを描画する解像度。「2×」「Matching the screen」「1×」。
- 「Read labels as they are meant」と「Write words on the page as they are meant」：略記で入力したラベルや、ページ（キャンバス）上に入力したテキストが、意味に合った表記に自動で整形されます。
- 「Colours」：カラーパレット。「Meno」「Okabe–Ito」、または「New set」で作成した独自のセット。
- 「Say a workspace is large past」：保存時に確認メッセージを表示するファイルサイズのしきい値。
- 「First steps」と「Show」、「A long press」：長押しと判定されるまでの時間。「Shorter」「Normal」「Longer」。
- 「Meno's log」と「Open log folder」、「Licences」。

## Drawing {#drawing}

「Drawing style」：新規ワークスペースで使う構造式のスタイルです。「Meno」「ACS 1996」「RSC」「Wiley」「Nature」、またはこれらをもとに「Save as style…」で作成した独自のスタイルから選びます。「Bond length」や「Line thickness」からラベルや矢印まで、すべての項目を変更できます。「Find a setting」で設定項目を検索でき、変更した項目はそれぞれ元に戻せます。「Preview」には、現在のスタイルが表示されます。

## 3D {#3d}

「Molecules in 3D」：新規ワークスペースで分子を表示するスタイル（「Primary」と「Secondary」）、各スタイルでの分子の描き方（「Atoms」「Hydrogens on carbon」、鎖、表面、線など）、「Atom colours」、そして「Every style」の下にある照明、軌道と密度、リボン、回転の設定です。「Preview」には、設定中のスタイルで分子が表示されます。「Preview」の分子をダブルクリックすると、「Primary」と「Secondary」のもう一方の設定に切り替わります。

## Chemistry {#chemistry}

- 「Point out atoms with too many bonds」：許容される数より多くの結合が描かれた原子に印を付けます。印はキャンバス上にだけ表示されます。
- Menoの各処理を担当するプラグイン（「Structures from SMILES, and SMILES from structures」から「Pictures and films of molecules in 3D, rendered」まで）。同じ処理を2つのプラグインが行える場合は、どちらを使うかを選びます。プラグインの設定項目は、その下に表示されます。
- 「Keep conformers within」：最低エネルギー配座よりエネルギーがこの値を超えて高い配座は、生成時に除外されます。

## Files {#files}

- Menoで開けるファイルの種類ごとに、読み込みと書き出しの担当を示した表。
- 「Opening files」：Menoをファイルの関連付け先にできる形式と、「Use Meno」。
- 「Copied pictures」：「Resolution」（コピーした画像の解像度）。

## Calculations {#calculations}

- 計算ステップの種類ごとの初期設定。実行を担当するプラグイン（追加した各プラグインとMeno）ごとに並びます。キャンバスに配置したステップはこの設定で始まり、ステップ内で変更した設定項目はそのステップだけに適用されます。値を持たない設定項目（たとえば「Energy window」の範囲）には説明が下に表示され、ここで設定した値が使われます。ここで値が設定されていない状態でステップを配置すると、値の入力を求められます。
- 「Jobs」：「Cores for each job」「Cores jobs may use」「Memory jobs may use」、「Where jobs run」（「Choose…」でフォルダーを選ぶか、「Meno's own」）、「Clear」ボタンのある「Finished jobs' files」、そして初期設定でオンの「Keep the computer awake while calculations run」。
- 「Procedures」：キャンバスから「Save as procedure…」で保存したステップの並びの一覧。「Rename」「Save as file…」「Remove」があります。

## Conversations {#conversations}

キャンバス上の会話枠で言語モデルとの通信を担当するプラグインと、その設定項目です。プラグインは「Chemistry」と同じ方法で選びます。「Its key」は、そのプラグインのサービスのAPIキーです。一度入力するとシステムのキーチェーンに保存され、二度と表示されず、Menoのログにも記録されません。入力欄には「Kept」または「None kept」と表示され、「Forget」でAPIキーを削除できます。

## Plugins {#plugins}

Menoが提供するすべてのプラグインが、「Add」「Remove」とともに表示されます。詳しくは、このマニュアルのプラグインのページで説明しています。

## Dictionary {#dictionary}

各ラベル（Boc、DMP、XPhos、Grubbs IIなど）が表す構造式を表示します。

- 「Yours」：独自のラベル。「Add a label」を選ぶと、ラベル、別の表記、名前、結合位置を`*`で示したSMILESを入力する画面が開きます。または、キャンバス上で置換基を選択し、右クリックメニューから「Save as abbreviation…」を選びます。
- 続いて、Menoに組み込まれたラベル：「Groups」「Reagents」「Ligands」「Buchwald precatalysts」「Counter-anions」。
- 「Find a label, name or SMILES」で、すべてのラベルを検索できます。

## Network {#network}

- 「Work offline」。
- 「Keep Meno up to date」と「Look now」（[インストール](installing#updates)）。
- 「Allowed」：ネットワークの使用を許可した項目の一覧です。プラグインのダウンロードの許可や、アシスタントとの会話をプラグインと送信先ホストごとに送信する許可が表示されます。各項目の「Withdraw」を押すと、許可を取り消せます。
- 「Connections since Meno started」：Menoの起動以降のすべての接続について、日時、目的、接続先、送受信したデータ量が表示されます。
