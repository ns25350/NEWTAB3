# NEWTAB3

現在時刻と7限分の時間割を表示する新しいタブです。背景は常に白で、端末の日時に合わせて表示し、授業中の行をLiquid Glassで示します。休み時間はガラスが消え、次の授業の開始時にその行に広がります。

## 操作

時間割の左右の矢印で日付を移動します。別の日を見ているときは、中央の日付を押すと今日に戻ります。右上の「…」から次の操作ができます。

- **時間割を編集**で、表示しているクラスと曜日の科目をこのブラウザに保存します。7欄をすべて空にして保存すると配信内容に戻ります。
- **クラスと授業時間**で、クラスと50分・45分授業を選びます。旧版の有効な自由設定も引き継ぎます。
- **秒の目盛りを表示**で時計下の60本の目盛りを表示・非表示にできます。
- **時間割を更新**で配信データを再取得します。手入力した科目は上書きしません。

科目は従来の Firebase の `timetable.json` から読み、30分間キャッシュします。手入力、配信データの順に優先し、どちらもない場合は各限の開始・終了時刻だけを表示します。授業時刻の表示は授業の実施を保証するものではありません。取得状況はメニュー内で確認できます。手入力内容は外部に送信しません。拡張機能と公開ページの保存領域は別です。

## 利用方法

ビルド済みのファイルを同梱しています。

- Chrome拡張として使う場合は、`chrome://extensions` の「デベロッパー モード」を有効にし、「パッケージ化されていない拡張機能を読み込む」から `manifest.json` のあるフォルダを指定します。
- GitHub Pagesではリポジトリ直下を公開します。拡張機能のインストールは不要です。初回読み込みでキャッシュが完了すると、通信できなくても画面を開けます。

## 開発

Node.js 22.13以降、Python 3、Chromiumを使用します。主な編集対象は `src/app.jsx`、`src/style.css`、`core.js` です。ビルドした `app.js` と `style.css` を一緒にコミットしてください。

```sh
git submodule update --init .design-rules
npm ci
npm run build
npm test
python3 -m http.server 8008 --bind 127.0.0.1
```

サーバーを起動したまま、別のターミナルで同じディレクトリから `npm run test:ui` を実行します。既定では `/usr/bin/chromium` と `http://127.0.0.1:8008/` を使います。必要に応じて `CHROMIUM_PATH` と `NEWTAB_TEST_URL` で変更できます。テスト内では時間割の応答を再現します。

## Liquid Glass

[Liquid Glass UI](https://github.com/bilalgursen/liquid-glass/tree/eb79ea775ff7f099145a2731c4468dc756337fbf) の [スキル](.agents/skills/liquid-glass/SKILL.md) と、[Menu](https://liquidglass.onemorethink.dev/docs/menu)・[Button Group](https://liquidglass.onemorethink.dev/docs/button-group)・Dialog に必要な原本を同梱しています。コンポーネントは `src/components/liquid-glass/` に無改変で収録し、WebGL 2 が使えない場合は同ライブラリのフォールバックを使用します。

[MITライセンス](LICENSE) · [同梱ライブラリ](THIRD_PARTY_NOTICES.txt) · [Inter](assets/Inter-LICENSE.txt)
