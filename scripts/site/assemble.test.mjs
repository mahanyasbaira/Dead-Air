// Feature: skeleton, tasks 6.1, 6.4 and 6.6. Assembly on a temp directory. Landing copy checks: landing.test.mjs.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { assemble, assembleSite, SITE_FONTS } from "./assemble.mjs";

const script = fileURLToPath(new URL("./assemble.mjs", import.meta.url));
const dirs = [];
function fixture(skip) {
  const root = mkdtempSync(join(tmpdir(), "assemble-"));
  dirs.push(root);
  for (const d of ["site", "apps/night-desk/dist", "apps/dead-air/dist"]) {
    if (d === skip) continue;
    mkdirSync(join(root, d, "assets"), { recursive: true });
    writeFileSync(join(root, d, "index.html"), d);
    writeFileSync(join(root, d, "assets/a.js"), "x");
  }
  if (skip !== SITE_FONTS.from) {
    mkdirSync(join(root, SITE_FONTS.from), { recursive: true });
    for (const f of SITE_FONTS.files) writeFileSync(join(root, SITE_FONTS.from, f), f);
  }
  return root;
}
afterEach(() => { while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true }); });

describe("assemble", () => {
  it("copies all three parts and replaces a stale dist", () => {
    const root = fixture();
    mkdirSync(join(root, "dist"));
    writeFileSync(join(root, "dist/stale.txt"), "old");
    assemble(root);
    expect(readFileSync(join(root, "dist/index.html"), "utf8")).toBe("site");
    expect(readFileSync(join(root, "dist/night-desk/index.html"), "utf8")).toBe("apps/night-desk/dist");
    expect(readFileSync(join(root, "dist/dead-air/assets/a.js"), "utf8")).toBe("x");
    expect(existsSync(join(root, "dist/stale.txt"))).toBe(false);
  });
  it("writes a scoped sw.js into each app and none at the root", () => {
    const root = fixture();
    writeFileSync(join(root, "apps/dead-air/dist/assets/a.js.map"), "{}");
    assemble(root);
    const dead = readFileSync(join(root, "dist/dead-air/sw.js"), "utf8");
    const night = readFileSync(join(root, "dist/night-desk/sw.js"), "utf8");
    expect(dead).toContain('"base": "/dead-air/"');
    expect(dead).toContain('"/dead-air/assets/a.js"');
    expect(dead).not.toContain("a.js.map");
    expect(dead).not.toContain("night-desk");
    expect(night).toContain('"base": "/night-desk/"');
    expect(night).not.toContain("dead-air");
    expect(existsSync(join(root, "dist/sw.js"))).toBe(false);
    expect(dead).not.toContain("/sw.js");
  });
  it("names the missing index.html and leaves dist untouched", () => {
    const root = fixture("apps/dead-air/dist");
    mkdirSync(join(root, "dist"));
    writeFileSync(join(root, "dist/keep.txt"), "k");
    expect(() => assemble(root)).toThrow(/apps\/dead-air\/dist\/index\.html/);
    expect(existsSync(join(root, "dist/keep.txt"))).toBe(true);
  });
  it("CLI exits 1 and names the file when a part is missing", () => {
    const code = `import { main } from ${JSON.stringify(script)}; process.exitCode = main(process.argv[1]);`;
    const run = (root) => spawnSync(process.execPath, ["--input-type=module", "-e", code, root], { encoding: "utf8" });
    const bad = run(fixture("site"));
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("site/index.html");
    expect(run(fixture()).status).toBe(0);
  });
});

describe("site fonts and 404", () => {
  it("copies the Plex files and OFL.txt into dist/fonts", () => {
    const root = fixture();
    assemble(root);
    for (const f of SITE_FONTS.files) expect(readFileSync(join(root, "dist/fonts", f), "utf8")).toBe(f);
    expect(SITE_FONTS.files).toContain("OFL.txt");
  });

  it("names a missing font file and leaves dist untouched", () => {
    const root = fixture(SITE_FONTS.from);
    mkdirSync(join(root, "dist"));
    writeFileSync(join(root, "dist/keep.txt"), "k");
    expect(() => assemble(root)).toThrow(/apps\/night-desk\/public\/fonts\/IBMPlexSans-Regular\.woff2/);
    expect(existsSync(join(root, "dist/keep.txt"))).toBe(true);
  });

  it("every /fonts/ and root-relative URL in the real site pages resolves after assembly", () => {
    const repo = fileURLToPath(new URL("../../", import.meta.url));
    const out = mkdtempSync(join(tmpdir(), "site-"));
    dirs.push(out);
    assembleSite(repo, out);
    expect(existsSync(join(out, "404.html"))).toBe(true);
    const text = ["index.html", "404.html", "site.css"].map((f) => readFileSync(join(out, f), "utf8")).join("\n");
    const local = [...text.matchAll(/(?:href="|url\(")(\/[^"#]*)/g)].map((m) => m[1]).filter((u) => !u.endsWith("/"));
    expect(local).toContain("/fonts/IBMPlexSans-Regular.woff2");
    expect(local).toContain("/site.css");
    for (const u of local) expect(existsSync(join(out, u)), u).toBe(true);
  });
});
