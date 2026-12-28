# 画像と動画

キャンバス上の内容を画像として書き出す方法と、3D構造をレンダリングして静止画や動画を作り、保存したりスライドで使ったりする方法を説明します。

## キャンバスの内容を画像にする {#of-the-page}

画像に含める範囲を選択します。⌘A（WindowsではCtrl+A）を押すと、キャンバス（ワークスペースの作業領域）上のすべてを選択できます。続いて、次のどちらかを行います。

- コピーし（Macでは⌘C、WindowsではCtrl+C）、WordやPowerPointなどのプログラムに貼り付けます（[WordやPowerPointに貼り付ける](drawing#office)）。
- 右クリックして「Export…」を選び、「Export」カードで「SVG picture」「PNG picture」「PDF」のいずれかを選びます。学術誌の段の幅に合わせる場合は「Width」も選び、「Export…」を選びます。続いて保存先を選びます（[ほかの形式で書き出す](files#export)）。

構造式はベクター画像として出力されます。3D構造は、画面に表示されている向きのラスター画像として出力され、ベクター画像にはなりません。コピーとSVGでの3D構造の解像度は、設定の「Files」の「Copied pictures」にある「Resolution」で、「300 dpi」「600 dpi」「1200 dpi」から選びます。PDFでは600 dpiです。「PNG picture」は全体がラスター画像です。解像度は「Export」カードの「Resolution」で選びます。

PDF、テキストファイル、ワークフロー、会話枠は、コピーした画像には含まれません。構造式と一緒にコピーした画像ファイルも同様です。含まれなかったものは通知に表示されます。画像ファイルだけをコピーした場合は、その画像がそのまま貼り付けられます。

## レンダリングに必要なもの {#needs}

レンダリングはBlenderプラグインが行います。macOSとWindowsで動作します。設定の「Plugins」で追加してください。プラグインと、Meno専用のBlenderをダウンロードする前に、ダウンロード元、ライセンス、サイズを示した確認画面が表示されます。「Allow and download」を選ぶとセットアップされます（[プラグインの追加](plugins#adding)）。ほかにインストールが必要なものはありません。

## レンダリングを実行する {#asking}

3D構造、または3D構造を含む選択範囲を右クリックし、「Render…」を選びます。この項目は、レンダリングを行うプラグインが追加されている間だけメニューに表示されます。

キャンバスの上に「Render」カードが開きます。上部で「Picture」（静止画）か「Film」（動画）を選びます。その下に、設定項目が「Look」「Render」「Scene」、動画の場合はさらに「Motion」に分かれて並びます。「Render」を選ぶとレンダリングが始まります。「Cancel」を選ぶかEscapeを押すと、カードが閉じます。カードで選んだ設定は、静止画と動画で別々に保存されます。

## 見た目 {#look}

「Look」では、分子の見た目（素材や描き方）を選びます。「As the canvas draws them」（キャンバスでの表示どおり）か、Menoが用意した次の見た目のいずれかです。

- 「Lacquered: a clear coat over the element colours」
- 「Flat: no shine, in the element colours」
- 「Crystal: clear, tinted by the element colours」
- 「Anodised: metal in the element colours」
- 「Cartoon: one lit band, outlined」
- 「Line art: white fill, outlined」

これらのいずれかを選ぶと、その下に見た目の説明が1行で表示されます。

その下に折りたたまれている「Adjust this look」を開くと、見た目を構成する要素が表示され、このレンダリングに限って変更できます。要素は「Molecules made of」、表面を表示している場合は「Surfaces made of」、「Shading」、そして「Outlines」とその「Outline width」「Outline colour」です。該当しない要素は表示されません。

## サイズ・背景・照明 {#scene}

- 「Render」には、ピクセル単位の「Width」と、「Shape」（「Fitted to the molecules」「16:9」「4:3」「Square」）があります。続いて、プラグイン固有の「Renderer」「Samples for each pixel」「Remove noise」「Render on」「Colours」が並びます。
- 「Scene」には「Background」があり、静止画でも動画でも「Transparent」「White」「Black」「Grey」から選べます。続いて「Key light, against the canvas's」「Light all round, against the canvas's」「Shadows' softness」が並びます。

## 動画 {#films}

動画の場合、「Motion」には次の設定項目があります。

- 「Moving」：「Turning once round」（1回転）、分子が複数のフレーム（配座など）を持つ場合は「Through its frames」、計算で得られた振動を分子に表示している場合は「In the vibration shown」です。
- 「Once or Loop」：開始時の状態に戻る動きの場合に選べます。「Once: eases in and comes to rest」か「Loop: seamless, over and over」です。
- 「Length」：秒単位の長さです。動画は、動きを目で追える長さより短くはなりません。最短の長さが「At least 3 s」のように下に表示されます。それより短い値を指定すると最短の長さまで延ばされ、「Raised to 3 s, the shortest」のように表示されます。
- 「Frames a second」：「24」「30」「60」から選びます。

### いくつもの動きをつなぐ {#several}

続けて使える動きが追加されていれば、「Moving」で「Several, one after another」も選べます。分子が現れ、見せ場があり、次の分子に変わり、最後の分子が消える、という流れを1本の動画にできます。選ぶと、その下に、動画で流れる順の一覧が開きます。

- 分子の名前の横にあるつまみをドラッグすると、動画の中での順番を変えられます。つまみを選んで上下の矢印キーを押しても動かせます。×を選ぶと、その分子が動画から外れます。
- 最初の分子の「Opens with」は動画の始まり方、最後の分子の「Closes with」は終わり方です。「Shows」は、分子を見せて元の状態に戻る動きです。どれも「Nothing」（なし）にできます。
- 「Every change」では、分子が次の分子に変わるときの動きをまとめて選びます。1か所だけ変えるには、その分子の「Becomes」で選びます。「As every change」を選ぶと、まとめて選んだ動きに戻ります。
- 「Show one again」を選ぶと、同じ分子をもう一度、一覧の最後に加えられます。同じ分子を続けて並べると、2つの動きで見せられます。

「Loop: seamless, over and over」では、最後の分子が最初の分子に戻り、始まりと終わりの動きはなくなります。最短の長さはすべての動きを合わせた長さで、「At least 10 s for its 3 motions」のように表示されます。一覧に動くものがない間は、「Render」を選べません。

### ファイルサイズと、動きの追加 {#quality}

「Render」にある「A film's quality」で、動画のファイルサイズが決まります。設定の「Plugins」で「Film looks and motions」プラグインを追加すると、追加している間、カードで選べる見た目と動きが増え、「Studio」も使えるようになります。

## レンダリング中の表示 {#rendering}

結果が配置される場所に、結果と同じ大きさの破線の枠が表示されます。場所は分子の右、またはいちばん近い空いている場所です。枠には進行状況（「Getting ready…」「Waiting for other jobs to finish…」「Rendering 37%…」など）と、レンダリングを止めるボタン（ポインターを合わせると「Stop rendering」と表示されます）が表示されます。枠をドラッグすると、結果を配置する場所を変えられます。

レンダリングに失敗した場合は、枠に理由が表示されます。ボタンは「Put away」に変わり、これを選ぶと枠が消えます。ワークスペースのタブを閉じると、そのワークスペースのレンダリングは停止します。

## キャンバスに配置された結果 {#result}

静止画はPNGとして、動画はMP4としてキャンバスに配置されます。動画はその場で、音声なしで繰り返し再生されます。キャンバス上のほかの画像と同じように、移動したり拡大したりできます。

- 静止画を右クリックすると「Save picture…」と「Copy」があります。「Copy」でコピーした画像は、Menoにも、ほかのアプリにも画像として貼り付けられます。動画を右クリックすると「Pause」または「Play」と「Save film…」があります。どちらも「Delete picture」で削除できます。
- 「Transparent」でレンダリングした静止画は、Meno上でも、保存したPNGでも、背景が透明のままです。
- 「Transparent」でレンダリングした動画は、キャンバス上で下にあるものに重なって表示されます。「Save film…」では「Film with transparency (QuickTime)」として保存されます。この形式の動画を読み込めないプログラムもあります。ほかのプログラムのスライドに使う場合は、スライドの背景色でレンダリングしてください。
- Menoのスライドでは、そのスライドが表示されたときに動画が最初から再生され、クリックで一時停止と再生を切り替えられます（[発表する](slides#presenting)）。

## ワークフローで静止画を作る {#step}

「Render」はワークフローのステップとしても使えます。キャンバスの空白部分をダブルクリックして「Calculations」を選び、「Blender」の下の「Render」を選びます（[ワークフローのステップ一覧](steps)）。3D構造または配座を受け取り、それぞれの静止画を作成して、「Rendered」という名前のセットに出力します。作成するのは静止画だけで、動画は作成しません。
