/**
 *
 *	@Project: @cldmv/git-embedded
 *	@Filename: tests/deinit.test.vitest.mjs
 *	@Date: 2026-12-10T00:00:00-08:00 (1797000000)
 *	@Author: Nate Corcoran <CLDMV>
 *	@Email: <Shinrai@users.noreply.github.com>
 *	-----
 *	@Last modified by: Nate Corcoran <CLDMV> (Shinrai@users.noreply.github.com)
 *	@Last modified time: 2026-12-10T00:00:00-08:00 (1797000000)
 *	-----
 *	@Copyright: Copyright (c) 2013-2026 Catalyzed Motivation Inc. All rights reserved.
 *
 */

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { getApi } from "./_setup.mjs";

const PACKAGE_HOOKS = ["post-checkout", "post-merge", "post-rewrite", "reference-transaction", "pre-push"];
const tmpRoots = [];

function mkTmp(prefix = "git-embedded-deinit-") {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
	tmpRoots.push(dir);
	return dir;
}

function git(args, cwd) {
	const res = spawnSync("git", args, { cwd, encoding: "utf8" });
	if (res.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${res.stderr || res.stdout}`);
	return (res.stdout || "").trim();
}

function advice(repo) {
	const res = spawnSync("git", ["config", "--local", "--get", "advice.addEmbeddedRepo"], { cwd: repo, encoding: "utf8" });
	return res.status === 0 ? res.stdout.trim() : null;
}

function makeRepo() {
	const repo = path.join(mkTmp(), "repo");
	git(["init", "-b", "main", repo]);
	fs.writeFileSync(path.join(repo, "README.md"), "hi");
	git(["add", "."], repo);
	git(["commit", "-m", "init"], repo);
	return { repo, gitDir: path.join(repo, ".git") };
}

function silence() {
	vi.spyOn(console, "log").mockImplementation(() => {});
	vi.spyOn(console, "error").mockImplementation(() => {});
	vi.spyOn(process.stdout, "write").mockImplementation(() => true);
}

let originalEnv;
let originalCwd;
let api;

beforeAll(async () => {
	api = await getApi();
});

beforeEach(() => {
	originalEnv = { ...process.env };
	originalCwd = process.cwd();
	process.env.GIT_CONFIG_GLOBAL = os.platform() === "win32" ? "NUL" : "/dev/null";
	process.env.GIT_CONFIG_SYSTEM = os.platform() === "win32" ? "NUL" : "/dev/null";
	process.env.GIT_AUTHOR_NAME = "test";
	process.env.GIT_AUTHOR_EMAIL = "test@example.com";
	process.env.GIT_COMMITTER_NAME = "test";
	process.env.GIT_COMMITTER_EMAIL = "test@example.com";
	process.env.XDG_STATE_HOME = mkTmp("git-embedded-state-");
	process.env.XDG_CONFIG_HOME = mkTmp("git-embedded-config-");
});

afterEach(() => {
	try {
		process.chdir(originalCwd);
	} catch {
		// ignore
	}
	for (const k of Object.keys(process.env)) delete process.env[k];
	Object.assign(process.env, originalEnv);
	vi.restoreAllMocks();
	while (tmpRoots.length) {
		try {
			fs.rmSync(tmpRoots.pop(), { recursive: true, force: true });
		} catch {
			// ignore
		}
	}
});

describe("api.cli.deinit", () => {
	it("undoes init: removes the hooks and restores advice.addEmbeddedRepo", async () => {
		const { repo, gitDir } = makeRepo();
		process.chdir(repo);
		silence();
		await api.cli.init.run({});
		expect(advice(repo)).toBe("false");
		for (const name of PACKAGE_HOOKS) expect(fs.existsSync(path.join(gitDir, "hooks", name))).toBe(true);

		await api.cli.deinit.run({});

		expect(advice(repo)).toBeNull();
		for (const name of PACKAGE_HOOKS) expect(fs.existsSync(path.join(gitDir, "hooks", name))).toBe(false);
	});

	it("leaves a deliberately set advice value alone", async () => {
		const { repo } = makeRepo();
		git(["config", "--local", "advice.addEmbeddedRepo", "true"], repo);
		process.chdir(repo);
		silence();
		await api.cli.deinit.run({});
		expect(advice(repo)).toBe("true");
	});

	it("refuses outside a git repository and exits 2", async () => {
		process.chdir(mkTmp());
		silence();
		vi.spyOn(process, "exit").mockImplementation((code) => {
			throw new Error(`process.exit(${code})`);
		});
		await expect(api.cli.deinit.run({})).rejects.toThrow(/process\.exit\(2\)/);
	});
});

describe("api.cli.uninstallHooks advice restore", () => {
	it("restores advice.addEmbeddedRepo when it is still false", async () => {
		const { repo, gitDir } = makeRepo();
		api.install.hooks("install", gitDir);
		git(["config", "--local", "advice.addEmbeddedRepo", "false"], repo);
		process.chdir(repo);
		silence();
		await api.cli.uninstallHooks.run();
		expect(advice(repo)).toBeNull();
	});

	it("does not unset a non-false value", async () => {
		const { repo, gitDir } = makeRepo();
		api.install.hooks("install", gitDir);
		git(["config", "--local", "advice.addEmbeddedRepo", "true"], repo);
		process.chdir(repo);
		silence();
		await api.cli.uninstallHooks.run();
		expect(advice(repo)).toBe("true");
	});
});

describe("api.install.advice.restore", () => {
	it("reports restored, unchanged, or kept", () => {
		const { repo } = makeRepo();
		process.chdir(repo);
		expect(api.install.advice.restore()).toBe("unchanged");
		git(["config", "--local", "advice.addEmbeddedRepo", "false"], repo);
		expect(api.install.advice.restore()).toBe("restored");
		git(["config", "--local", "advice.addEmbeddedRepo", "true"], repo);
		expect(api.install.advice.restore()).toBe("kept");
	});
});
