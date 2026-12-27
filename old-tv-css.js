// PostCSS plugin: fallbacks for the Chromium 66 engine in Android 9 TVs, which
// has no clamp()/min()/max(), svh/dvh units or flexbox gap. Newer browsers use
// the original declarations and ignore everything added here.
import { globSync, readFileSync } from "node:fs";

const splitArguments = (text) => text.split(/,(?![^(]*\))/).map((part) => part.trim());

export function simplify(value) {
  const match = /\b(clamp|min|max)\(/.exec(value);
  if (!match) return value.replace(/(\d)[sd]v([hw])\b/g, "$1v$2");
  const start = match.index + match[0].length;
  let end = start;
  for (let depth = 1; depth; end += 1) {
    if (value[end] === "(") depth += 1;
    else if (value[end] === ")") depth -= 1;
  }
  const options = splitArguments(value.slice(start, end - 1));
  const choice =
    match[1] === "clamp"
      ? options[1]
      : options.find((option) => /^[\d.]+px$/.test(option)) || options[0];
  return simplify(value.slice(0, match.index) + choice + value.slice(end));
}

// Themes and media queries often change only `gap`, so remember which
// selectors are flex containers anywhere in the app.
function findFlexContainers() {
  const containers = new Map();
  for (const file of globSync("src/**/*.css")) {
    const css = readFileSync(file, "utf8").replace(/\/\*[^]*?\*\//g, "");
    for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/display:\s*(inline-)?flex/.test(body)) continue;
      for (const selector of selectors.split(","))
        containers.set(selector.trim(), {
          column: /flex-direction:\s*column/.test(body),
          wrap: /flex-wrap:\s*wrap/.test(body),
        });
    }
  }
  return containers;
}

export default function oldTvCss() {
  const containers = findFlexContainers();
  return {
    postcssPlugin: "old-tv-css",
    Once(root, { AtRule, Rule }) {
      root.walkDecls((declaration) => {
        const value = simplify(declaration.value);
        if (value !== declaration.value) declaration.cloneBefore({ value });
      });
      root.walkRules((rule) => {
        const last = (property) =>
          rule.nodes.filter((node) => node.prop === property).pop()?.value;
        const child = (suffix, declarations) =>
          new Rule({
            selector: rule.selectors
              .map((selector) => `${selector} > ${suffix}`)
              .join(", "),
          }).append(...declarations);
        // Flex gap cannot be detected directly; inset arrived three versions later.
        const addFallback = (...rules) =>
          rule.after(
            new AtRule({ name: "supports", params: "not (inset: 0)" }).append(...rules),
          );

        // Buttons ignore display: grid there, which leaves their icon on the left.
        if (last("display") === "grid" && last("place-items") === "center")
          addFallback(child("svg", [{ prop: "margin", value: "0 auto" }]));

        const gap = last("gap");
        const container = containers.get(rule.selectors[0]);
        if (!gap || !container || last("display")?.includes("grid")) return;
        const [row, column = row] = simplify(gap).split(/\s+(?![^(]*\))/);
        if (container.wrap)
          addFallback(
            child("*", [
              { prop: "margin-right", value: column },
              { prop: "margin-bottom", value: row },
            ]),
          );
        else if (container.column)
          addFallback(child("* + *", [{ prop: "margin-top", value: row }]));
        else
          addFallback(
            child("* + *", [{ prop: "margin-left", value: column }]),
            // An icon next to bare text; both sides keep icon-only buttons centred.
            child("svg:only-child", [
              { prop: "margin", value: `0 calc(${column} / 2)` },
            ]),
          );
      });
    },
  };
}
