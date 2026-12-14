import type { WitnessMemoryModel } from './types.ts';

export interface OllamaReplyResult {
  text: string;
  mode: 'ollama-local' | 'deterministic-memory';
}

/**
 * Optional development-only local Ollama integration.
 * Never uses API keys or remote servers; strictly targets localhost:11434 when enabled by the user.
 * Automatically falls back to deterministic local memory logic if Ollama is not running.
 */
export async function queryWitnessOptionalOllama(
  witness: WitnessMemoryModel,
  playerPrompt: string,
  fallbackText: string,
  enabled: boolean,
  model: string
): Promise<OllamaReplyResult> {
  if (!enabled || typeof window === 'undefined') {
    return { text: fallbackText, mode: 'deterministic-memory' };
  }

  // Only attempt localhost Ollama in local dev environments
  const host = window.location.hostname;
  if (host !== 'localhost' && host !== '127.0.0.1') {
    return { text: fallbackText, mode: 'deterministic-memory' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    const systemPrompt = [
      `You are ${witness.name} (${witness.role}) in 2089.`,
      `Personality: ${witness.personality}`,
      `Your memory claim: ${witness.memories.statement}`,
      `Known facts: ${witness.knownFacts.join(' ')}`,
      `Knowledge boundaries: ${witness.knowledgeBoundaries.join(' ')}`,
      `Current trust in investigator: ${witness.trust}/100.`,
      `Respond concisely in 1-2 sentences, staying strictly consistent with your memory model.`
    ].join('\n');

    const res = await fetch('http://localhost:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: model || 'llama3.2',
        prompt: `${systemPrompt}\n\nInvestigator: ${playerPrompt}\n${witness.name}:`,
        stream: false
      })
    });

    if (!res.ok) {
      return { text: fallbackText, mode: 'deterministic-memory' };
    }
    const data = (await res.json()) as { response?: string };
    const reply = data.response?.trim();
    if (!reply) {
      return { text: fallbackText, mode: 'deterministic-memory' };
    }
    return { text: reply, mode: 'ollama-local' };
  } catch {
    return { text: fallbackText, mode: 'deterministic-memory' };
  } finally {
    clearTimeout(timeout);
  }
}
