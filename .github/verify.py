"""Web版と同じ parser.js で入力を読み、ZDD solver の解数を分類する。"""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
MAX_CELLS = 100
DEFAULT_SOLVER = ROOT / "TdZdd-private/apps/hexnumberlink_zdd_iregular/hexnumberlink_zdd"

# Issue本文は標準入力からデータとして渡す。
PARSE = r"""
const fs = require('node:fs');
const readPuzzle = require('./parser.js');
try {
  const board = readPuzzle(fs.readFileSync(0, 'utf8'));
  process.stdout.write(JSON.stringify(board));
} catch {
  process.exitCode = 2;
}
"""

def read_board(body):
    data = body.strip().replace('\r\n', '\n')
    block = re.fullmatch(r'```text\n(.*)\n```', data, re.S)
    if block:
        data = block[1].strip()
    if len(data) > 16000 or not re.fullmatch(
        r'(?:(?:--shape|shape|irregular)\s+)?[0-9,\s]+', data
    ):
        raise ValueError
    result = subprocess.run(['node', '-e', PARSE], cwd=ROOT, input=data,
                            text=True, capture_output=True, timeout=5,
                            env={'PATH': os.defpath + ':' + os.getenv('PATH', '')})
    if result.returncode == 2:
        raise ValueError
    result.check_returncode()
    return json.loads(result.stdout)

def solver_input(board):
    cells = board['cells']
    pairs = [[] for _ in range(board['pairCount'])]
    rows = max(c['row'] for c in cells)
    cols = max(c['column'] for c in cells)
    lines = [f'irregular {rows} {cols} {len(pairs)} {len(cells)}']
    for cell in cells:
        pos = f"{cell['row']} {cell['column']}"
        lines.append(pos)
        if cell['pair'] is not None:
            pairs[cell['pair']].append(pos)
    lines.extend(' '.join(pair) for pair in pairs)
    return '\n'.join(lines) + '\n'

def verify(body, solver, timeout=60):
    try:
        board = read_board(body)
    except ValueError:
        return {'status': 'invalid'}
    info = {'cells': len(board['cells']), 'pairs': board['pairCount']}
    if info['cells'] > MAX_CELLS:
        return dict(info, status='unsupported')
    with tempfile.TemporaryDirectory() as folder:
        puzzle = Path(folder) / 'puzzle.txt'
        puzzle.write_text(solver_input(board), encoding='utf-8')
        start = time.monotonic()
        for relaxed in (False, True):
            flags = ['--allow-unused'] if relaxed else []
            rule = 'unused cells allowed' if relaxed else 'all cells covered'
            remaining = timeout - (time.monotonic() - start)
            try:
                result = subprocess.run(
                    [str(solver.resolve()), '--max', '0', *flags, str(puzzle)],
                    cwd=folder, capture_output=True, text=True,
                    timeout=max(0, remaining), env={'PATH': os.defpath})
            except subprocess.TimeoutExpired:
                return dict(info, status='timeout', seconds=timeout)
            info['seconds'] = round(time.monotonic() - start, 4)
            match = re.search(r'^#solutions[ \t]*=[ \t]*([0-9]+)[ \t]*$', result.stdout, re.M)
            if result.returncode or not match or 'Rule = ' + rule not in result.stdout.splitlines():
                return dict(info, status='error')
            count = int(match[1])
            info['solutions_allow_unused' if relaxed else 'solutions'] = count
            if count == 0:
                # 全マス使用の解は、未使用マスを許可しても必ず残る。
                return dict(info, status='error' if relaxed else 'unsolvable')
            if count > 1:
                return dict(info, status='nonunique')
        return dict(info, status='unique')

if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('input', type=Path, help='盤面txt または --issue 指定時はIssueのJSON')
    cli.add_argument('--issue', action='store_true')
    cli.add_argument('--solver', type=Path, default=DEFAULT_SOLVER)
    args = cli.parse_args()
    try:
        body = args.input.read_text(encoding='utf-8')
        if args.issue:
            issue = json.loads(body)
            body = issue.get('issue', issue).get('body') or ''
        answer = verify(body, args.solver)
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, AttributeError):
        answer = {'status': 'error'}
    print(json.dumps(answer))
    raise SystemExit(1 if answer['status'] == 'error' else 0)
