import { z } from 'zod';

type OpenApiProperties = Record<string, Record<string, unknown>>;

export interface ZodDto<T extends z.ZodType = z.ZodType> {
  new (): z.infer<T>;
  schema: T;
  _OPENAPI_METADATA_FACTORY(): OpenApiProperties;
}

export function createZodDto<T extends z.ZodType>(schema: T): ZodDto<T> {
  abstract class Dto {
    static readonly schema = schema;

    static _OPENAPI_METADATA_FACTORY(): OpenApiProperties {
      const { properties = {}, required = [] } = z.toJSONSchema(schema, {
        io: 'input',
        unrepresentable: 'any',
      }) as {
        properties?: OpenApiProperties;
        required?: string[];
      };

      return Object.fromEntries(
        Object.entries(properties).map(([name, property]) => [
          name,
          { ...collapseNullable(property), required: required.includes(name) },
        ]),
      );
    }
  }

  return Dto as unknown as ZodDto<T>;
}

function collapseNullable(
  property: Record<string, unknown>,
): Record<string, unknown> {
  const variants = property.anyOf as Record<string, unknown>[] | undefined;
  const values = variants?.filter(({ type }) => type !== 'null');

  if (!variants || variants.length !== 2 || values?.length !== 1) {
    return property;
  }

  const rest = { ...property };
  delete rest.anyOf;

  return { ...rest, ...values[0], type: [values[0].type, 'null'] };
}
