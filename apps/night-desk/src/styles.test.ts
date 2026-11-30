import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const raw = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
const css = raw.replace(/\/\*[\s\S]*?\*\//g, "");

describe("styles.css", () => {
  it("has the dark appearance under prefers-color-scheme", () => {
    expect(css).toMatch(/@media \(prefers-color-scheme: dark\)\s*{\s*:root\s*{[^}]*--paper:\s*#141311/);
  });

  it("turns every transition and animation off under reduced motion", () => {
    const block = css.match(/@media \(prefers-reduced-motion: reduce\)\s*{([\s\S]*?})\s*}/)?.[1] ?? "";
    expect(block).toMatch(/transition:\s*none/);
    expect(block).toMatch(/animation:\s*none/);
  });

  it("uses no gradient, blur, glow or shadow", () => {
    expect(css).not.toMatch(/gradient/i);
    expect(css).not.toMatch(/backdrop-filter/i);
    expect(css).not.toMatch(/(?:^|[;{\s])filter\s*:/i);
    expect(css).not.toMatch(/text-shadow/i);
    for (const m of css.matchAll(/box-shadow\s*:([^;}]*)/gi)) {
      // One hairline of elevation at most: 0 offset-blur, 1 px or less, no blur.
      expect(m[1]?.trim(), "box-shadow").toMatch(/^(none|0 [01]px 0 (0 )?var\(--grey-3\))$/);
    }
  });

  it("keeps radius to 2 px on controls and 0 on surfaces", () => {
    for (const m of css.matchAll(/border-radius\s*:\s*([^;}]*)/g)) {
      expect(m[1]?.trim()).toBe("var(--radius-control)");
    }
  });

  it("uses only sizes from the scale", () => {
    for (const m of css.matchAll(/font-size\s*:\s*([^;}]*)/g)) {
      const v = m[1]?.trim() ?? "";
      expect(v, "font-size").toMatch(/^var\(--fs-(13|15|18|24|40|72)\)$/);
    }
  });

  it("has a 720 px media query that makes the night screen one column, actions first", () => {
    const block = css.match(/@media \(max-width: 719px\)\s*{([\s\S]*?)\n}/)?.[1] ?? "";
    expect(block, "the 720 px query").not.toBe("");
    expect(block).toMatch(/\.night\s*{[^}]*grid-template-columns:\s*1fr;/);
    expect(block).toMatch(/\.night\s*{[^}]*grid-template-areas:\s*"head"\s*"act"\s*"reached"/);
    expect(block).toMatch(/main\s*{[^}]*padding:[^;]*calc\(var\(--s\) \* 2\)/);
    expect(block).toMatch(/\.actions-list \.cost\s*{[^}]*grid-column:\s*2/);
  });
  it("lays the night screen out in document order at 720 px and wider: actions left, Reached you right", () => {
    expect(css).toMatch(/\.night\s*{[^}]*grid-template-areas:\s*"head head"\s*"act reached"/);
  });
  it("gives the night screen no fixed height and no inner scroll", () => {
    for (const m of css.matchAll(/(^|})\s*([^{}@]*\.night\b[^{}]*){([^}]*)}/g)) {
      expect(m[3], m[2]).not.toMatch(/(^|[;\s])(height|max-height)\s*:/);
      expect(m[3], m[2]).not.toMatch(/overflow/);
    }
    expect(css).not.toMatch(/overflow-y\s*:\s*auto/);
  });
  it("gives buttons a 44 px touch target", () => {
    expect(css).toMatch(/\nbutton\s*{[^}]*min-height:\s*44px/);
    expect(css).toMatch(/\.facts label\s*{[^}]*min-height:\s*44px/);
  });
  it("draws no outline on the clock heading under programmatic focus, and fixes the progress line to the viewport", () => {
    expect(css).toMatch(/h1\[tabindex="-1"\]:focus\s*{\s*outline:\s*none;?\s*}/);
    expect(css).toMatch(/\.progress\s*{[^}]*position:\s*fixed;[^}]*left:\s*0;[^}]*right:\s*0/);
  });
  it("styles checkboxes as 16 px ink squares", () => {
    expect(css).toMatch(/input\[type="checkbox"\]\s*{[^}]*appearance:\s*none;[^}]*width:\s*16px;\s*height:\s*16px;\s*border:\s*1px solid var\(--ink\)/);
  });
  it("keeps the 2 px ink focus outline", () => {
    expect(css).toMatch(/:focus-visible\s*{\s*outline:\s*2px solid var\(--ink\)/);
  });
});
