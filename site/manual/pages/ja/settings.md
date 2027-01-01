# 設定

Menoの設定の開き方と、各セクションにある設定項目を説明します。設定の変更は、このコンピューターに自動で保存されます。

## 設定を開く {#opening}

ウィンドウ右上の「Settings」を選ぶと、設定が専用のタブで開きます。このタブは、ほかのタブと同じように閉じられます。タブの上部には、「General」「Drawing」「3D」「Chemistry」「Files」「Calculations」「Conversations」「Plugins」「Dictionary」「Network」の各セクションが並びます。

## ワークスペースごとのスタイル {#workspace}

ここで指定した構造式と3D構造のスタイルは、新規ワークスペースの初期設定になります。各ワークスペースは、作成時のスタイルを自身のファイルに保存しています。スタイルを変更するには、そのワークスペースのキャンバス（ワークスペースの作業領域）の空白部分を右クリックし、「Styles…」を選びます。そこで「Use Settings' styles」を選ぶと、設定のスタイルが再び使われます。構造式のスタイルを変えると、反応式全体の大きさが変わります。間隔、矢印、文字も、構造式の結合の長さと同じ比率で大きく、または小さくなるので、見た目の釣り合いは変わりません。印刷枠は用紙の大きさのままなので、反応式が枠に収まっているか確認してください。変更は1回の取り消しで元に戻ります。ワークスペースを開いている間に設定のスタイルを変更すると、確認画面（「Settings has a new style」）が表示されます。「Keep its style」か「Apply to this workspace」を選びます。

## General {#general}

- 「The wheel turned upwards」：マウスホイールを上に回したときの動作を、「Zooms in」（拡大）または「Zooms out」（縮小）から選びます。
- 「Drawing resolution」：キャンバスを描画する解像度を、「2×」「Matching the screen」「1×」から選びます。
- 「Read labels as they are meant」と「Write words on the page as they are meant」：略記で入力したラベルや、ページ（キャンバス）上に入力したテキストが、意味に合った表記に自動で整形されます。
- 「Colours」：カラーパレットを、「Meno」「Okabe–Ito」、または「New set」で作成した独自のセットから選びます。
- 「Say a workspace is large past」：保存時に確認画面を表示する、ワークスペースのファイルサイズのしきい値です。
- 「A long press」は、構造式全体を選択するときや、キャンバスの空白部分から範囲選択を始めるときに、押したまま動かさずに待つ時間で、「Shorter」「Normal」「Longer」から選びます。
- 「Meno's log」と、ログのフォルダーを開く「Open log folder」、そしてMenoに組み込まれたほかのソフトウェアとそれぞれのライセンスを示す「Licences」があります。

## Drawing {#drawing}

「Drawing style」：新規ワークスペースで使う構造式のスタイルです。「Meno」「ACS 1996」「RSC」「Wiley」「Nature」「Slides」（ACS 1996より線を太く、端を丸くし、原子のラベルをIBM Plex SansのMediumにした発表スライド用のスタイル）、またはこれらをもとに「Save as style…」で作成した独自のスタイルから選びます。「Bond length」や「Line thickness」からラベルや矢印まで、すべての項目を変更できます。「Label weight」には、選んだフォントにあるウェイトが並びます。ウェイトが1つしかないフォントでは、文字を太らせた「Bold (thickened)」を選べます。「Find a setting」で設定項目を検索でき、変更した項目はそれぞれ元に戻せます。「Preview」には、現在のスタイルが表示されます。

## 3D {#3d}

「Molecules in 3D」：新規ワークスペースで分子を表示するスタイル（「Primary」と「Secondary」）、各スタイルでの分子の描き方（「Atoms」「Hydrogens on carbon」、鎖、表面、線など）、「Atom colours」、そして「Every style」の下にある照明、軌道と密度、リボン、回転の設定です。「Preview」には、設定中のスタイルで分子が表示されます。「Preview」の分子をダブルクリックすると、「Primary」と「Secondary」のもう一方の設定に切り替わります。

## Chemistry {#chemistry}

