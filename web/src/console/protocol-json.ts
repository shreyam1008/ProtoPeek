/** Change whitespace only. A JS object round trip loses Int64 digits, duplicate keys and ordering. */
export function indentProtocolJSON(source: string, maxLength: number) {
  JSON.parse(source);
  let output = '';
  let depth = 0;
  let previous = '';
  for (const [token] of source.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s"{}[\],:]+/g)) {
    const closing = token === '}' || token === ']';
    const opened = previous === '{' || previous === '[';
    if (closing) depth--;
    if (previous === ':') output += ' ';
    else if (previous === ',' || closing !== opened) output += `\n${'  '.repeat(depth)}`;
    output += token;
    if (output.length > maxLength) return null;
    if (token === '{' || token === '[') depth++;
    previous = token;
  }
  return output;
}
