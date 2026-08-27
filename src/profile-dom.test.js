import test from "node:test";
import assert from "node:assert/strict";

import { DEMO_PROFILE } from "./demo-data.js";
import { applyProfileContentIfChanged } from "./profile-dom.js";

test("does not rewrite unchanged demo profile content", () => {
  const attributes = new Map([["src", "real-avatar.png"]]);
  const nameElement = { textContent: "Real User" };
  const imageElement = {
    getAttribute(name) {
      return attributes.get(name) ?? null;
    },
    setAttribute(name, value) {
      attributes.set(name, value);
    },
  };

  assert.equal(
    applyProfileContentIfChanged(nameElement, imageElement, DEMO_PROFILE),
    2,
  );
  assert.equal(nameElement.textContent, "Alex Chen");
  assert.equal(attributes.get("src"), DEMO_PROFILE.profileImageUrl);
  assert.equal(
    applyProfileContentIfChanged(nameElement, imageElement, DEMO_PROFILE),
    0,
  );
});
