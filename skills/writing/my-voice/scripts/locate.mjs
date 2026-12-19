#!/usr/bin/env node
// Prints the folder that holds the my-voice profile (profile.md and samples/).
//
// Usage: node locate.mjs [--for-write]
//
// The folder is $MY_VOICE_DIR when set, else ~/.agents/my-voice (%USERPROFILE%\.agents\my-voice
// on Windows). It sits outside every skills folder on purpose: installs and updates replace a
// skill's folder, and the profile must survive them. It is data, never a skill.
//
// Without --for-write: prints the folder and exits 0 if profile.md exists there, else prints the
// folder and exits 1 (no profile yet).
// With --for-write: creates the folder and copies references/profile-template.md to profile.md
// when there is no profile yet, then prints the folder. An existing profile is never touched.
//
// Exit: 0 = printed, 1 = no profile yet (read only), 2 = usage error, 3 = the copy failed,
// 4 = this environment cannot run it.

import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkNode, checkWritable, limitation, preflight } from "./lib/preflight.mjs";

preflight(checkNode(18));

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--for-write")) {
  console.error("usage: locate.mjs [--for-write]");
  process.exit(2);
}
const FOR_WRITE = args[0] === "--for-write";

let HOME = "";
try {
  HOME = homedir();
} catch {
  HOME = "";
}

const env = process.env.MY_VOICE_DIR;
if (!env && !HOME) {
  preflight(
    limitation(
      "no home folder and no MY_VOICE_DIR",
      "the profile lives in ~/.agents/my-voice unless MY_VOICE_DIR says otherwise",
      "Set MY_VOICE_DIR to a folder for the profile and run it again.",
    ),
  );
}
const DIR = resolve(env || join(HOME, ".agents", "my-voice"));
const PROFILE = join(DIR, "profile.md");

const isFile = (p) => {
  try {
    return statSync(p).isFile();
  } catch {
    return false;
  }
};

if (isFile(PROFILE)) {
  console.log(DIR);
  process.exit(0);
}

if (!FOR_WRITE) {
  console.error(`no profile yet at ${PROFILE}`);
  console.log(DIR);
  process.exit(1);
}

preflight(checkWritable(DIR, "the profile is created there so it survives skill installs and updates"));
const TEMPLATE = fileURLToPath(new URL("../references/profile-template.md", import.meta.url));
try {
  mkdirSync(DIR, { recursive: true });
  copyFileSync(TEMPLATE, PROFILE);
} catch (e) {
  console.error(`error: could not create ${PROFILE}: ${e.message}`);
  process.exit(3);
}
console.error(`created an empty profile at ${PROFILE}`);
console.log(DIR);
