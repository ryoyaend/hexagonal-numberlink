// 1. 数字の色
const colors = [
  '#00877b', '#d45e33', '#7255b4', '#237ab3', '#ad4673',
  '#728828', '#a67210', '#514790', '#26716a'
];

function getColor(index) {
  if (index < colors.length) return colors[index];

  // 10番以降は色相をずらして色を作ります。
  return `hsl(${index * 137 % 360} 60% 40%)`;
}

// 2. ゲームの状態
// HTML の id を使って、表示したい場所やボタンを取得します。
function byId(id) {
  return document.getElementById(id);
}

const board = byId('board');
const menu = byId('choice');
const dialog = byId('modal');
const cellWidth = 60;
const radius = cellWidth / Math.sqrt(3);

let cells = [];       // 盤面に存在するマス
let paths = [];       // paths[0] は数字1の線が通るマスを順番に並べた配列
let undoStack = [];   // 一手戻すために保存した線の一覧
let drag = null;      // ドラッグ中だけ、操作している線の情報を入れる
let puzzleText = '';  // 現在の問題の元データ

// 3. 問題文を読み込む
function readPuzzle(text) {
  // 空白や改行で区切り、先頭から順に読みます。
  const words = text.trim().split(/\s+/);
  const grid = new Map();
  let rows, columns, pairCount;

  function readNumber() {
    const word = words.shift();
    if (!/^\d+$/.test(word) || Number(word) < 1) {
      throw Error('正の整数を入力してください。数値の不足も確認してください。');
    }
    return Number(word);
  }

  function addCell(row, column) {
    const key = `${row},${column}`;
    if (row > rows || column > columns || grid.has(key)) {
      throw Error('マスが重複しているか範囲外です。');
    }

    // ソルバーと同じように、偶数行を右へ半マスずらします。
    let x = column * cellWidth;
    if (row % 2 === 0) x += cellWidth / 2;
    const y = row * radius * 1.5;
    grid.set(key, { row, column, x, y, pair: null });
  }

  if (words[0] === '--shape' || words[0] === 'shape' || words[0].includes(',')) {
    // 簡易形式では各行のマス数から盤面を作ります。
    if (!words[0].includes(',')) words.shift();
    const lengths = (words.shift() || '').split(',').map(Number);
    if (lengths.length > 80 || lengths.some(n => !Number.isInteger(n) || n < 1 || n > 80)) {
      throw Error('行数と各行のマス数は1〜80にしてください。');
    }
    rows = lengths.length;
    columns = Math.max(...lengths);
    pairCount = words.length / 4;

    for (let row = 1; row <= rows; row++) {
      const length = lengths[row - 1];
      const offset = Math.floor((columns - length) / 2);
      for (let column = 1; column <= length; column++) {
        addCell(row, column + offset);
      }
    }
  } else {
    const irregular = words[0] === 'irregular';
    if (irregular) words.shift();
    rows = readNumber();
    columns = readNumber();
    pairCount = readNumber();
    if (rows > 80 || columns > 80) throw Error('行数と列数の上限は80です。');

    if (irregular) {
      // 不規則盤面では、存在するマスだけを読みます。
      const cellCount = readNumber();
      for (let i = 0; i < cellCount; i++) {
        addCell(readNumber(), readNumber());
      }
    } else {
      // 長方形ではすべての行と列の組み合わせを使います。
      for (let row = 1; row <= rows; row++) {
        for (let column = 1; column <= columns; column++) {
          addCell(row, column);
        }
      }
    }
  }

  // 1ペアにつき「行 列 行 列」の4個の数値が必要です。
  if (!Number.isInteger(pairCount) || pairCount < 1 || words.length !== pairCount * 4) {
    throw Error('ペア数と座標の個数を確認してください。');
  }
  for (let i = 0; i < pairCount; i++) {
    for (let end = 0; end < 2; end++) {
      const row = readNumber();
      const column = readNumber();
      const cell = grid.get(`${row},${column}`);
      if (!cell || cell.pair !== null) {
        throw Error(`ペア${i + 1}の座標が重複しているか盤面外です。`);
      }
      cell.pair = i;
    }
  }
  return { cells: Array.from(grid.values()), pairCount };
}

function loadPuzzle(text) {
  const puzzle = readPuzzle(text);
  cells = puzzle.cells;
  paths = Array.from({ length: puzzle.pairCount }, () => []);
  undoStack = [];
  drag = null;
  puzzleText = text;

  // 盤面の上下左右に余白を付けて、全体が見えるようにします。
  const xs = cells.map(cell => cell.x);
  const ys = cells.map(cell => cell.y);
  const left = Math.min(...xs) - 38;
  const top = Math.min(...ys) - 42;
  const width = Math.max(...xs) + 38 - left;
  const height = Math.max(...ys) + 42 - top;
  board.setAttribute('viewBox', [left, top, width, height].join(' '));
  byId('size').textContent = `${cells.length} マス ・ ${paths.length} ペア`;
  render();
}

