// One changed, missing, transposed or extra character in a short model word.
// Only letters are expanded. Numbers and SKU punctuation must match exactly.
export function modelPattern(value: string) {
  if (!/^[a-z]{5,18}$/i.test(value)) return new RegExp(value, "i");
  const options = [value];
  for (let i = 0; i < value.length; i++) {
    const left = value.slice(0, i),
      right = value.slice(i + 1);
    options.push(left + ".?" + right, left + "." + value.slice(i));
    if (right) options.push(left + right[0] + value[i] + right.slice(1));
  }
  return new RegExp("(?:" + options.join("|") + ")", "i");
}
