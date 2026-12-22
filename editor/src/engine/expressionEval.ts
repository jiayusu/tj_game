import {
  ConditionClause,
  StoryVariable,
  VariableEffect,
} from '../types/story';

export type VarMap = Record<string, number | boolean | string>;

export function buildInitialVarMap(variables: StoryVariable[]): VarMap {
  const map: VarMap = {};
  for (const v of variables) {
    map[v.id] = v.initialValue;
  }
  return map;
}

export function coerceValue(
  raw: string,
  type: StoryVariable['type']
): number | boolean | string {
  if (type === 'number') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }
  if (type === 'boolean') {
    const s = raw.trim().toLowerCase();
    return s === 'true' || s === '1' || s === '是' || s === 'yes';
  }
  return raw;
}

export function evaluateCondition(
  clause: ConditionClause | null,
  vars: VarMap,
  varDefs: StoryVariable[]
): boolean {
  if (!clause) return true;
  const def = varDefs.find((v) => v.id === clause.variableId);
  if (!def) return true;

  const actual = vars[def.id] ?? def.initialValue;
  const target = coerceValue(clause.value, def.type);

  if (def.type === 'number') {
    const a = Number(actual);
    const b = Number(target);
    switch (clause.op) {
      case '==':
        return a === b;
      case '!=':
        return a !== b;
      case '>=':
        return a >= b;
      case '<=':
        return a <= b;
      case '>':
        return a > b;
      case '<':
        return a < b;
    }
  }

  if (def.type === 'boolean') {
    const a = Boolean(actual);
    const b = Boolean(target);
    return clause.op === '!=' ? a !== b : a === b;
  }

  const sa = String(actual);
  const sb = String(target);
  switch (clause.op) {
    case '==':
      return sa === sb;
    case '!=':
      return sa !== sb;
    case '>=':
      return sa >= sb;
    case '<=':
      return sa <= sb;
    case '>':
      return sa > sb;
    case '<':
      return sa < sb;
  }
}

export function evaluateConditionList(
  rule: {
    condition: ConditionClause | null;
    allConditions?: ConditionClause[];
    conditionCombinator?: 'and' | 'or';
  },
  vars: VarMap,
  varDefs: StoryVariable[]
): boolean {
  if (rule.allConditions && rule.allConditions.length > 0) {
    if (rule.conditionCombinator === 'or') {
      return rule.allConditions.some((c) => evaluateCondition(c, vars, varDefs));
    }
    return rule.allConditions.every((c) => evaluateCondition(c, vars, varDefs));
  }
  return evaluateCondition(rule.condition, vars, varDefs);
}

export function applyEffects(
  effects: VariableEffect[],
  vars: VarMap,
  varDefs: StoryVariable[]
): VarMap {
  if (!effects || effects.length === 0) return vars;
  const next: VarMap = { ...vars };
  for (const eff of effects) {
    const def = varDefs.find((v) => v.id === eff.variableId);
    if (!def) continue;
    const current = next[def.id] ?? def.initialValue;
    if (def.type === 'number') {
      const curNum = Number(current) || 0;
      const valNum = Number(eff.value) || 0;
      if (eff.op === '=') next[def.id] = valNum;
      else if (eff.op === '+=') next[def.id] = curNum + valNum;
      else if (eff.op === '-=') next[def.id] = curNum - valNum;
    } else if (def.type === 'boolean') {
      next[def.id] = coerceValue(eff.value, 'boolean');
    } else {
      if (eff.op === '+=') next[def.id] = String(current) + eff.value;
      else next[def.id] = eff.value;
    }
  }
  return next;
}

export function interpolateText(
  text: string,
  vars: VarMap,
  varDefs: StoryVariable[]
): string {
  if (!text || !text.includes('{{')) return text;
  return text.replace(/\{\{\s*([a-zA-Z0-9_\u4e00-\u9fa5-]+)\s*\}\}/g, (full, key) => {
    const def = varDefs.find((v) => v.name === key || v.label === key || v.id === key);
    if (!def) return full;
    const val = vars[def.id] ?? def.initialValue;
    if (typeof val === 'boolean') return val ? '是' : '否';
    return String(val);
  });
}

export function formatConditionSummary(
  clause: ConditionClause | null,
  varDefs: StoryVariable[],
  allConditions?: ConditionClause[],
  combinator: 'and' | 'or' = 'and'
): string {
  if (allConditions && allConditions.length > 0) {
    const joiner = combinator === 'or' ? ' || ' : ' && ';
    return allConditions
      .map((c) => formatConditionSummary(c, varDefs))
      .join(joiner);
  }
  if (!clause) return '默认 Else';
  const def = varDefs.find((v) => v.id === clause.variableId);
  const name = def ? def.name : '?';
  return `${name} ${clause.op} ${clause.value}`;
}

export function formatEffectsSummary(
  effects: VariableEffect[],
  varDefs: StoryVariable[]
): string {
  if (!effects.length) return '';
  return effects
    .map((eff) => {
      const def = varDefs.find((v) => v.id === eff.variableId);
      const name = def ? def.name : '?';
      return `${name} ${eff.op} ${eff.value}`;
    })
    .join(', ');
}
