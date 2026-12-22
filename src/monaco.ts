import { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import 'monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution'
import 'monaco-editor/esm/vs/basic-languages/java/java.contribution'
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution'

self.MonacoEnvironment = {
  getWorker() {
    return new EditorWorker()
  },
}

loader.config({ monaco })

let snippetsRegistered = false

export function registerEditorSnippets(): typeof monaco {
  if (snippetsRegistered) return monaco
  snippetsRegistered = true

  const provider = (
    language: string,
    suggestions: Array<{ label: string; detail: string; insertText: string }>,
  ) => {
    monaco.languages.registerCompletionItemProvider(language, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position)
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        }
        return {
          suggestions: suggestions.map((suggestion) => ({
            label: suggestion.label,
            detail: suggestion.detail,
            kind: monaco.languages.CompletionItemKind.Snippet,
            insertText: suggestion.insertText,
            insertTextRules:
              monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          })),
        }
      },
    })
  }

  provider('c', [
    {
      label: 'main',
      detail: 'C main function',
      insertText:
        '#include <stdio.h>\\n\\nint main(void) {\\n\\t${1:// code}\\n\\treturn 0;\\n}',
    },
    {
      label: 'printf',
      detail: 'Print formatted output',
      insertText: 'printf("${1:%d}\\\\n", ${2:value});',
    },
  ])
  provider('cpp', [
    {
      label: 'main',
      detail: 'C++ main function',
      insertText:
        '#include <iostream>\\n\\nint main() {\\n\\tstd::cout << ${1:"Hello"} << std::endl;\\n\\treturn 0;\\n}',
    },
    {
      label: 'fori',
      detail: 'Indexed for loop',
      insertText:
        'for (int ${1:i} = 0; ${1:i} < ${2:size}; ++${1:i}) {\\n\\t${3:// code}\\n}',
    },
  ])
  provider('java', [
    {
      label: 'main',
      detail: 'Java main method',
      insertText:
        'public static void main(String[] args) {\\n\\t${1:// code}\\n}',
    },
    {
      label: 'sout',
      detail: 'System.out.println',
      insertText: 'System.out.println(${1:"Hello"});',
    },
  ])
  provider('python', [
    {
      label: 'main',
      detail: 'Python main guard',
      insertText:
        'def main() -> None:\\n\\t${1:pass}\\n\\n\\nif __name__ == "__main__":\\n\\tmain()',
    },
    {
      label: 'def',
      detail: 'Python function',
      insertText: 'def ${1:function_name}(${2:args}) -> ${3:None}:\\n\\t${4:pass}',
    },
  ])
  return monaco
}

export { monaco }