- 「Point out atoms with too many bonds」：許容される数より多くの結合が描かれた原子と、必要な数より少ない結合で描かれた基のラベル（鎖の末端のCHPhなど）に印を付けます。印はキャンバス上にだけ表示されます。
- Menoの各処理を担当するプラグイン（「Structures from SMILES」から「Pictures and films of molecules in 3D, rendered」まで）。同じ処理をMeno自身や複数のプラグインが行える場合は、どれを使うかを選びます。プラグインの設定項目は、その下に表示されます。化合物名の検索は、名前を受け付けるすべてのプラグインで行われます。「A structure found by its name, in a database outside Meno」と「A structure found by its name, in a dictionary on this computer」の下に、名前を検索する各プラグインが、受け付ける名前（「Names in Latin letters, Greek letters and digits」など）とともに表示されます。追加していないプラグインには「Not added」と表示されます。
- 「Keep conformers within」：キャンバス上で3D構造を生成するとき、その構造の最低エネルギー配座からこの値以内にある配座だけが残り、それより高い配座は除外されます。ワークフローの「Conformers」ステップには適用されず、すべての配座が残ります。

## Files {#files}

- Menoで開けるファイルの種類ごとに、読み込みと書き出しを担当するものを示した表があります。
- 「Opening files」：Menoをファイルの関連付け先にできる形式と、関連付けを行う「Use Meno」があります。システムの応答を待っている間は、その行に「Waiting for the system」と表示されます。
- 「Copied pictures」：コピーした画像の解像度を決める「Resolution」があります。

## Calculations {#calculations}

- 計算ステップの種類ごとの初期設定です。実行を担当するプラグイン（追加した各プラグインとMeno）ごとに並びます。キャンバスに配置したステップはこの設定で始まり、ステップ内で変更した設定項目はそのステップだけに適用されます。ステップ側に初期値のない設定項目（たとえば「Energy window」の「Within」）では、項目の下に説明が表示され、ここで設定した値が使われます。ここで値を設定していない状態でステップを配置すると、そのステップのカードに値の入力を求める表示が現れます。
- 「Jobs」：「Cores for each job」「Cores jobs may use」「Memory jobs may use」、「Where jobs run」（「Choose…」でフォルダーを選ぶか、「Meno's own」）、「Clear」のある「Finished jobs' files」、そして初期設定でオンの「Keep the computer awake while calculations run」があります。
- 「Procedures」：キャンバスから「Save as procedure…」で保存したステップの並びの一覧です。「Rename」「Save as file…」「Remove」があります。

## Conversations {#conversations}

キャンバス上の会話枠で言語モデルとの通信を担当するプラグインと、その設定項目です。プラグインは「Chemistry」と同じ方法で選びます。「Its key」は、そのプラグインのサービスのAPIキーです。一度入力するとシステムのキーチェーンに保存され、二度と表示されず、Menoのログにも記録されません。入力欄には「Kept」または「None kept」と表示され、「Forget」でAPIキーを削除できます。

## Plugins {#plugins}

Menoが提供するすべてのプラグインが、「Add」「Remove」とともに表示されます。詳しくは、このマニュアルのプラグインのページで説明しています。

## Dictionary {#dictionary}

各ラベル（Boc、DMP、XPhos、Grubbs IIなど）が表す構造式を表示します。

- 「Yours」：独自のラベルです。「Add a label」を選ぶと、ラベル、別の表記、名前、結合位置を`*`で示したSMILESを入力する画面が開きます。または、キャンバス上で置換基を選択し、右クリックメニューから「Save as abbreviation…」を選びます。
- 「Templates」：「Yours」の略記の下に、[「Save as template…」](drawing#templates)で保存した構造式が、保存したときの配置のまま、名前と分子式とともに並びます。「Rename」で名前を変更し、「Remove」で削除します。テンプレートは設定と一緒に保存されます。
- 続いて、Menoに組み込まれたラベルが「Groups」「Reagents」「Ligands」「Buchwald precatalysts」「Counter-anions」に分かれて並びます。
- 「Find a label, name or SMILES」で、すべてのラベルを検索できます。

## Network {#network}

- 「Work offline」：オンにすると、オフラインで作業します。
- 「Keep Meno up to date」と、新しいバージョンがあるかをすぐに確認する「Look now」があります（[インストール](installing#updates)）。
- 「Allowed」：ネットワークの使用を許可した項目の一覧です。更新の確認、オンラインのプラグイン一覧の取得、プラグインなどのセットアップに伴うダウンロード、アシスタントとの会話の送信、プラグインによる化合物名の検索などの許可が、1件ずつ並びます。会話の送信と化合物名の検索の許可は、プラグインとその送信先ホストごとに1件です。各項目の「Withdraw」を選ぶと、許可を取り消せます。
- 「Connections since Meno started」：Menoの起動以降のすべての接続について、日時、目的、接続先（コンピューターに[プロキシ](installing#network)が設定されていれば、通したプロキシも）、送受信したデータ量、終了のしかたが表示されます。途中で取りやめたものは「stopped by you」と表示されます。
