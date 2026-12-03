import type { Request } from 'express';
export type Actor = {
    id: string;
    role: 'user' | 'admin';
    fullName: string;
    email: string;
    sid: string;
};
export type Authed = Request & {
    actor: Actor;
};
