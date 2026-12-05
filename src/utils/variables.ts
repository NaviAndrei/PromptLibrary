// Shared pattern matching {{name}}, {{name:type}}, {{name:select:a,b}}, and {{name=hint}}
export const VARIABLE_PATTERN = /\{\{([\w\s-]+)(?:[:=]([^}]+))?\}\}/;

// Returns true when prompt body contains at least one {{variable}} placeholder
export function hasVariables(text: string): boolean {
  return VARIABLE_PATTERN.test(text);
}
