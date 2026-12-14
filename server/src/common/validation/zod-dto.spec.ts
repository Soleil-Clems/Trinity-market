import { z } from 'zod';
import { createZodDto } from './zod-dto.js';

describe('createZodDto', () => {
  it('describes a nullable field with a type the Swagger module accepts', () => {
    class Dto extends createZodDto(
      z.object({
        clockOut: z.iso
          .datetime({ offset: true })
          .transform((value) => new Date(value))
          .nullable()
          .optional(),
        comment: z.string().max(500).nullable(),
      }),
    ) {}

    const properties = Dto._OPENAPI_METADATA_FACTORY();

    expect(properties.clockOut).toMatchObject({
      type: ['string', 'null'],
      format: 'date-time',
      required: false,
    });
    expect(properties.clockOut).not.toHaveProperty('anyOf');
    expect(properties.comment).toEqual({
      type: ['string', 'null'],
      maxLength: 500,
      required: true,
    });
  });

  it('keeps the other properties untouched', () => {
    class Dto extends createZodDto(z.object({ name: z.string().min(1) })) {}

    expect(Dto._OPENAPI_METADATA_FACTORY()).toEqual({
      name: { type: 'string', minLength: 1, required: true },
    });
  });
});
