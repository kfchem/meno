# 化合物名やSMILESから構造式を挿入する

Quick AddにSMILESか化合物名を入力すると、ダブルクリックした位置に構造式が挿入されます。多くの化合物名はMenoだけで読み取れますが、PubChemで検索することもできます。検索する場合は、PubChemプラグインを追加します（追加は一度だけです）。

1. {#settings} 右上の歯車をクリックします。設定が別のタブで開きます。
2. {#plugins} 「Plugins」を選びます。
3. {#add} 「PubChem」までスクロールし、その右にある「Add」を選びます。プラグインが取得され、一度だけセットアップされます。すでに「Added」と表示されている場合は、次の手順に進みます。
4. {#back} 「Workspace」タブをクリックして、キャンバスに戻ります。
5. {#open-quick-add} キャンバスの空白部分をダブルクリックします。アイコンの列が開きます。
6. {#type-smiles} SMILESを入力します。ここでは`CC(=O)Oc1ccccc1C(=O)O`と入力します。入力を始めるとアイコンの下に入力欄が開き、その下の「SMILES」の行に、読み取った分子式が表示されます。
7. {#put-down-smiles} Enterを押します。ダブルクリックした位置に構造式が挿入されます。
8. {#open-quick-add-again} キャンバスの別の空白部分をダブルクリックします。
9. {#type-name} 化合物名を入力します。ここでは`morphine`と入力します。
10. {#look-up} 入力欄の下にある「Look up “morphine” at PubChem」を選びます。
11. {#allow} 初回は「Look names up at pubchem.ncbi.nlm.nih.gov, for PubChem?」という確認画面が表示されます。「Allow」を選びます。送信されるのは、検索する名前だけです。
12. {#let-go} キャンバスの空白部分をクリックします。2つの構造式が並んで表示されます。
