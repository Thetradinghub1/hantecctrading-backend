import type { BaseModel } from '../../../common/models/base.model';
export const settingsFieldKeys = ['companyName', 'supportEmail', 'senderName', 'senderEmail', 'phoneNumber', 'whatsappNumber', 'address', 'websiteUrl', 'emailFooter'] as const;
export type SettingsFields = Record<(typeof settingsFieldKeys)[number], string>;
/** Single document in the "settings" collection; _id is always "global". */
export interface SettingsModel extends BaseModel, SettingsFields {
    updatedBy: string;
}
