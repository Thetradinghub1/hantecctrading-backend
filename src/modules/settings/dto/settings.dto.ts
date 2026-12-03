import { z } from 'zod';
import { email, text } from '../../../common/validation/validation';
const optText = (n: number) => z.string().trim().max(n);
const optEmail = z.union([z.literal(''), z.string().trim().toLowerCase().email().max(254)]);
const optPhone = z.union([z.literal(''), z.string().trim().regex(/^\+?[0-9][0-9 ()\-]{5,24}$/, 'Enter a valid phone number')]);
const optUrl = z.union([z.literal(''), z.string().trim().max(200).regex(/^https?:\/\/[^\s]+$/i, 'Must start with http:// or https://')]);
const shape = {
    companyName: text(120),
    supportEmail: email,
    senderName: optText(80),
    senderEmail: optEmail,
    phoneNumber: optPhone,
    whatsappNumber: optPhone,
    address: optText(300),
    websiteUrl: optUrl,
    emailFooter: optText(500),
};
export class CreateSettingsDto {
    static readonly schema = z.strictObject({
        companyName: shape.companyName,
        supportEmail: shape.supportEmail,
        senderName: shape.senderName.optional(),
        senderEmail: shape.senderEmail.optional(),
        phoneNumber: shape.phoneNumber.optional(),
        whatsappNumber: shape.whatsappNumber.optional(),
        address: shape.address.optional(),
        websiteUrl: shape.websiteUrl.optional(),
        emailFooter: shape.emailFooter.optional(),
    });
    declare companyName: string;
    declare supportEmail: string;
    declare senderName?: string;
    declare senderEmail?: string;
    declare phoneNumber?: string;
    declare whatsappNumber?: string;
    declare address?: string;
    declare websiteUrl?: string;
    declare emailFooter?: string;
}
export class UpdateSettingsDto {
    static readonly schema = z.strictObject(shape).partial().refine(o => Object.keys(o).length > 0, { message: 'Send at least one field to update' });
    declare companyName?: string;
    declare supportEmail?: string;
    declare senderName?: string;
    declare senderEmail?: string;
    declare phoneNumber?: string;
    declare whatsappNumber?: string;
    declare address?: string;
    declare websiteUrl?: string;
    declare emailFooter?: string;
}
