"""A small JSON Schema checker for the catalog and pointer schemas.

It understands only the keywords those schemas use: type (a name or a list),
const, enum, pattern, minLength, minimum, minItems, maxItems, uniqueItems,
minProperties, required, properties, additionalProperties (false), items, oneOf
and local $ref into $defs. A schema that uses any other validation keyword is
rejected, so a schema edit cannot quietly stop being enforced.
"""
import re

ANNOTATIONS = {'$schema', 'title', 'description', '$defs'}
KEYWORDS = {
    'type', 'const', 'enum', 'pattern', 'minLength', 'minimum', 'minItems', 'maxItems',
    'uniqueItems', 'minProperties', 'required', 'properties', 'additionalProperties',
    'items', 'oneOf', '$ref',
}

TYPES = {
    'object': lambda v: isinstance(v, dict),
    'array': lambda v: isinstance(v, list),
    'string': lambda v: isinstance(v, str),
    'integer': lambda v: isinstance(v, int) and not isinstance(v, bool),
    'boolean': lambda v: isinstance(v, bool),
    'null': lambda v: v is None,
}


def _resolve(root, ref):
    if not ref.startswith('#/'):
        raise ValueError(f'unsupported $ref {ref}')
    node = root
    for part in ref[2:].split('/'):
        node = node[part]
    return node


def check_schema_keywords(schema, where='#'):
    """Raise ValueError when the schema uses a keyword this checker does not enforce."""
    if not isinstance(schema, dict):
        return
    if '$ref' in schema and any(key in KEYWORDS and key != '$ref' for key in schema):
        raise ValueError(f'{where}: $ref may not be combined with other validation keywords')
    for key, value in schema.items():
        if key in ANNOTATIONS or key in KEYWORDS:
            if key == '$defs':
                for name, sub in value.items():
                    check_schema_keywords(sub, f'{where}/$defs/{name}')
            elif key == 'properties':
                for name, sub in value.items():
                    check_schema_keywords(sub, f'{where}/properties/{name}')
            elif key == 'items':
                check_schema_keywords(value, f'{where}/items')
            elif key == 'oneOf':
                for i, sub in enumerate(value):
                    check_schema_keywords(sub, f'{where}/oneOf/{i}')
            continue
        raise ValueError(f'{where}: schema keyword "{key}" is not supported by schema_lite')


def _describe(value):
    text = repr(value)
    return text if len(text) <= 60 else text[:57] + '...'


def validate(value, schema, root=None, path='$'):
    """Return a list of error strings; empty when the value satisfies the schema."""
    root = root if root is not None else schema
    errors = []
    if '$ref' in schema:
        return validate(value, _resolve(root, schema['$ref']), root, path)

    if 'type' in schema:
        names = schema['type'] if isinstance(schema['type'], list) else [schema['type']]
        if not any(TYPES[name](value) for name in names):
            return [f'{path}: expected {" or ".join(names)}, got {_describe(value)}']
    if 'const' in schema and value != schema['const']:
        errors.append(f'{path}: must be {schema["const"]!r}, got {_describe(value)}')
    if 'enum' in schema and value not in schema['enum']:
        errors.append(f'{path}: must be one of {schema["enum"]}, got {_describe(value)}')

    if isinstance(value, str):
        if 'minLength' in schema and len(value) < schema['minLength']:
            errors.append(f'{path}: must not be empty')
        if 'pattern' in schema and not re.search(schema['pattern'], value):
            errors.append(f'{path}: {_describe(value)} does not match {schema["pattern"]}')

    if isinstance(value, int) and not isinstance(value, bool):
        if 'minimum' in schema and value < schema['minimum']:
            errors.append(f'{path}: must be at least {schema["minimum"]}, got {value}')

    if isinstance(value, list):
        if 'minItems' in schema and len(value) < schema['minItems']:
            errors.append(f'{path}: needs at least {schema["minItems"]} items, has {len(value)}')
        if 'maxItems' in schema and len(value) > schema['maxItems']:
            errors.append(f'{path}: allows at most {schema["maxItems"]} items, has {len(value)}')
        if schema.get('uniqueItems'):
            seen = []
            for item in value:
                if item in seen:
                    errors.append(f'{path}: duplicate item {_describe(item)}')
                seen.append(item)
        if 'items' in schema:
            for index, item in enumerate(value):
                errors.extend(validate(item, schema['items'], root, f'{path}[{index}]'))

    if isinstance(value, dict):
        if 'minProperties' in schema and len(value) < schema['minProperties']:
            errors.append(f'{path}: needs at least {schema["minProperties"]} properties')
        for name in schema.get('required', []):
            if name not in value:
                errors.append(f'{path}: missing required field "{name}"')
        properties = schema.get('properties', {})
        if schema.get('additionalProperties') is False:
            for name in value:
                if name not in properties:
                    errors.append(f'{path}: unknown field "{name}"')
        for name, sub in properties.items():
            if name in value:
                errors.extend(validate(value[name], sub, root, f'{path}.{name}'))

    if 'oneOf' in schema:
        passing = sum(1 for sub in schema['oneOf'] if not validate(value, sub, root, path))
        if passing != 1:
            errors.append(f'{path}: {_describe(value)} must match exactly one allowed form')
    return errors
