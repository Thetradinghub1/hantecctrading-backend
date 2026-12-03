import { PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import { parse } from './validation';
export interface DtoClass<T> {
    new (): T;
    schema: z.ZodType<T>;
}
export class DtoValidationPipe<T extends object> implements PipeTransform<unknown, T> {
    constructor(private readonly dto: DtoClass<T>) { }
    transform(value: unknown): T { return Object.assign(new this.dto(), parse(this.dto.schema, value)); }
}
