// ファイル操作に必要な機能を読み込む
const fs = require('node:fs');

// parser.js の readPuzzle を読み込む
const readPuzzle = require('../parser.js');

// GitHub Issuesの投稿内容を取得する
const issue = JSON.parse(
  fs.readFileSync(process.env.POST_FILE, 'utf8')
).issue;

// Issue番号を確認する
if (!Number.isSafeInteger(issue.number) || issue.number < 1) {
  throw Error('Issue番号が不正です。');
}

// 投稿された本文から盤面データを取り出す
const data = (issue.body || '')
  .trim()
  .replace(/\r\n/g, '\n')
  .replace(/^```text\n([\s\S]*)\n```$/, '$1')
  .trim();

// 使用できる文字と文字数を確認する
if (
  data.length > 16000 ||
  !/^(?:(?:--shape|shape|irregular)\s+)?[\d,\s]+$/.test(data)
) {
  throw Error('問題データのみ入力してください。');
}

// 盤面の入力形式を確認する
readPuzzle(data);

// 保存するファイル名を決定する
const file = 'post_' + issue.number + '.txt';
const list = 'puzzles/list.txt';

// 現在の問題一覧を取得する
const old = fs.readFileSync(list, 'utf8');

// 既存の問題と重複していないか確認する
for (const row of old.split('\n')) {
  const name = row.trim().split(/\s+/)[0];

  if (!/^[\w-]+\.txt$/.test(name)) continue;

  const existing = fs.readFileSync(
    'puzzles/' + name, 'utf8'
  );

  if (
    existing.trim().replace(/\s+/g, ' ') ===
    data.replace(/\s+/g, ' ')
  ) {
    console.log('登録済みの問題です。');
    process.exit(0);
  }
}

// 問題ファイルを新規作成する
fs.writeFileSync(
  'puzzles/' + file,
  data + '\n',
  { flag: 'wx' }
);

// list.txt に問題を追加する
fs.writeFileSync(
  list,
  old.trimEnd() + '\n' +
  file + ' 投稿問題 #' + issue.number + '\n'
);

console.log('問題を追加しました。');