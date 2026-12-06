"""A small JSON Schema checker for the catalog and pointer schemas.

It understands only the keywords those schemas use: type (a name or a list),
const, enum, pattern, minLength, minimum, minItems, maxItems, uniqueItems,
minProperties, required, properties, additionalProperties (false), items, oneOf
and local $ref into $defs. A schema that uses any other validation keyword, a type
name it does not know, or a form of a keyword it does not enforce (for example
additionalProperties with a schema, or items as a list) is rejected, so a schema
edit cannot quietly stop being enforced. Patterns end at the end of the string:
a trailing "$" does not match before a final newline, as in ECMAScript.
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


def _same(left, right):
    """Equality that does not treat true as 1 or false as 0, as JSON Schema requires."""
    return left == right and isinstance(left, bool) == isinstance(right, bool)


def _anchored(pattern):
    """Make a trailing $ mean the end of the string, as ECMAScript does without the m flag."""
    if pattern.endswith('$') and not pattern.endswith('\\$'):
        return pattern[:-1] + r'\Z'
    return pattern


def check_schema_keywords(schema, where='#'):
    """Raise ValueError when the schema uses a keyword or form this checker does not enforce."""
    if not isinstance(schema, dict):
        raise ValueError(f'{where}: a schema must be an object')
    if '$ref' in schema and any(key in KEYWORDS and key != '$ref' for key in schema):
        raise ValueError(f'{where}: $ref may not be combined with other validation keywords')
    for key, value in schema.items():
        if key in ANNOTATIONS or key in KEYWORDS:
            if key == 'type':
                names = value if isinstance(value, list) else [value]
                for name in names:
                    if name not in TYPES:
                        raise ValueError(f'{where}: type "{name}" is not supported by schema_lite')
            elif key == 'additionalProperties' and value is not False:
                raise ValueError(f'{where}: additionalProperties must be false in schema_lite')
            elif key == 'required' and not (isinstance(value, list) and all(isinstance(n, str) for n in value)):
                raise ValueError(f'{where}: required must be a list of names')
            elif key == 'enum' and not isinstance(value, list):
                raise ValueError(f'{where}: enum must be a list')
            elif key == 'items' and not isinstance(value, dict):
                raise ValueError(f'{where}: items must be one schema, not a list')
            elif key == 'oneOf' and not isinstance(value, list):
                raise ValueError(f'{where}: oneOf must be a list of schemas')
            elif key == 'pattern':
                re.compile(_anchored(value))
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
    if 'const' in schema and not _same(value, schema['const']):
        errors.append(f'{path}: must be {schema["const"]!r}, got {_describe(value)}')
    if 'enum' in schema and not any(_same(value, option) for option in schema['enum']):
        errors.append(f'{path}: must be one of {schema["enum"]}, got {_describe(value)}')

    if isinstance(value, str):
        if 'minLength' in schema and len(value) < schema['minLength']:
            errors.append(f'{path}: must not be empty')
        if 'pattern' in schema and not re.search(_anchored(schema['pattern']), value):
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