// 4. 盤面を描く。SVG は図形をブラウザに表示するための形式です。
function drawHexagon(cell) {
  const corners = [];
  // 中心の周りを60度ずつ回り、6個の頂点を求めます。
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    const x = cell.x + radius * Math.sin(angle);
    const y = cell.y + radius * Math.cos(angle);
    corners.push(`${x},${y}`);
  }
  return `<polygon points="${corners.join(' ')}" fill="#fffefa" stroke="#b5c9bf" stroke-width="1.25"/>`;
}

function drawLine(path, index) {
  const points = path.map(cell => `${cell.x},${cell.y}`);
  return `<polyline points="${points.join(' ')}" stroke="${getColor(index)}"
            fill="none" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function drawNumber(cell) {
  const number = cell.pair + 1;
  const fontSize = number >= 100 ? 13 : 20;
  return `
    <circle cx="${cell.x}" cy="${cell.y}" r="21" fill="${getColor(cell.pair)}"/>
    <text x="${cell.x}" y="${cell.y + 7}" text-anchor="middle"
          style="font-size:${fontSize}px">${number}</text>`;
}

function render() {
  // 後で描いたものが手前に来るので、数字を最後に描きます。
  let drawing = '';
  for (const cell of cells) drawing += drawHexagon(cell);
  paths.forEach((path, index) => {
    if (path.length >= 2) drawing += drawLine(path, index);
  });
  for (const cell of cells) {
    if (cell.pair !== null) drawing += drawNumber(cell);
  }
  board.innerHTML = drawing;
  updateProgress();
}

// 5. 進み具合とクリア判定
function isConnected(path) {
  // 別の数字には進めないため、終点が数字なら接続完了です。
  return path.length >= 2 && path.at(-1).pair !== null;
}

function updateProgress() {
  const connected = paths.filter(isConnected).length;
  // 数字のあるマスは最初から使用済みです。空白だったマスだけを加算します。
  let used = paths.length * 2;
  let badges = '';
  paths.forEach((path, index) => {
    used += path.filter(cell => cell.pair === null).length;
    const color = getColor(index);
    if (isConnected(path)) {
      badges += `<span style="background:${color};color:white">✓</span>`;
    } else {
      badges += `<span style="color:${color};background:#eef3ef">${index + 1}</span>`;
    }
  });

  byId('dots').innerHTML = badges;
  byId('count').textContent = `${connected} / ${paths.length}`;
  byId('used').textContent = `${used} / ${cells.length}`;
  byId('bar').value = used / cells.length;
  byId('undo').disabled = undoStack.length === 0;

  const remaining = paths.length - connected;
  const empty = cells.length - used;
  const cleared = remaining === 0 && empty === 0;
  byId('win').hidden = !cleared;

  if (cleared) {
    byId('status').textContent = 'クリア！';
  } else if (remaining === 0) {
    byId('status').textContent = `あと ${empty} マス使いましょう`;
  } else {
    byId('status').textContent = `残り ${remaining} ペア`;
  }
}

// 6. 線を引く操作
function getCellAtPointer(event) {
  // 画面上の位置を、拡大・縮小される前のSVGの座標に変換します。
  const pointer = new DOMPoint(event.clientX, event.clientY);
  const point = pointer.matrixTransform(board.getScreenCTM().inverse());
  return cells.find(cell => Math.hypot(cell.x - point.x, cell.y - point.y) <= cellWidth / 2);
}

function areNeighbors(a, b) {
  // 隣のマスまでの中心間距離は60。小数の丸め誤差を考慮します。
  const distance = Math.hypot(a.x - b.x, a.y - b.y);
  return a !== b && distance < cellWidth + 1;
}

// 押す。数字から引き直すか、既存の線の途中から再開します。
function startDrawing(event) {
  if (drag || event.button !== 0) return;
  const cell = getCellAtPointer(event);
  if (!cell) return;

  let index = cell.pair;
  if (index === null) {
    index = paths.findIndex(path => path.includes(cell));
    if (index === -1) return;
  }

  board.setPointerCapture(event.pointerId);
  drag = { pointerId: event.pointerId, index, before: paths.slice() };

  if (cell.pair !== null) {
    paths[index] = [cell];
  } else {
    const path = paths[index];
    paths[index] = path.slice(0, path.indexOf(cell) + 1);
  }
  render();
}

// 動かす。隣のマスに入るたびに、線を1マス伸ばすか戻します。
function extendLine(event) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const next = getCellAtPointer(event);
  const path = paths[drag.index];
  if (!next || !areNeighbors(path.at(-1), next)) return;

  // 直前のマスに戻った場合は、末尾を1個削除します。
  if (next === path.at(-2)) {
    path.pop();
    render();
    return;
  }

  if (isConnected(path)) return;
  if (next.pair !== null && next.pair !== drag.index) return;
  if (paths.some(line => line.includes(next))) return;

  // 先端以外にも隣接するなら、その部分を飛ばして短くできるため禁止します。
  const earlierCells = path.slice(0, -1);
  if (earlierCells.some(cell => areNeighbors(cell, next))) {
    byId('status').textContent = '同じ線が隣り合っています';
    return;
  }

  path.push(next);
  render();
}

// 離す。ドラッグ1回を「一手」として扱います。
function finishDrawing(event) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const index = drag.index;
  if (paths[index].length === 1) paths[index] = [];

  const oldPath = drag.before[index];
  const newPath = paths[index];
  const changed = oldPath.length !== newPath.length ||
    oldPath.some((cell, i) => cell !== newPath[i]);
  if (changed) undoStack.push(drag.before);

  drag = null;
  render();
}

function cancelDrawing(event) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  paths = drag.before;
  drag = null;
  render();
}

// 7. HTMLの操作と関数を結び付ける
board.onpointerdown = startDrawing;
board.onpointermove = extendLine;
board.onpointerup = finishDrawing;
board.onpointercancel = cancelDrawing;
board.onlostpointercapture = cancelDrawing;

byId('undo').onclick = function () {
  if (drag || undoStack.length === 0) return;
  paths = undoStack.pop();
  render();
};

byId('clearAll').onclick = function () {
  if (drag || paths.every(path => path.length === 0)) return;
  undoStack.push(paths);
  paths = paths.map(() => []);
  render();
};

byId('edit').onclick = function () {
  byId('source').value = puzzleText;
  byId('file').value = '';
  byId('error').textContent = '';
  dialog.showModal();
};

byId('closeBtn').onclick = function () {
  dialog.close();
};

byId('file').onchange = async function (event) {
  const file = event.target.files[0];
  if (file) byId('source').value = await file.text();
};

byId('apply').onclick = function () {
  try {
    loadPuzzle(byId('source').value);
    requestNumber++;
    currentFile = '';
    menu.value = '';
    byId('message').textContent = '';
    dialog.close();
  } catch (error) {
    byId('error').textContent = error.message;
  }
};

// 8. 問題一覧と各問題を別々のファイルから読み込む
let currentFile = '';
let requestNumber = 0;
const message = byId('message');

// GitHub Pages やローカルサーバーからファイルを取得します。
async function readWebFile(name) {
  const response = await fetch('puzzles/' + encodeURIComponent(name), { cache: 'no-cache' });
  if (!response.ok) throw Error(name + ' が読み込めません。');
  return response.text();
}

// HTMLを直接開いた場合は、ユーザーが選んだフォルダー内のファイルを使います。
let readFile = readWebFile;

async function selectPuzzle(name) {
  // 素早く問題を切り替えたとき、古い通信結果で盤面を上書きしないようにします。
  const request = ++requestNumber;
  message.textContent = '問題を読み込んでいます…';
  try {
    const text = await readFile(name);
    if (request !== requestNumber) return;
    loadPuzzle(text);
    currentFile = name;
    menu.value = name;
    message.textContent = '';
  } catch (error) {
    if (request !== requestNumber) return;
    menu.value = currentFile;
    message.textContent = name + ' を確認してください。' + error.message;
  }
}

async function loadList(reader) {
  const request = ++requestNumber;
  try {
    const text = await reader('list.txt');
    if (request !== requestNumber) return;

    // 1行につき「ファイル名 表示名」。空行と # で始まる行は無視します。
    const options = [];
    for (const line of text.split('\n')) {
      const entry = line.trim();
      if (!entry || entry.startsWith('#')) continue;
      const [name, ...title] = entry.split(/\s+/);
      if (!/^[a-zA-Z0-9_-]+\.txt$/.test(name) || name === 'list.txt') {
        throw Error('ファイル名を確認してください。' + name);
      }
      const label = title.join(' ') || name;
      const number = String(options.length + 1).padStart(2, '0');
      options.push(new Option(number + '　' + label, name));
    }
    if (!options.length) throw Error('list.txt に問題を登録してください。');

    readFile = reader;
    currentFile = '';
    menu.length = 1; // 先頭の「カスタム」だけ残す
    for (const option of options) menu.add(option);
    menu.disabled = false;
    await selectPuzzle(options[0].value);
  } catch (error) {
    if (request === requestNumber) message.textContent = error.message;
  }
}

menu.onchange = function () {
  selectPuzzle(menu.value);
};

byId('folder').onchange = function (event) {
  const files = new Map();
  for (const file of event.target.files) {
    if (file.webkitRelativePath.split('/').length === 2) files.set(file.name, file);
  }
  loadList(function (name) {
    if (!files.has(name)) throw Error(name + ' が見つかりません。puzzles を選んでください。');
    return files.get(name).text();
  });
  event.target.value = '';
};

// 起動時の処理
menu.disabled = true;
if (location.protocol === 'file:') {
  byId('local').hidden = false;
  message.textContent = 'フォルダーを選ぶか「盤面を指定」から1問開いてください。';
} else {
  loadList(readWebFile);
}
