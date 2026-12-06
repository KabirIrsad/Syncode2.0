// Languages the Run button supports: Syncode language -> onlinecompiler.io compiler id.
// Full list of compiler ids: https://onlinecompiler.io/docs/compilers
export const COMPILERS = {
  javascript: "nodejs-24",
  typescript: "typescript-deno",
  python: "python-3.14",
  java: "openjdk-25",
  cpp: "g++-15",
  c: "gcc-15",
  csharp: "dotnet-csharp-10",
  go: "go-1.26",
  rust: "rust-1.93",
  php: "php-8.5",
  ruby: "ruby-4.0",
  kotlin: "kotlin-2.4",
  swift: "swift-6.4",
  dart: "dart-3.13",
  perl: "perl-5.44",
  lua: "lua-5.5",
  bash: "bash-5.2",
  rscript: "r-4.6",
};

export const SUPPORTED_LANGUAGES = Object.keys(COMPILERS);

export const MAX_CODE_LENGTH = 100 * 1024; // 100 KB of source code
export const MAX_STDIN_LENGTH = 16 * 1024; // 16 KB of program input
