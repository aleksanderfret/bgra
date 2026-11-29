import { describe, expect, it } from 'vitest';
import { macOllamaShutdownCommands, macOllamaStartupCommand } from './mac-ollama-lifecycle';

describe('macOllamaStartupCommand', () => {
  it('does nothing outside macOS', () => {
    expect(macOllamaStartupCommand('win32')).toBeNull();
    expect(macOllamaStartupCommand('linux')).toBeNull();
  });

  it('starts Ollama hidden on macOS so no extra window steals focus', () => {
    expect(macOllamaStartupCommand('darwin')).toEqual({
      command: 'open',
      args: ['-g', '-j', '-a', 'Ollama'],
    });
  });
});

describe('macOllamaShutdownCommands', () => {
  it('returns no commands outside macOS', () => {
    expect(macOllamaShutdownCommands('win32')).toEqual([]);
    expect(macOllamaShutdownCommands('linux')).toEqual([]);
  });

  it('quits the app and then stops Ollama worker processes on macOS', () => {
    expect(macOllamaShutdownCommands('darwin')).toEqual([
      {
        command: 'osascript',
        args: ['-e', 'tell application "Ollama" to quit'],
      },
      {
        command: 'pkill',
        args: ['-x', 'Ollama'],
      },
      {
        command: 'pkill',
        args: ['-f', '/Applications/Ollama.app/Contents/Resources/ollama serve'],
      },
      {
        command: 'pkill',
        args: ['-f', '/Applications/Ollama.app/Contents/Resources/llama-server'],
      },
    ]);
  });
});
