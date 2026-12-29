// Reverse the lines of a text file, byte for byte.
//
// The work is done on raw bytes, never on decoded text, so every byte of
// every line survives exactly as it was: a leading byte-order mark, a
// carriage return anywhere in a line, NUL and other control characters,
// combining marks, characters outside the basic plane, and the spaces or
// tabs at either end of a line. Only the byte 0x0A ends a line; no other
// character is treated as a line separator, and nothing is trimmed,
// normalised or repaired.
//
// Line rules, from the brief:
//   - an empty file has no lines and gives an empty answer;
//   - a newline at the end of the file ends its last line, and no further
//     empty line follows it;
//   - a last line with no newline after it is still a line, and in the
//     answer it gets a newline like every other line.
//
// So "a\nb" and "a\nb\n" both give "b\na\n", "\n" gives "\n" (one empty
// line), "a\n\n" gives "\na\n" (an empty line, then "a"), and "" gives "".
//
// Method: one forward scan records where each line starts, using the
// Buffer's own byte search, then the answer is assembled back to front
// into a single pre-sized Buffer. That is linear in the size of the file
// and in the number of lines: no line is ever inserted at the front of a
// list, no buffer is regrown per line, and the answer is written once.

import { readFileSync, writeFileSync, writeSync, readdirSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const NEWLINE = 0x0a;

function reverseLines(data) {
  if (data.length === 0) {
    return Buffer.alloc(0);
  }

  const endsWithNewline = data[data.length - 1] === NEWLINE;

  // Record the byte offset where each line begins. A newline that is the
  // file's last byte ends the last line instead of starting a new one, so
  // a start is only recorded when a byte follows the newline.
  const starts = [0];
  let searchFrom = 0;
  for (;;) {
    const at = data.indexOf(NEWLINE, searchFrom);
    if (at === -1) {
      break;
    }
    if (at + 1 < data.length) {
      starts.push(at + 1);
    }
    searchFrom = at + 1;
  }

  // The answer holds the same bytes as the input, plus one newline when
  // the input's last line had none. Pre-filling with newlines means each
  // line only needs its own bytes copied in; the separator after it is
  // already in place, including after empty lines.
  const answer = Buffer.alloc(data.length + (endsWithNewline ? 0 : 1), NEWLINE);

  let writeAt = 0;
  for (let i = starts.length - 1; i >= 0; i -= 1) {
    const start = starts[i];
    let end;
    if (i + 1 < starts.length) {
      // The byte just before the next line starts is this line's newline.
      end = starts[i + 1] - 1;
    } else if (endsWithNewline) {
      end = data.length - 1;
    } else {
      end = data.length;
    }
    if (end > start) {
      data.copy(answer, writeAt, start, end);
    }
    writeAt += end - start + 1;
  }

  return answer;
}

function runFromArgument(path) {
  const answer = reverseLines(readFileSync(path));
  if (answer.length > 0) {
    writeSync(1, answer);
  }
}

function runFromInputDirectory() {
  // The grader starts the program with no argument: the one file in
  // /input is the case, and the answer goes to /output with the same id.
  // Sorted, so the choice is the same on every run even if the directory
  // ever held more than the one case file the grader promises.
  const names = readdirSync("/input").sort();
  let inputName = null;
  for (const name of names) {
    if (name.endsWith(".in")) {
      inputName = name;
      break;
    }
  }
  if (inputName === null) {
    throw new Error("no .in file in /input");
  }
  const id = inputName.slice(0, inputName.length - ".in".length);
  const answer = reverseLines(readFileSync(join("/input", inputName)));
  mkdirSync("/output", { recursive: true });
  // Written synchronously, and the empty answer is written too, so the
  // file is complete before the program ends.
  writeFileSync(join("/output", id + ".out"), answer);
}

const argument = process.argv[2];
if (argument !== undefined) {
  runFromArgument(argument);
} else {
  runFromInputDirectory();
}
