export interface CommandInvocation {
  command: string;
  args: string[];
}

export function macOllamaStartupCommand(platform: NodeJS.Platform): CommandInvocation | null {
  if (platform !== 'darwin') {
    return null;
  }

  return {
    command: 'open',
    args: ['-g', '-j', '-a', 'Ollama'],
  };
}

export function macOllamaShutdownCommands(platform: NodeJS.Platform): CommandInvocation[] {
  if (platform !== 'darwin') {
    return [];
  }

  return [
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
  ];
}
