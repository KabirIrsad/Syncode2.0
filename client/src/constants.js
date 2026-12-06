// Languages a room can use. Each one runs on onlinecompiler.io (see the execution service).
export const LANGUAGES = [
  { id: "javascript", label: "JavaScript", monaco: "javascript" },
  { id: "typescript", label: "TypeScript", monaco: "typescript" },
  { id: "python", label: "Python 3", monaco: "python" },
  { id: "java", label: "Java", monaco: "java" },
  { id: "cpp", label: "C++", monaco: "cpp" },
  { id: "c", label: "C", monaco: "c" },
  { id: "csharp", label: "C#", monaco: "csharp" },
  { id: "go", label: "Go", monaco: "go" },
  { id: "rust", label: "Rust", monaco: "rust" },
  { id: "php", label: "PHP", monaco: "php" },
  { id: "ruby", label: "Ruby", monaco: "ruby" },
  { id: "kotlin", label: "Kotlin", monaco: "kotlin" },
  { id: "swift", label: "Swift", monaco: "swift" },
  { id: "dart", label: "Dart", monaco: "dart" },
  { id: "perl", label: "Perl", monaco: "perl" },
  { id: "lua", label: "Lua", monaco: "lua" },
  { id: "bash", label: "Bash", monaco: "shell" },
  { id: "rscript", label: "R", monaco: "r" },
];

export const getLanguage = (id) => LANGUAGES.find((language) => language.id === id) || LANGUAGES[0];

export const CODE_SNIPPETS = {
  javascript: `function greet(name) {\n\tconsole.log("Hello, " + name + "!");\n}\n\ngreet("Alex");\n`,
  typescript: `type Params = {\n\tname: string;\n}\n\nfunction greet(data: Params) {\n\tconsole.log("Hello, " + data.name + "!");\n}\n\ngreet({ name: "Alex" });\n`,
  python: `def greet(name):\n\tprint("Hello, " + name + "!")\n\ngreet("Alex")\n`,
  java: `public class HelloWorld {\n\tpublic static void main(String[] args) {\n\t\tSystem.out.println("Hello, Alex!");\n\t}\n}\n`,
  csharp: `using System;\n\nclass Program {\n\tstatic void Main() {\n\t\tConsole.WriteLine("Hello, Alex!");\n\t}\n}\n`,
  php: `<?php\n\n$name = 'Alex';\necho "Hello, $name!";\n`,
  cpp: `#include <iostream>\nusing namespace std;\n\nint main() {\n\tcout << "Hello, Alex!" << endl;\n\treturn 0;\n}\n`,
  c: `#include <stdio.h>\n\nint main() {\n\tprintf("Hello, Alex!\\n");\n\treturn 0;\n}\n`,
  go: `package main\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello, Alex!")\n}\n`,
  rust: `fn main() {\n\tprintln!("Hello, Alex!");\n}\n`,
  ruby: `def greet(name)\n\tputs "Hello, #{name}!"\nend\n\ngreet("Alex")\n`,
  swift: `print("Hello, Alex!")\n`,
  kotlin: `fun main() {\n\tprintln("Hello, Alex!")\n}\n`,
  dart: `void main() {\n\tprint("Hello, Alex!");\n}\n`,
  perl: `my $name = "Alex";\nprint "Hello, $name!\\n";\n`,
  lua: `name = "Alex"\nprint("Hello, " .. name .. "!")\n`,
  bash: `name="Alex"\necho "Hello, $name!"\n`,
  rscript: `name <- "Alex"\ncat("Hello,", name, "!\\n")\n`,
};

// The starter code a new room is created with (must match the collaboration service).
export const DEFAULT_ROOM_CODE = "// Welcome to Syncode! Start coding here.\n";

export const ROLE_LABELS = {
  owner: "Owner",
  editor: "Editor",
  viewer: "Viewer",
};
