# Furigana in six steps

[日本語](guide-ja.md) · [Setup, hosting and recovery](runbook-en.md)

Start the local editor with `npm start` and choose **English**. This example uses the original story 雨の駅 and a sample chat reply. The screenshots show the running editor and reader.

## 1. Check the article

Load an article URL or open saved HTML. Check the title, address and text. The request includes 澪 as context. The manual reading みお stays local. Choose **I can share this article** only when you have permission to share the material.

![Check the article](images/article-en.png)

## 2. Attach one file

Choose **Download request**. Attach the TXT in your usual AI chat. Choose **Copy prompt** and paste the short prompt in the same chat. Changing the language also changes the prompt and the opening and closing instructions. You control when to share the attachment.

![Attach one file](images/request-en.png)

## 3. Choose the reading in context

Open the reply file or paste its JSON. In 赤い傘が一本, choose **Use suggestion** for いっぽん. Nothing is preselected. For 昨日 and 傘 we chose **Keep original**. You can also omit a reading or type it in hiragana. Even a reply without edits can leave items to check. Save becomes available when the pending count reaches zero.

![Choose the reading in context](images/review-en.png)

## 4. Keep one approved JSON

Choose **Save corrections** and check Downloads. Even with zero edits, put only the final JSON for this post into `corrections/`. Back it up with `workspace/`. To reopen it, use **Open HTML or saved review** on the first screen.

![Keep one approved JSON](images/saved-en.png)

## 5. Build the reading files

Run `npm run build -- --base-url https://static.example.org/furigana/` with your public directory URL. Upload only the contents of `dist/` and install the printed footer tag. Replace the tag after a reader update. When the sample opens, the only ruby is the author’s original reading for 澪.

![Build the reading files](images/reader-off.png)

## 6. Check the reader toggle

Choose **ふりがなを表示**. The reading いっぽん appears over 一本. Choose **ふりがなを隠す** to hide automatic readings while retaining the manual ruby for 澪. Check a real phone after installation.

![Check the reader toggle](images/reader-on.png)

[Return to the runbook](runbook-en.md) · [Credits and versions](credits.md) · [MIT](../LICENSE) · robmar / Robert Maron
