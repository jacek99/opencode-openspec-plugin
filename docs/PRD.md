# OpenCode OpenSpec Plugin Requirements

This plugin is supposed to provide native integration with OpenSpec directly into
the OpenCode UI.

It should tell the user

* what OpenSpec proposals are currently active in this repo (i.e. not archived)
* which OpenSpec proposal is the most current one (by newest date/time created or modified on any of the OpenSpec markdown files)
* show the state of each proposal (Explore if only proposal.md is present, Propose if all 4 files are present, Apply if it least 1 task from tasks.md is flagged as complete)
* show the progress status of every Apply phase under each proposal: show an X/Y progress bar (where X is number of completed tasks vs total number of tasks
in taskss.md). Show yellow color on the progress bar if in progress, show green if completed and ready to archive
* if sidebar is closed, show (UI space permittting) the name of the most recent OpenSpec proposal in the status bar at the bottom of OpenCode TUI
* the sidebar panel should be collapsible to take less space if necessary, similar to
the OpenCode Quota plugin

* there should be an overview page available as a manual command invocation,
in OpenCode. This could be invoked by user if sidebar is hidden and
there is not much room in the status bar
