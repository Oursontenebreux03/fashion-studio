/** Vérifie que chaque texte passé à tr("…") possède une traduction anglaise. */
import fs from "node:fs";
import ts from "typescript";

const files = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));
const parse = (f) => ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

const known = new Set();
const readKeys = (n) => {
  if (ts.isPropertyAssignment(n) && ts.isStringLiteral(n.name)) known.add(n.name.text);
  ts.forEachChild(n, readKeys);
};
readKeys(parse("src/lib/i18n/en.ts"));

const missing = [];
for (const f of files("src").filter((f) => !f.startsWith("src/lib/i18n/"))) {
  const sf = parse(f);
  const visit = (n) => {
    if (ts.isCallExpression(n) && n.expression.getText(sf) === "tr" && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0]) && !known.has(n.arguments[0].text))
      missing.push(`${f} : ${n.arguments[0].text}`);
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
console.log(missing.length ? `Textes sans traduction :\n${missing.join("\n")}` : `${known.size} traductions, aucun texte oublié.`);
process.exit(missing.length ? 1 : 0);
