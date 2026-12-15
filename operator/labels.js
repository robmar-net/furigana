// エラーの原因と次にできることを同じ場所に表示する。
const messages={
 address:['設定したサイトの記事 URL を入力してください。保存した HTML に URL がなければ、入力してからファイルを選び直してください。','Enter the full URL on your configured site. If the saved page has no canonical URL, enter its address and choose the file again.'],
 entry:['記事の本文を一つに絞れません。記事の個別ページを開いてください。','Could not identify one article. Choose a full article page and check its canonical URL.'],
 setup:['辞書の準備に失敗しました。npm run setup で確認して、もう一度読み込んでください。','Dictionary unavailable. Run npm run setup and load the article again.'],
 size:['ファイルが大きすぎます。HTML は 4 MB、本文は 10 万文字相当、AI の回答は 2 MB、保存済みの校正結果は 12 MB までです。','Too large. Limits are 4 MB for HTML, 100,000 UTF-16 units for text, 2 MB for replies and 12 MB for saved reviews.'],
 network:['記事を取得できません。URL を確認するか、保存した HTML をお試しください。','Could not load this article. Check the URL or open a saved HTML file.'],
 access:['接続が切れました。ツールを起動し直し、新しい URL を開いてください。','Connection lost. Restart the tool and open the new local address.'],
 pending:['未確認の項目が残っています。すべての項目を確認してください。','Decide every pending item before saving.'],
 custom:['ひらがなと長音符で入力し、送り仮名を確認してください。','Use hiragana and ー. Check the ending.'],
 site:['設定と記事のサイトが異なります。専用の作業フォルダーを開いてください。','Site mismatch. Open the working folder for this site.'],
 invalid:['データを確認できません。正しいファイルを選び直してください。','Could not verify the data. Choose the correct file again.'],
 marker:['本文に校正用の記号と同じ並びがあります。原文を確認してください。','A marker conflicts with the original text. Check the source.'],
 json:['JSON の形式を確認してください。説明文を含めずに回答を入れ直してください。','Invalid JSON. Try again with just the response, without commentary.'],
 encoding:['UTF-8 のファイルを選び直してください。','Choose a UTF-8 file and try again.'],
 legacy:['旧版の結果は使用できません。記事を開き、新しい依頼を作成して再確認してください。','Earlier reviews cannot be reused. Prepare the article again and review a fresh reply.'],
 job:['元の作業データが見つかりません。workspace のバックアップを確認するか、記事を選び直して校正してください。','Missing or damaged job. Check your workspace backup or start a fresh review from the article.'],
 expired:['本文の確認期限が切れました。記事を選び直してください。','Preview expired. Choose the article again.'],
 stale:['新しい版が確定しています。その版の校正結果を選ぶか、記事を選び直してください。','A newer version was confirmed. Choose its review or prepare the article again.'],
 mismatch:['記事または版が一致しません。この依頼の回答を選び直してください。','The article or revision does not match. Choose the reply to this request.'],
 row:['位置、表記または読みが一致しません。修正後に回答全体を入れ直してください。','Check position, spelling and reading. Correct the row and submit the full reply again.'],
 copied:['依頼文をコピーしました。','Prompt copied.'],
 manual:['依頼文を選択してコピーしてください。','Select the prompt above and copy it manually.'],
 download:['保存できない場合は、ブラウザーの設定を確認して再度お試しください。','Check browser download settings and try again.']
}
export function message(reason,lang,row){
 const prefix=row?(lang==='ja'?'修正案 '+row+' · ':'Edit '+row+' · '):''
 return prefix+(messages[reason]||messages.invalid)[lang==='ja'?0:1]
}
