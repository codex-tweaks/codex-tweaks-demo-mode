import test from "node:test";
import assert from "node:assert/strict";

import { isDemoModeRendererLocation } from "./renderer-scope.js";

test("runs on the main Codex renderer", () => {
  assert.equal(isDemoModeRendererLocation("app://-/index.html"), true);
});

test("does not modify pet overlays or unrelated renderers", () => {
  assert.equal(
    isDemoModeRendererLocation(
      "app://-/index.html?initialRoute=%2Favatar-overlay",
    ),
    false,
  );
  assert.equal(
    isDemoModeRendererLocation("app://-/avatar-overlay-composition-surface.html"),
    false,
  );
  assert.equal(isDemoModeRendererLocation("https://example.com/"), false);
  assert.equal(isDemoModeRendererLocation("not a url"), false);
});
