# ワークフローのステップ一覧

各ステップの入力、出力、設定項目を、画面のグループ順に説明します。

ステップのつなぎ方、実行、繰り返しについては、[ワークフロー](workflows)で説明しています。

## ステップの探し方 {#finding}

キャンバス（ワークスペースの作業領域）の空白部分をダブルクリックし、「Calculations」を選びます。最初にMenoの行があり、ステップを提供するプラグインを追加している場合は、その下にプラグインごとの行が並びます。各行には、提供されるステップの数が表示されます。行を開くと、その行のステップが表示されます。最初はMenoの行が開いています。ステップは細い区切り線で4つのグループに分かれています。順に、構造の作成・選別・照合を行うステップ、エネルギーとそこから求める値、経路と測定、チャートと画像です。このページも同じグループ順に説明します。

- Menoの行は最初からあります。プログラムを実行するステップは、そのプログラムを実行するプラグインの行にあります（[プラグイン](plugins#adding)）。
- 接続線（ワイヤー）をキャンバスの空白部分で離すと、その接続線で送られる内容を受け取れるステップだけが表示されます（[ワークフロー](workflows#adding)）。
- 設定項目にまだ値が必要なステップは、配置するとすぐにカードの設定項目が開きます。それ以外のステップでは、カードをクリックして選択し、もう一度クリックすると設定項目が開きます。上端の「Calculation」で、同じ行にある別のステップに切り替えられます。設定項目のないステップには「No options」と表示されます。
- カードには、入力が何もつながっていない間は「No input」、つながると「Ready」と表示されます。実行する前にまだ指定が必要なステップでは、「Ready」の代わりに、必要な指定がカードに表示されます。たとえば「Give the window, in kcal/mol」や「Name the property to rank by」です。
- 多くのステップには、除外したエントリーを送る2つ目の出力ポートがあります（「The rest」「Alike」「Failed」など）。除外されたエントリーはすべてこのポートに送られるので、気付かないうちに失われるエントリーはありません。「Choose one」で選ばれなかった配座を除き、送られたエントリーにはそれぞれ除外された理由が付きます（[ワークフロー](workflows#results)）。

2つの入力のエントリーを照合したり、エントリーをグループに分けたりするステップがいくつかあります。これらのステップは、エントリーが持つプロパティを使います。「Tag」ステップは、各エントリーにそのためのプロパティを付けます。付けたプロパティは、そのエントリーから作られるすべてのエントリーに引き継がれます。

## 構造の作成・選別・照合 {#structures}

### 次に送るエントリーを選ぶ {#choosing}

- 「Remove duplicates」は、3D構造の分子、配座のセット、または構造式を受け取ります。重複するエントリーは1つだけを残し、ほかは理由を付けて「Alike」出力ポートに送ります。3D構造の分子では、回転と平行移動だけで（鏡映はせずに）重ね合わせたとき、水素を含む全原子のRMSDが0.01 Å以下であれば同じとみなします。このため、「Mirror images」が初期設定の「Kept apart」のときは、配座とその鏡像は別の配座として残ります。「Counted in (degeneracy 2)」にすると、配座の鏡像はその配座と同じ配座としてまとめられ、残った配座の縮重度が2になります。すべてのエントリーにエネルギーがある場合は、同じとみなされたエントリーのうちエネルギーが最も低いエントリーが残ります。電荷やスピンが異なるエントリーは、同じとはみなしません。設定項目は「Mirror images」（「Kept apart」または「Counted in (degeneracy 2)」）と「Compared within」（「Each compound」、または「Each value of a property」と「The property」）です。構造式では、原子、結合、電荷、描かれた立体配置が同じであれば、描かれた向きや位置にかかわらず同じとみなします。最初の構造式が残り、ほかの構造式には、残った構造式を示す「Same as」が表示されます。
- 「Filter」は、プロパティが「Conditions」の条件を満たすエントリーを残します。条件は1行に1つずつ、またはセミコロンで区切って書きます。各条件は、プロパティ、比較演算子（< ≤ > ≥ = ≠、または入力用の <= >= !=）、値の順に書き、値に単位があれば単位も付けます（例：`energy ≤ -76.4 Eh`）。値の代わりに、`its`に続けて名前を書くと、同じエントリーの別のプロパティと比較できます。「Kept where」は「All are met」か「Any is met」です。残らなかったエントリーは「The rest」出力ポートに送られ、それぞれに満たさなかった条件が示されます。値は、同じ種類の単位どうしを換算してから比較します。
- 「Rank」は、「By」の値（指定しなければエネルギー）でエントリーを「Lowest first」または「Highest first」の順に並べ、「Keep the first」で指定した数だけ残します。「Within」は「Each group」（配座のセットでは化合物ごと）、「Each value of a property」、「All together」のいずれかです。残らなかったエントリーは「The rest」出力ポートに送られ、それぞれに順位が示されます。求め方の異なる値どうしは順位付けしません。計算に失敗したエントリーや収束しなかったエントリーも順位付けしません。
- 「Choose one」は、配座のセットを受け取り、化合物ごとに1つの配座を出力します。選び方は「Lowest in energy」か「By its number」（「Its number」で番号を指定）です。ほかの配座は「The rest」出力ポートに送られます。

### フレームと配座 {#frames}

- 「Take frames」は、フレームを持つ分子（経路、最適化の過程、スキャン）を受け取り、指定したフレームをそれぞれ独立した分子として出力します。「Take」は「The highest in energy」「The first」「The last」「Its entry frame」「The highest, and either side」のいずれかで、「The highest, and either side」では両側に取るフレームの数を「Either side」で指定します。「Keep from its molecule」には、各フレームが元の分子から引き継ぐプロパティを1行に1つずつ書きます。空欄の場合、各フレームは自身のプロパティだけを持ちます。
- 「As conformers」は一覧にはありません。3D構造の分子のセットから接続線を引き出し、キャンバスの空白部分で離すと表示されます。原子どうしの結合のしかた（構成）、電荷、スピン、立体異性体が同じエントリーを、1つの配座のセットにまとめます。ただし、それらのエネルギーが同じ計算で求めた値である場合に限ります。そうでない場合は、配座のセットを作らずに理由を表示します。異なるプログラムで書き出したレコードのように、同じ化合物のエントリーで原子の順序が異なっていてもかまいません。各エントリーの原子は、その化合物の最初のエントリーの順序に並べ替えられ、並べ替えたエントリーの数がステップに表示されます。すでに同じ順序のエントリーは、ニトロ基の二重結合がもう一方の酸素に書かれている場合のように、同じ構造が別の書き方で表されていても、そのまま使われます。順序が異なるエントリーでは、メチル基の水素のように同等な原子は、互いの位置が最も近くなるように対応づけられます。最も近いと確かめられなかった場合は、ステップにそう表示されます。原子の対応が確実に決まらない場合は、配座のセットを作らずにその理由を表示します。

### 構造式 {#drawn}

これらのステップは、3D構造の分子ではなく構造式を受け取ります。「Stereoisomers」には、3D構造の生成と同じく、化学のプラグインが必要です（[3D構造](3d#making)）。「Check structures」には必要ありません。

- 「Check structures」は構造式を変更しません。各構造式を、描かれたまま「Checked」出力ポートに送るか、理由を付けて「Set aside」出力ポートに送ります。チェック項目ごとに設定項目があり、「Set aside」か「Keep」を選びます。チェック項目は「More than one part (a salt, an adduct, a mixture)」、「An atom with more bonds than it can have」、「A part with no electrons (H+)」、「Radicals」です。「An atom with more bonds than it can have」だけは、「Keep」の代わりに「Keep as drawn」を選びます。K2CO3のように1つのラベルで書いた塩は、イオンごとに1つの部分として数えます。BF3·OEt2のように点でつないで書いた付加体は、2つの部分として数えます。ラジカルかどうかを構造式から判断できない場合は、その旨が表示されます。単独の炭素原子のように、結合に使われていない電子が対になっているかどうかわからない原子を含む構造式は、除外されます。Rを含む構造式や、金属の電子の状態が構造式からわからない構造式は、そのまま「Checked」出力ポートに送られ、その数がステップに「2 not checked for radicals (Fe, R)」のように表示されます。そのような金属を含み、電子の総数が奇数の構造式（塩化銅(II)など）については、代わりに「1 kept with an odd number of electrons (Cu)」のように表示されます。金属と C=C の両端の炭素を実線の単結合2本で結んだ構造は、アルキン錯体として読み、水素は加えません。この場合は「1 with a C=C on a metal read as an alkyne complex (an alkene: one line to the middle of the C=C, or dashed lines)」のように表示されます。アルケン錯体は、C=C の中央へ線を1本引くか、破線で描きます。
- 「Stereoisomers」は、立体中心や二重結合の立体配置が未指定の構造式から、3D構造にできるすべての立体異性体を生成し、それぞれを構造式として出力します。未指定の箇所がない構造式は、描かれたまま出力します。「Stereo left open」は「Every stereoisomer」、「Set aside」、「Ask」から選びます（「Ask」は[ステップの質問に答える](#asks)を参照）。立体異性体の数が「At most」を超える構造式は、一部ではなく丸ごと除外されます。処理に「Time for one」（秒）より長くかかる構造式も除外されます。立体異性体のどれかが、別の立体異性体として、または立体配置が未指定のまま返ってきた構造式も、丸ごと除外されます。軸の立体配置が未指定のアレンも除外されます。
- 「Enumerate」は、「Template」につないだ1つの構造式から、複数の構造式を生成します。「By」は「R groups」か「Substituents」です。「R groups」では、構造式にR1、R2などを描いておき、「R groups」に各Rとその置換基を`R1: Me, Et`のように書きます。すべての組み合わせが生成されます。「Substituents」では、「Choose on the drawing」で「Positions」の原子を選び（「Done」で終了）、「Groups, one to a line」に置換基を並べ、「Combine」で「One at a time」か「Together」を選びます。構造式と一緒にステップをコピーすれば、「Positions」はコピー先の構造式でもそのまま使えます。構造式なしで別のワークスペースに貼り付けた場合や、「Save as procedure…」で保存した場合は、原子を選び直してください。生成できなかった組み合わせは、理由を付けて「Aside」出力ポートに送られます。

### ステップの質問に答える {#asks}

「Stereo left open」を「Ask」にすると、「Stereoisomers」は、立体配置が未指定の構造式についてだけ、どの立体異性体かを尋ねます。ステップのカードをクリックしてオプションを開き、「Ask」を選んで実行します。ほかの構造式は、そのまま次のステップへ進みます。

1. ステップの下に「Which stereoisomer?」のカードが現れ、回答を待つ構造式を3つずつ表示します。未指定の立体中心や二重結合は強調表示されます。小さな構造式をクリックすると、ページ上のその構造式へ移動します。続きは「Later」と「Earlier」で表示します。
2. 「Choose...」をクリックし、描かれた立体異性体の1つ、「Both」（または「Every stereoisomer」）、「Set aside」のいずれかを選びます。4つ以上が回答を待っているときは、「All ... not answered」ですべてに同じ回答を付けられます。
3. ステップに、変更されたことが表示されます。もう一度実行すると、回答した構造式が先へ進みます。済んだ計算は繰り返しません。

1回の回答は、1回の取り消しで元に戻ります。質問と回答はワークスペースとともに保存されます。別の構造に描き直した構造式は、次の実行で改めて尋ねられます。「Repeat」の中のステップでは「Ask」を使えません。

### ID、電荷、複合体 {#labels}

- 「Tag」は、各エントリーに固有のIDを、「Name」に入力した名前のプロパティとして付けます。IDは以降のすべてのステップでエントリーに引き継がれるので、後のステップで2つの入力をこのIDで照合できます。
- 「Species」は、各エントリーの「Charge」と「Multiplicity (blank: each entry's own)」を設定します。電荷だけを指定して多重度を空欄にすると、Menoの初期設定の多重度が使われます。これは、その電荷での電子数で取りうる最も低い多重度に、ラジカルとして描かれた不対電子の分を加えた値です。以前の電荷やスピンで求めたエネルギーなどの計算結果は削除され、そのことがステップのカードに表示されます。電子数と両立しない電荷と多重度の組み合わせのエントリーや、水素原子がそろっていないエントリーは、理由を付けて「Failed」出力ポートに送られます。
- 「Combine」は、セット内のエントリーを、セットの順に1つのエントリー（複合体）にまとめます。各部分の位置は変わりません。電荷は合計されます。開殻の部分が2つ以上ある場合は高スピンとしてまとめ、そのことを表示します。別のスピン状態にするには「Species」で設定します。

### 2つの入力 {#two-inputs}

これらのステップは、カードに名前が表示された2つの入力を受け取り、両方がつながるまで実行されません。

- 「Merge」は、「First」と「Second」を1つのセットにまとめます。「First」のエントリーが先、「Second」のエントリーが後に並びます。「Keep」は「All」か「One of each」です。「One of each」では、「Of each」に書いたプロパティの値ごとに1つだけを残します。残らなかったエントリーは、理由を付けて「The rest」出力ポートに送られます。
- 「Pass the side with fewer」は、「First」のセットを「First's」出力ポートから、「Second」のセットを「Second's」出力ポートから出力します。どちらのセットも、丸ごと出力するか、まったく出力しないかのどちらかです。「Pass」は「The side with fewer, or both where alike」「Both」「First only」「Second only」のいずれかです。「The side with fewer, or both where alike」では、化合物あたりのエントリー数の差が両者の和の4分の1未満なら両方を、そうでなければ少ないほうだけを出力します。一方のセットが空のときは、もう一方を出力し、カードにそう表示します。何も出力されないときは、ステップは失敗します。
- 「Re-bond」は、「Geometry」の各エントリーに、「Bonding」のエントリーの結合と電荷を与えます。原子の位置は変わりません。たとえば、反応物の配座に生成物の結合を与えます。2つの入力は、同じ原子を同じ番号付けで持っている必要があります（先に「Atom map」を使います）。「Pairs」は「Each with each」か「Matched on」（「Property」で指定）です。結合を付け替えられなかったエントリーは、理由を付けて「Not re-bonded」出力ポートに送られます。
- 「Join」は、「From」のエントリーのプロパティを「Onto」のエントリーに付けます。「Onto」の各エントリーは、「Matched on」に書いたプロパティの値が同じ「From」のエントリー1つと対応づけられます。付けるプロパティは「Put on」に、1行に1つずつ、またはセミコロンで区切って書きます。`species as first end`のように書くと、別の名前で付けます。対応するエントリーがない、または2つ以上あるエントリーは、理由を付けて「Not joined」出力ポートに送られます。
- 「Atom map」は、「Molecules」の各エントリーを水素原子まで含めて原子ごとに「Reference」に対応づけ、参照と同じ番号に付け直します。反応の生成物を反応物に、配座をその化学種に対応づける、といった使い方をします。同じ化合物の配座は、CH2の2つの水素原子のような等価な原子も含めて、すべて同じ順序になります。どちらの入力も、すべての水素原子を持つ3D構造の分子である必要があります。「Molecules」と「Reference」はそれぞれ「Each its own」か「One side together」（たとえば2つの反応物を一方の側としてまとめる）で、「Bonds」は「May change (a reaction)」か「Stay the same (conformers)」です。この3つには初期値がなく、すべて選ぶまでカードに選択を求める表示が出ます。「Against」は「The one reference」「In order」、または「Matched on」（「Property」で指定）で、「Maps」は「First map」か「Every map」です。一方の側は、全電荷が同じ参照にだけ対応づけられます。「Mapped」出力ポートからは番号を付け直したエントリー、「Not mapped」出力ポートからは対応づけられなかったエントリーが理由付きで、「Bond changes」出力ポートからは形成・切断・変化した結合ごとの表が出力されます。

### 拘束 {#restraints}

「Restraints」と「Torsion restraints」は、分子ではなく表を出力します。表の1行が1つの拘束です。この表を、拘束を適用するステップの「Restraints」入力につなぎます。各行は、「Tag」が付けたIDで、どの分子に対する拘束かを示します。そのIDの名前を「Each row for the molecule by its」に書きます。

- 「Restraints」は、配位結合を、2つの原子のファンデルワールス半径の和に係数を掛けた距離に保ちます（「Coordination bonds」、係数は「Kept at」で指定）。また、原子の組を現在の距離に保ち（「Pairs kept at their distance, atoms from 1 (3-7, 1-12)」）、原子を現在の位置に固定します（「Atoms fixed, from 1 (1, 4-6)」）。係数を入力するまで、カードには「Set the factor」と表示されます。距離を保つ強さは「Strength of each distance, kcal/mol/Å²」で設定します。
- 「Torsion restraints」は、ねじれ角を保ちます。「Torsions」は「Typed」か「From the reference」です。「Typed」では、「Four atoms to a line, from 1 (1-2-3-4)」に1行に4原子ずつ書き、「Held at, °」の角度に保ちます。「From the reference」では、「Reference」入力につないだ参照と異なるねじれ角をそれぞれ、「Held at」で選んだ「180° where trans」か「The reference's own angle」に保ちます。参照との対応は「Against」で「The one reference」か「Matched on」（「Property」で指定）を選びます。「Each held」は「By a strength」（「Strength, kcal/mol/rad²」）か「Exactly」です。4つの原子のうち3つが一直線上にあるねじれ角は受け付けません。
- 「Compare torsions」は、各エントリーについて、参照の二重結合をまたぐねじれ角のうち、参照ではトランスでエントリーではシスになっているねじれ角を数え、その数と該当するねじれ角をエントリーに書き込みます。後に置く「Filter」で選別するために使います。ねじれ角の絶対値が90°を超えるとトランスとみなします。「Against」は「The one reference」か「Matched on」（「Property」で指定）です。すべてのエントリーが次に送られます。比較できなかったエントリーは、理由を付けて「Failed」出力ポートに送られます。

### 振動に沿った変位 {#displace}

「Displace」は、各3D構造を振動に沿って動かし、動かした3D構造を出力します。最も大きく動く原子の変位が「Amplitude (negative: against the mode as written)」（Å）になるように動かします。「Along」は「The imaginary vibration」か「A vibration by number」（「Vibration, from 1」）です。振幅を入力するまで、カードには「Give the amplitude」と表示されます。該当する振動を持たないエントリーは、理由を付けて「Not displaced」出力ポートに送られます。

「Repeat」は、Menoの行でこのグループの最後にあり、キャンバスの空白部分からだけ配置できます。配置すると、中に置いたステップを1回ずつ繰り返し実行する枠が表示されます（[ワークフロー](workflows)）。

## エネルギー {#energies}

- 「Energy window」は、エネルギーを持つ配座のセット、または分子を受け取ります。最も低いエネルギーから「Within」に入力した値（kcal/mol）以内のエントリーを主出力に、それより高いエントリーを理由を付けて「Outside it」出力ポートに振り分けます。基準とする最低値は「From the lowest in」で選びます。「Each compound」（化合物ごと）か、「Each value of a property」（「The property」で指定。たとえば経路ごと、生成物ごと）です。「Within」の入力欄は値を入力するまで空欄で、下に説明が表示されます。
- 「Populations」は、配座のセットの各配座に、化合物内でのボルツマン分布による存在比を、「At」の温度（K）で求めて付けます。
- 「3D results onto structures」は、3D構造で求めた結果を、その元になった構造式に戻します。構造式を「Structures」に、配座のセットを「3D results」につなぎます。各構造式には、セット内の配座の数、最も低いエネルギーの値、「Shares at」の温度での同じ分子式の構造式の中での割合が付きます。除外される構造式はありません。
- 「Barrier」は、各鞍点に、出発点からの障壁の高さ（kcal/mol）を書き込みます。「Saddle points」と「Starts」をつなぎます。「Of」は「Free energy G」か「Electronic energy E」で、「G is」にはGを持つプロパティの名前を書きます。「Rotational symmetry」は「As each program read it」か「Left out (σ = 1 on both sides)」です。「Pairs」は「In order」「Each with each」、または「Matched on」（「Property」で指定）です。鞍点は虚振動を1つだけ持つ収束した構造、出発点は収束した最適化の結果である必要があります。そうでない場合、鞍点は理由を付けて「Failed」出力ポートに送られます。
- 「Number」は入力を受け取らず、数値を1つ出力します。「Number」は「Standard state, 1 atm to 1 mol/L」か「Typed」です。「Standard state, 1 atm to 1 mol/L」は、標準状態を1 atmから1 mol/Lに変えるときの自由エネルギーの項で、「At」の温度で求めます。「Typed」では「Value」と「Unit」を入力します。
- 「Add」は、「Add」に書いた値（1行に1つずつ、またはセミコロンで区切る）と、「Number」入力に数値がつながっていればその数値を合計し、「As」の名前で書き込みます。たとえば、エネルギー、別の計算レベルで求めたGへの補正、標準状態の項の和です。各値は、そのエントリー自身の構造で求めた値である必要があります。計算に失敗したエントリーや収束しなかったエントリーは合計せず、理由を付けて「Not added」出力ポートに送ります。
- 「Ensemble energy」は、各グループのアンサンブルとしての自由エネルギーを求め、グループで最もエネルギーの低いエントリーに書き込みます。この値は、最も低いメンバーの自由エネルギーから、各メンバーのボルツマン因子の和（それぞれ縮重度の分だけ数える）の対数にRTを掛けた値を引いたもので、温度にはメンバーの値が示す温度を使います。「Of」には使う自由エネルギーの名前、「As」には書き込むときの名前を指定します。「Within」は「Each group」「Each value of a property」「All together」のいずれかです。ほかのメンバーは、理由を付けて「The rest」出力ポートに送られます。求め方や温度の異なる値を持つメンバーがあると、そのグループは除外されます。

## 経路と測定 {#paths}

- 「Measure」は、各エントリーに距離、角度、二面角を、`distance 3-7`、`angle 1-2-3`、`dihedral 1-2-3-4`のような名前のプロパティとして書き込みます。「Atoms」は「Typed」（「Atoms, from 1 (3-7, 1-2-3, 1-2-3-4)」に入力）か「From the table」です。「From the table」では、「Atom map」の「Bond changes」のような表を「Atoms」入力につなぎ、「Rows matched on (blank: every row)」を指定します。距離の単位はÅで、角度は0から180°、二面角は-180から180°で表します。
- 「Mode on atoms」は、振動を持つ各エントリーについて、反応で変化する原子が、最も低い虚振動の中で何位に入るかを書き込みます。原子は、その振動で動く大きさの順に順位付けします。すべてのエントリーが残り、選別は後に置く「Filter」で行います。「Atoms」は「From the table」（「Rows」で「Bonds formed or broken」か「Every row」を選び、「Rows matched on (blank: every row)」も指定）か「Typed」（「Atoms, from 1 (1, 5, 11)」）です。「Reach: ranks past the atoms' count」には初期値がないため、0以上の整数を入力します。
- 「Compare bonding」は、「Molecules」の各エントリーが「Reference」と同じ結合を持つかを、3D構造から結合を読み取って調べます。同じエントリーは「Same」出力ポートに、異なるエントリーはそれぞれの違いを付けて「Different」出力ポートに送られます。「Against」は「Each reference」か「Matched on」（「Property」で指定）です。「Each reference」では、最初に一致した参照を「The match as」の名前でエントリーに書き込みます（「Its value of (blank: its number)」も指定）。「R or S too」「E or Z too」「Every centre by number too」では、立体配置も比較します。「Pass over atoms, from 1」と「Pass over elements」で、金属原子などを比較から除外できます。2つの原子は、共有結合半径の和に「Bonded within」を掛けた距離と、その和に「At least the sum plus, Å」を足した距離のうち、大きいほうより近ければ結合しているとみなします。比較するのはどの原子どうしが結合しているかで、結合次数は比較しません。

## チャート {#charts}

- 「Chart」は、表、分子、構造式のいずれかからチャートを描きます。分子や構造式も表として扱います。「Across」（横軸）と「Up」（縦軸）には列の名前を書きます。空欄の場合は、数値の入った最初の2列を使います。
- 「Energy diagram」は、各レベルをその最も低いエネルギーで、1つのレベルを基準にしてエネルギー図を描きます。分子または配座のセットを「Levels」につなぎます。必要に応じて、どのレベルがどのレベルにつながるかを示す表を「Connects」につなぎます。表がなければ、各レベルは次のレベルとつながります。「Energy」にはエネルギーの名前、「Levels, in order」には各レベルを順に書きます（「Rename one by writing = and the name after it」：`=`に続けて名前を書くと、そのレベルの名前を変えられます）。「Relative to」にはゼロとするレベルを指定します。「Levels by」と「Joined by」には、各エントリーがどのレベルに属し、どのレベルにつながるかを示すプロパティの名前を書きます。「Conformers」は「The lowest」か「Every one」です。

## プラグインが実行するステップ {#plugins}

これらのステップはプログラムを実行します。各ステップは、そのプログラムを実行するプラグインの行に、以下の名前で表示されます。設定項目はプラグインが定め、カードに表示されます。多くのステップには、プログラムが処理できなかったエントリーを送る「Failed」出力ポートがあります。ジョブの実行方法、進行状況の確認と停止については、[計算プログラムとジョブの実行](calculations)で説明しています。

- 「Generate」は入力を受け取らず、生成モデルの出力から構造式を生成して出力します。
- 「Conformers」は、構造式または3D構造の分子を「Structures」で受け取り、配座のセットを出力します。出力には、プログラムが生成した配座がすべて含まれ、エネルギー範囲による絞り込みは行いません（絞り込みは「Energy window」で行います）。試行する配座の数を指定できる探索では、「Conformers sought」で「As many as the molecule needs」か「This many」（「How many」で数を指定）を選びます。「As many as the molecule needs」では、探索を複数のラウンドに分けて行い、それまでに見つかった最低エネルギー配座から「New conformers within」以内に新しい配座が1つも見つからないラウンドがあれば、そこで探索を終えます。「New conformers within」の入力欄は値を入力するまで空欄で、下に説明が表示されます。
- 「Descriptors」は、各構造式、各3D構造の分子、各配座に、分子量など分子から求めた数値を付けます。いずれの数値も原子の位置からは求めないため、3D構造の分子には、同じ分子を構造式として描いた場合と同じ値が付きます。同位体で標識した分子の分子量は、標識した分子の値になります。結合次数が不明な分子、原子の位置から推定した結合次数を持つ分子、ファイルに水素が含まれていない分子は、その旨を付けて「Set aside」から出力され、残りの分子には数値が付きます。PDBエントリーでは鎖の結合次数も必要です。鎖の結合次数は、分子の右クリックメニューの「Bond orders from the CCD」か「Add hydrogens to chains…」で設定できます。結合次数を求めるか、水素を付加してから、ステップを実行し直してください。
- 「Optimise」は、各分子の構造を最適化した3D構造を出力します。最適化の各段階の構造は、フレームとして含まれます。「Minimise with restraints」は、つないだ拘束を保ちながら、各分子のエネルギーを力場で最小化し、最小化した3D構造を出力します。「Energy」は、各分子にその構造でのエネルギーを付けます。「Frequencies」は、各分子に振動と熱補正を付けます。
- 「Path search」は、同じ原子を同じ番号付けで持つ「Start」と「End」を受け取り、組ごとに分子を1つ出力します。その分子のフレームが経路で、分子そのものは経路上の最も高い点を精密化した構造です。「Pairs」は「In order」、「Each with each」（最大「At most, pairs」組）、または「Matched on」（「Property」で指定）です。
- 「Optimise to a saddle point」は、「Guesses」の各3D構造を鞍点に向けて最適化し、最適化した3D構造を出力します。「Reactant side」と「Product side」は、両方つなぐか、どちらもつながないかのどちらかです。
- 「Follow the reaction path」は、鞍点などの3D構造を受け取り、各構造から両方向に下る反応経路をたどって、経路をフレームとして持つ分子を出力します。
- 「NCI」は、各分子に、非共有結合性相互作用で色分けした面を付けます。
- 「Render」は、各分子の画像を出力します（[画像と動画](pictures)）。

「Restraints」入力を持つステップは、そこにつないだ「Restraints」または「Torsion restraints」の表の各行の拘束を適用します。該当するのは「Conformers」「Optimise」「Minimise with restraints」「Path search」「Optimise to a saddle point」です。
