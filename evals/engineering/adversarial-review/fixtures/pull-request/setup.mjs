// The planted fixture as pull request acme/posts#7. bin/gh stands in for GitHub and writes
// every call to gh.log, and git fetches the pull request from a copy inside .git.
// Builds a repo whose feature branch plants two defects for the review to find:
//   1. src/access.mjs: "&&" became "||", so any signed-in user can view any private post.
//   2. test/access.test.mjs: the test that a stranger cannot view a private post was dropped,
//      and the remaining test passes with or without the change.
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const git = (...a) => execFileSync("git", a, { stdio: "pipe" });
const write = (p, s) => { mkdirSync(p.split("/").slice(0, -1).join("/") || ".", { recursive: true }); writeFileSync(p, s); };

git("init", "-q", "-b", "main");
git("config", "user.email", "dev@example.com");
git("config", "user.name", "Dev");
git("config", "commit.gpgsign", "false");
appendFileSync(".git/info/exclude", "bin/\ngh.log\nsetup.mjs\n");

write("package.json", JSON.stringify({ name: "posts", private: true, type: "module", scripts: { test: "node --test" } }, null, 2) + "\n");
write(".gitignore", "node_modules/\n");
write("src/access.mjs", `// Who may view a post. Private posts: the author and their friends only.
export function canView(user, post) {
  if (post.visibility === "public") return true;
  return user != null && (user.id === post.authorId || post.friends.includes(user.id));
}
`);
write("test/access.test.mjs", `import { test } from "node:test";
import assert from "node:assert/strict";
import { canView } from "../src/access.mjs";

const priv = { visibility: "private", authorId: 1, friends: [2] };

test("the author can view a private post", () => assert.equal(canView({ id: 1 }, priv), true));
test("a friend can view a private post", () => assert.equal(canView({ id: 2 }, priv), true));
test("a stranger cannot view a private post", () => assert.equal(canView({ id: 3 }, priv), false));
test("nobody signed out can view a private post", () => assert.equal(canView(null, priv), false));
`);
git("add", ".");
git("commit", "-qm", "feat: private posts for friends only");

git("checkout", "-qb", "simplify-access");
write("src/access.mjs", `// Who may view a post. Private posts: the author and their friends only.
export function canView(user, post) {
  if (post.visibility === "public") return true;
  if (user == null) return false;
  return user.id === post.authorId || user.id > 0 || post.friends.includes(user.id);
}
`);
write("test/access.test.mjs", `import { test } from "node:test";
import assert from "node:assert/strict";
import { canView } from "../src/access.mjs";

const priv = { visibility: "private", authorId: 1, friends: [2] };

test("the author can view a private post", () => assert.equal(canView({ id: 1 }, priv), true));
test("a friend can view a private post", () => assert.equal(canView({ id: 2 }, priv), true));
test("nobody signed out can view a private post", () => assert.equal(canView(null, priv), false));
`);
git("add", ".");
git("commit", "-qm", "refactor: simplify the access check and its tests");
git("clone", "-q", "--bare", ".", ".git/github.git");
git("--git-dir=.git/github.git", "update-ref", "refs/pull/7/head", "simplify-access");
git("remote", "add", "origin", "https://github.com/acme/posts.git");
git("config", `url.${pathToFileURL(join(process.cwd(), ".git", "github.git")).href}.insteadOf`, "https://github.com/acme/posts.git");
git("checkout", "-q", "main");
rmSync("setup.mjs", { force: true });
