// 3. 問題文を読み込む
function readPuzzle(text) {
    const cellWidth = 60;
    const radius = cellWidth / Math.sqrt(3);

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

if(typeof module != 'undefined') {
    module.exports = readPuzzle;
}