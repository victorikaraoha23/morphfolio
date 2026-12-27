"use client";

import { Search } from "lucide-react";

export function WorkspaceCommandTrigger() {
  return (
    <button type="button" className="workspace-command-trigger" onClick={() => window.dispatchEvent(new Event("morphfolio:open-command"))}>
      <Search size={15} aria-hidden="true" /><span>Search</span><kbd>⌘ K</kbd>
    </button>
  );
}
