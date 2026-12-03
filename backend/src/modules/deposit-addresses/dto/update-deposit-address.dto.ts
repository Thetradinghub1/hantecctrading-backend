import { z } from "zod";
export class UpdateDepositAddressDto {
  static readonly schema = z.strictObject({
    label: z.string(),
    active: z.boolean(),
  });
  declare label: string;
  declare active: boolean;
}
