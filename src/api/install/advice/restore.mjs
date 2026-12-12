/**
 *
 *	@Project: @cldmv/git-embedded
 *	@Filename: src/api/install/advice/restore.mjs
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

import { context } from "@cldmv/slothlet/runtime";

/**
 * Undo the `advice.addEmbeddedRepo=false` that `init` writes to the repo's local config.
 *
 * Only a local value of exactly `false` is removed, since that is what `init` sets; any other value was set on purpose and stays.
 *
 * @returns {"restored"|"unchanged"|"kept"} `restored` when the setting was unset, `unchanged` when no local value exists (or git could not be asked), `kept` when a non-false value was left alone.
 */
export default function restore() {
	const { spawnSync } = context;
	const get = spawnSync("git", ["config", "--local", "--get", "advice.addEmbeddedRepo"], { encoding: "utf8" });
	if (get.status !== 0) return "unchanged";
	if (String(get.stdout).trim() !== "false") return "kept";
	const unset = spawnSync("git", ["config", "--local", "--unset", "advice.addEmbeddedRepo"], { encoding: "utf8" });
	/* v8 ignore next -- git can refuse the unset (e.g. a read-only config file); not reproducible in the suite */
	return unset.status === 0 ? "restored" : "unchanged";
}
