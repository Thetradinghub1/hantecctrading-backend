import { ApiBody } from '@nestjs/swagger';
import { z } from 'zod';
export function ApiDto(dto: {
    schema: z.ZodType;
}) { return ApiBody({ schema: z.toJSONSchema(dto.schema, { unrepresentable: 'any' }) as any }); }
