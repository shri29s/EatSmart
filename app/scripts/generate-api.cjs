// Generate the schema types used by the client, without a TypeScript-version-bound dependency.
const fs = require('node:fs');
const spec = JSON.parse(fs.readFileSync('src/api/openapi.json', 'utf8'));
function type(s) {
  if (s.$ref) return s.$ref.split('/').pop();
  if (s.anyOf) return s.anyOf.map(type).join(' | ');
  if (s.enum) return s.enum.map(JSON.stringify).join(' | ');
  if (s.type === 'null') return 'null';
  if (s.type === 'array') return `Array<${type(s.items)}>`;
  if (s.type === 'object' || s.properties) {
    if (!s.properties) return `Record<string, ${typeof s.additionalProperties === 'object' ? type(s.additionalProperties) : 'unknown'}>`;
    return '{ ' + Object.entries(s.properties).map(([k,v]) => `${JSON.stringify(k)}${s.required?.includes(k) ? '' : '?'}: ${type(v)};`).join(' ') + ' }';
  }
  return { string: 'string', integer: 'number', number: 'number', boolean: 'boolean' }[s.type] || 'unknown';
}
fs.writeFileSync('src/api/generated.ts', '// Generated from openapi.json. Run npm run api:types.\n' + Object.entries(spec.components.schemas).map(([name,s]) => `export type ${name} = ${type(s)};`).join('\n') + '\n');
