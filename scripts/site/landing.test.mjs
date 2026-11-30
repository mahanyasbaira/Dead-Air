// Feature: skeleton, tasks 6.3 to 6.6 (Req 6.3 to 6.10). Example checks on the landing and 404 pages.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f) => readFileSync(new URL(`../../site/${f}`, import.meta.url), "utf8");
const html = read("index.html");
const notFound = read("404.html");
const css = read("site.css");
const text = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
const all = (s, re) => [...s.matchAll(re)];

describe("landing page structure", () => {
  it("has lang, title, a main landmark, a skip link and no script", () => {
    expect(html).toMatch(/<html lang="en">/);
    expect(html).toMatch(/<title>[^<]+<\/title>/);
    expect(html).toMatch(/<main id="main"/);
    expect(html).toContain('href="#main"');
    expect(html).not.toMatch(/<script/i);
  });
});

describe("Req 6.3 to 6.6: copy and actions", () => {
  it("has exactly the headline and the subline", () => {
    const h1 = all(html, /<h1>([\s\S]*?)<\/h1>/g);
    expect(h1).toHaveLength(1);
    expect(text(h1[0][1])).toBe("Practise your first RA duty night before it happens.");
    const sub = all(html, /<p class="sub">([\s\S]*?)<\/p>/g);
    expect(sub).toHaveLength(1);
    expect(text(sub[0][1])).toBe("Ten minutes of calls, knocks and texts, then a replay of what you knew at each choice.");
  });

  it("has one primary action to /night-desk/", () => {
    const primary = all(html, /<a class="primary" href="([^"]+)">([^<]+)<\/a>/g);
    expect(primary).toHaveLength(1);
    expect(primary[0][1]).toBe("/night-desk/");
    expect(primary[0][2]).toBe("Practise a duty night (10 min)");
    expect(all(html, /class="primary"/g)).toHaveLength(1);
  });

  it("links Dead Air and the kit in the repository", () => {
    expect(html).toContain('<a href="/dead-air/">The same kit, over sound: Dead Air</a>');
    expect(html).toMatch(/<a href="https:\/\/github\.com\/[^"]+\/packages\/hindsight">How it's built: the Hindsight kit<\/a>/);
  });

  it("carries no status lines", () => {
    for (const w of [/in progress/i, /no playable/i, /prototype/i, /coming soon/i]) expect(text(html)).not.toMatch(w);
  });
});

describe("Req 6.7: self-hosted fonts", () => {
  it("declares Plex Sans 400 and 500 and Plex Mono 400 from /fonts/, each with font-display swap", () => {
    const faces = all(css, /@font-face\s*{([^}]*)}/g).map((m) => m[1]);
    expect(faces).toHaveLength(3);
    for (const f of faces) {
      expect(f).toMatch(/font-display:\s*swap/);
      expect(f).toMatch(/url\("\/fonts\/IBMPlex[A-Za-z-]+\.woff2"\)/);
    }
    expect(faces.join()).toMatch(/"IBM Plex Mono"/);
    expect(css).toMatch(/font-family:\s*"IBM Plex Sans"/);
  });

  it("both pages use the stylesheet and reference no external host for assets", () => {
    for (const page of [html, notFound]) {
      expect(page).toContain('<link rel="stylesheet" href="/site.css" />');
      for (const m of all(page, /<(?:link|script|img)[^>]+(?:href|src)="([^"]+)"/g)) expect(m[1]).toMatch(/^\//);
    }
    expect(css).not.toMatch(/https?:\/\//);
  });
});

describe("Req 6.8 and 6.9: one notice, grid and still", () => {
  it("states the practice notice once, inside the footer", () => {
    expect(html.match(/does not replace your organisation's own training/g)).toHaveLength(1);
    const footer = html.match(/<footer[^>]*>([\s\S]*?)<\/footer>/);
    expect(footer?.[1]).toContain("does not replace your organisation's own training");
  });

  it("puts text in columns 1 to 6 and the still in 7 to 12, stacked under 720 px", () => {
    expect(css).toMatch(/grid-template-columns:\s*repeat\(12,/);
    expect(css).toMatch(/\.copy\s*{[^}]*grid-column:\s*1 \/ 7/);
    expect(css).toMatch(/\.still\s*{[^}]*grid-column:\s*7 \/ 13/);
    const narrow = css.match(/@media \(max-width: 719px\)\s*{([\s\S]*?)\n}/);
    expect(narrow?.[1]).toMatch(/\.copy, \.still\s*{\s*grid-column:\s*1 \/ -1/);
  });

  it("has one still with a caption as its text equivalent and exactly one loss line", () => {
    const fig = all(html, /<figure class="still">([\s\S]*?)<\/figure>/g);
    expect(fig).toHaveLength(1);
    expect(fig[0][1]).toMatch(/<svg[^>]+role="img"[^>]+aria-labelledby="still-caption"/);
    expect(fig[0][1]).toMatch(/<figcaption id="still-caption">[^<]{40,}<\/figcaption>/);
    expect(all(fig[0][1], /class="r-loss"/g)).toHaveLength(1);
    expect(css).toMatch(/\.r-loss\s*{[^}]*stroke:\s*var\(--loss\)/);
  });

  it("uses only the steering's type scale", () => {
    const sizes = new Set(all(css, /font-size:\s*(\d+)px/g).map((m) => Number(m[1])));
    for (const s of sizes) expect([13, 15, 18, 24, 40, 72]).toContain(s);
  });
});

describe("Req 6.10: 404 page", () => {
  it("is styled like the landing page and links home", () => {
    expect(notFound).toMatch(/<html lang="en">/);
    expect(notFound).toMatch(/<title>[^<]+<\/title>/);
    expect(all(notFound, /<h1>/g)).toHaveLength(1);
    expect(notFound).toMatch(/<a class="primary" href="\/">[^<]+<\/a>/);
    expect(notFound).not.toMatch(/<script/i);
  });
});
