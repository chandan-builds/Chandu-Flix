import test from "node:test";
import assert from "node:assert/strict";
import { simplify } from "./old-tv-css.js";

test("old TV fallbacks replace unsupported CSS functions and units", () => {
  assert.equal(simplify("clamp(4rem, 6.8vw, 7.1rem)"), "6.8vw");
  assert.equal(simplify("max(760px, 93svh)"), "760px");
  assert.equal(simplify("min(56svh, 56.25vw)"), "56vh");
  assert.equal(simplify("min(100%, 360px)"), "360px");
  assert.equal(simplify("max(5%, calc((100vw - 1380px) / 2))"), "5%");
  assert.equal(
    simplify("400 clamp(2rem, 3vw, 3rem)/1.15 var(--font)"),
    "400 3vw/1.15 var(--font)",
  );
});

test("old TV fallbacks leave supported values alone", () => {
  for (const value of ["20px", "repeat(6, minmax(0, 1fr))", "calc((100% - 60px) / 4)"])
    assert.equal(simplify(value), value);
});
