/**
 *
 *	@Project: @cldmv/git-embedded
 *	@Filename: src/api/cli/deinit.mjs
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

import { self } from "@cldmv/slothlet/runtime";

export const spec = {
	command: "deinit",
	description:
		"Undo init for the current repo: remove git-embedded's hooks from .git/hooks and restore the 'embedded git repository' advice. Leaves other hooks and the global dispatcher untouched.",
	examples: ["$ git-embedded deinit"]
};

export async function run() {
	await self.cli.uninstallHooks.run();
}

export default { spec, run };
