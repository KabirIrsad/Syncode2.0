// Limits and settings used across the collaboration service.

export const ROLES = ["owner", "editor", "viewer"];
export const JOINABLE_ROLES = ["editor", "viewer"]; // roles that can be given to members

export const MAX_MEMBERS_PER_ROOM = 50;
export const MAX_CODE_LENGTH = 100 * 1024; // 100 KB of source code
export const MAX_MESSAGE_LENGTH = 2000;
export const MESSAGES_PAGE_SIZE = 50;

export const AUTOSAVE_DELAY_MS = 1500; // debounce for code auto-save
export const WHITEBOARD_SAVE_DELAY_MS = 2000;
export const AUTO_SNAPSHOT_INTERVAL_MS = 2 * 60 * 1000; // at most one automatic version every 2 minutes
export const MAX_SNAPSHOTS_PER_ROOM = 30;

export const DEFAULT_CODE = "// Welcome to Syncode! Start coding here.\n";
export const DEFAULT_LANGUAGE = "javascript";

// Languages a room can be switched to. Running code is handled by the execution
// service, which has its own copy of this list with the runtime details.
export const SUPPORTED_LANGUAGES = [
  "javascript",
  "typescript",
  "python",
  "java",
  "cpp",
  "c",
  "csharp",
  "go",
  "rust",
  "php",
  "ruby",
  "kotlin",
  "swift",
  "dart",
  "perl",
  "lua",
  "bash",
  "rscript",
];
