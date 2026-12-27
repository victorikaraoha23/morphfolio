import test from "node:test";
import assert from "node:assert/strict";
import { parseJsonObjectResponse } from "../src/lib/ai/parse-json-output.mjs";

test("parses a plain JSON object", () => {
  assert.deepEqual(parseJsonObjectResponse('{"title":"Portfolio","pages":[]}'), {
    title: "Portfolio", pages: []
  });
});

test("parses JSON wrapped in a Markdown fence", () => {
  assert.deepEqual(parseJsonObjectResponse('```json\n{"title":"Portfolio"}\n```'), {
    title: "Portfolio"
  });
});

test("extracts one complete JSON object after harmless provider prose", () => {
  assert.deepEqual(parseJsonObjectResponse('Here is the requested JSON:\n{"title":"A {careful} portfolio","ok":true}\nDone.'), {
    title: "A {careful} portfolio", ok: true
  });
});

test("rejects empty, truncated, array and malformed responses", () => {
  for (const value of ["", "   ", "{\"title\":", "[1,2,3]", "not json", "{title: 'Portfolio'}"]) {
    assert.throws(() => parseJsonObjectResponse(value), SyntaxError);
  }
});
