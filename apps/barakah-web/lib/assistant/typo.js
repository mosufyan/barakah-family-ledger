/** One slip in a word of five letters or more, two in a long one. The card shows the real name before anything is saved. */
export function isTypo(typed, word) {
  const most = Math.min(typed.length, word.length) >= 9 ? 2 : 1;
  if (Math.min(typed.length, word.length) < 5 || typed[0] !== word[0] || /\d/.test(typed + word)) return false;
  let before = Array.from({ length: word.length + 1 }, (_, n) => n);
  let twoBefore = [];
  for (let i = 1; i <= typed.length; i++) {
    const row = [i];
    for (let k = 1; k <= word.length; k++) {
      row[k] = Math.min(before[k] + 1, row[k - 1] + 1, before[k - 1] + (typed[i - 1] === word[k - 1] ? 0 : 1));
      if (i > 1 && k > 1 && typed[i - 1] === word[k - 2] && typed[i - 2] === word[k - 1]) row[k] = Math.min(row[k], twoBefore[k - 2] + 1);
    }
    twoBefore = before;
    before = row;
  }
  return before[word.length] <= most;
}
