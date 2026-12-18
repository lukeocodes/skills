#!/usr/bin/env node
// Lists the instrumentation tools installed on this machine, by kind of claim.
//
// Usage: node scripts/tools.mjs [coverage|profile|resources|syscalls|network|all]
//
// Output, one line per tool found on PATH:
//   <kind>\t<tool>\t<what it shows>
// A kind with nothing installed prints:
//   <kind>\tnone\t<what to install on this OS>
// Exit: 0 ok, 2 usage, 4 limitation.

import { OS, PLATFORM, nodeOk, preflight, which } from "./lib/env.mjs";

preflight([nodeOk()]);

const ALL = ["windows", "macos", "linux"];
const UNIX = ["macos", "linux"];
// [kind, command, OSes it exists on, what it shows]
const TOOLS = [
  ["coverage", "coverage", ALL, "Python line coverage: python -m coverage run ..."],
  ["coverage", "pytest", ALL, "pytest --cov (needs pytest-cov)"],
  ["coverage", "c8", ALL, "Node V8 coverage"],
  ["coverage", "nyc", ALL, "Node coverage (Istanbul)"],
  ["coverage", "vitest", ALL, "vitest --coverage"],
  ["coverage", "cargo-llvm-cov", ALL, "Rust coverage"],
  ["coverage", "go", ALL, "go test -cover / -coverprofile"],
  ["coverage", "dotnet-coverage", ALL, ".NET coverage"],
  ["profile", "py-spy", ALL, "Sampling profiler for a running Python process"],
  ["profile", "scalene", UNIX, "Python CPU, GPU and memory profiler"],
  ["profile", "node", ALL, "node --cpu-prof / --heap-prof"],
  ["profile", "go", ALL, "go tool pprof"],
  ["profile", "dotnet-trace", ALL, ".NET runtime traces"],
  ["profile", "samply", ALL, "Sampling profiler"],
  ["profile", "perf", ["linux"], "Linux CPU profiler"],
  ["profile", "valgrind", ["linux"], "Memory and call profiling"],
  ["profile", "xctrace", ["macos"], "Instruments from the command line"],
  ["profile", "wpr", ["windows"], "Windows Performance Recorder (ETW)"],
  ["resources", "nvidia-smi", ALL, "GPU memory, utilisation, processes"],
  ["resources", "top", UNIX, "CPU and memory per process"],
  ["resources", "htop", UNIX, "CPU and memory per process"],
  ["resources", "ps", UNIX, "Process list with CPU, memory, threads"],
  ["resources", "vmstat", ["linux"], "Memory, swap, run queue"],
  ["resources", "vm_stat", ["macos"], "Memory statistics"],
  ["resources", "iostat", UNIX, "Disk throughput and wait"],
  ["resources", "tasklist", ["windows"], "Process list with memory"],
  ["resources", "typeperf", ["windows"], "Performance counters (CPU, memory, disk)"],
  ["syscalls", "strace", ["linux"], "System calls of a process"],
  ["syscalls", "ltrace", ["linux"], "Library calls of a process"],
  ["syscalls", "bpftrace", ["linux"], "eBPF tracing"],
  ["syscalls", "dtruss", ["macos"], "System calls (needs System Integrity Protection changes)"],
  ["syscalls", "fs_usage", ["macos"], "Filesystem and syscall activity (needs sudo)"],
  ["syscalls", "dtrace", UNIX, "DTrace probes"],
  ["syscalls", "procmon", ["windows"], "Sysinternals Process Monitor: file, registry, process activity"],
  ["network", "curl", ALL, "curl -w timing for HTTP requests"],
  ["network", "tcpdump", UNIX, "Packet capture"],
  ["network", "lsof", UNIX, "Open files and sockets per process"],
  ["network", "ss", ["linux"], "Socket statistics"],
  ["network", "netstat", ALL, "Socket statistics"],
  ["network", "pktmon", ["windows"], "Built-in packet monitor"],
];

const HINTS = {
  coverage: { windows: "pip install coverage, or npm i -D c8", macos: "pip install coverage, or npm i -D c8", linux: "pip install coverage, or npm i -D c8" },
  profile: { windows: "pip install py-spy; wpr ships with Windows 10 and later", macos: "pip install py-spy; xctrace ships with Xcode", linux: "pip install py-spy; perf from your distro's linux-tools package" },
  resources: { windows: "tasklist and typeperf ship with Windows", macos: "top and vm_stat ship with macOS", linux: "procps (top, vmstat) and sysstat (iostat) from your distro" },
  syscalls: { windows: "Process Monitor from Microsoft Sysinternals", macos: "fs_usage ships with macOS (needs sudo)", linux: "strace from your distro" },
  network: { windows: "pktmon and netstat ship with Windows", macos: "tcpdump and lsof ship with macOS", linux: "iproute2 (ss) and tcpdump from your distro" },
};

const KINDS = ["coverage", "profile", "resources", "syscalls", "network"];
const arg = process.argv[2] || "all";
if (arg !== "all" && !KINDS.includes(arg)) {
  console.error(`usage: node scripts/tools.mjs [${KINDS.join("|")}|all]`);
  process.exit(2);
}

for (const kind of arg === "all" ? KINDS : [arg]) {
  const found = TOOLS.filter(([k, cmd, oses]) => k === kind && oses.includes(OS) && which(cmd));
  const seen = new Set();
  for (const [, cmd, , what] of found) {
    if (seen.has(cmd)) continue;
    seen.add(cmd);
    console.log(`${kind}\t${cmd}\t${what}`);
  }
  if (found.length === 0) console.log(`${kind}\tnone\tnothing installed on ${PLATFORM}; ${HINTS[kind][OS] || "see your OS documentation"}`);
}
