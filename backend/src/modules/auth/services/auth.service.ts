import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { Request, Response } from "express";
import { randomBytes, randomUUID } from "node:crypto";
import type { Actor } from "../../../common/interfaces/actor.interface";
import type { Row } from "../../../common/models/base.model";
import {
  checkPassword,
  equal,
  hashPassword,
  mac,
  normalizePhrase,
  phrase,
  positions,
} from "../../../common/utils/crypto.util";
import { assets } from "../../../common/utils/money.util";
import { config } from "../../../config/config";
import { DatabaseService } from "../../../infrastructure/database/database.service";
import { MailService } from "../../../infrastructure/mail/mail.service";
import { CacheService } from "../../../infrastructure/redis/cache.service";
import type { UserModel } from "../../users/models/user.model";
import type { ChangePasswordDto } from "../dto/change-password.dto";
import type { ConfirmRecoveryDto } from "../dto/confirm-recovery.dto";
import type { LoginDto } from "../dto/login.dto";
import type { RecoverAccountDto } from "../dto/recover-account.dto";
import type { RegisterDto } from "../dto/register.dto";
import type { SessionModel } from "../models/session.model";
const safeUser = (u: Row) => ({
  id: u._id,
  fullName: u.fullName,
  email: u.email,
  role: u.role,
  status: u.status,
  phoneNumber: u.phoneNumber || "",
  demoPaymentMethod: u.demoPaymentMethod || "none",
  createdAt: u.createdAt,
});
@Injectable()
export class AuthService {
  private cfg = config();
  private jwt = new JwtService({ secret: this.cfg.jwt });
  constructor(
    private db: DatabaseService,
    private cache: CacheService,
    private readonly mail: MailService,
  ) {}
  async rate(req: Request, kind: string, email?: string) {
    await this.cache.rate(`${kind}:ip:${req.ip || "unknown"}`, 30, 900);
    if (email)
      await this.cache.rate(
        `${kind}:email:${mac(this.cfg.recovery, email)}`,
        8,
        900,
      );
  }
  private phraseChallenge(userId: string, recoveryPhrase: string) {
      const challengeId = randomUUID();
      const challengePositions = positions();
      return {
          fields: { recoveryPhrase, challengeId, challengePositions, challengeExpires: new Date(Date.now() + 15 * 60000), challengeAttempts: 0 },
          response: {
              recoveryPhrase: recoveryPhrase.split(' '),
              positions: challengePositions,
              challengeToken: this.jwt.sign({ sub: userId, kind: 'confirm', challengeId }, { expiresIn: '15m' }),
          },
      };
  }
  async newPhrase(userId: string) {
      for (let i = 0; i < 5; i++) {
          const value = phrase(), fingerprint = mac(this.cfg.recovery, 'phrase:' + value);
          if (await this.db.c<UserModel>('users').findOne({ $or: [{ recoveryPhrase: value }, { phraseKey: fingerprint }] }))
              continue;
          return this.phraseChallenge(userId, value);
      }
      throw new ConflictException('Please retry registration');
  }
  async register(input: RegisterDto) {
    if (input.password !== input.confirmPassword)
      throw new BadRequestException("Passwords do not match");
    const uid = randomUUID();
    const passwordHash = await hashPassword(input.password);
    for (let i = 0; i < 4; i++) {
      const p = await this.newPhrase(uid);
      try {
        await this.db
          .c<UserModel>("users")
          .insertOne({
            _id: uid,
            fullName: input.fullName,
            email: input.email,
            passwordHash,
            role: "user",
            status: "pending",
            createdAt: new Date(),
            ...p.fields,
          });
      } catch (e: any) {
        if (e.code !== 11000) throw e;
        if (e.keyPattern?.email)
          throw new ConflictException("Email already registered");
        continue;
      }
      await this.mail.welcome(input.email);
      return p.response;
    }
    throw new ConflictException("Retry registration");
  }
  async issue(u: Row, res: Response) {
    const sid = randomUUID(),
      refresh = randomBytes(32).toString("hex");
    await this.db
      .c<SessionModel>("sessions")
      .insertOne({
        _id: sid,
        userId: u._id,
        hash: mac(this.cfg.jwt, refresh),
        expiresAt: new Date(Date.now() + 7 * 86400000),
      });
    this.cookies(res, u._id, sid, refresh);
    return { user: safeUser(u) };
  }
  private cookies(res: Response, uid: string, sid: string, refresh: string) {
    const options = {
      httpOnly: true,
      secure: this.cfg.secure,
      sameSite: "lax" as const,
      path: "/",
    };
    res.cookie(
      "lab_access",
      this.jwt.sign({ sub: uid, sid, kind: "access" }, { expiresIn: "15m" }),
      { ...options, maxAge: 900000 },
    );
    res.cookie("lab_refresh", `${sid}.${refresh}`, {
      ...options,
      maxAge: 7 * 86400000,
    });
  }
  clear(res: Response) {
    for (const n of ["lab_access", "lab_refresh"])
      res.clearCookie(n, {
        path: "/",
        secure: this.cfg.secure,
        httpOnly: true,
        sameSite: "lax",
      });
  }
  async confirm(input: ConfirmRecoveryDto, res: Response) {
      let claims: any;
      try {
          claims = this.jwt.verify(input.challengeToken);
          if (claims.kind !== 'confirm')
              throw Error();
      }
      catch {
          throw new UnauthorizedException('Expired confirmation challenge; sign in again');
      }
      await this.cache.rate("confirm:" + claims.sub, 10, 900);
    const user = await this.db.c<UserModel>('users').findOne({ _id: claims.sub, status: 'pending', challengeId: claims.challengeId, challengeExpires: { $gt: new Date() } });
      if (!user)
          throw new UnauthorizedException('Expired confirmation challenge');
      const attempted = await this.db.c('users').findOneAndUpdate({ _id: user._id, challengeId: claims.challengeId, status: 'pending', challengeAttempts: { $lt: 5 } }, { $inc: { challengeAttempts: 1 } }, { returnDocument: 'after' });
      if (!attempted)
          throw new UnauthorizedException('Too many attempts; sign in again');
      const answers = new Map(input.answers.map(answer => [answer.position, answer.word.trim().toLowerCase()]));
      const words = user.recoveryPhrase?.split(' ');
      const correct = answers.size === 3 && (words
          ? user.challengePositions?.length === 3 && user.challengePositions.every(position => equal(words[position - 1], answers.get(position) ?? ''))
          : user.challengeDigests?.length === 3 && user.challengeDigests.every(({ position, digest }) =>
              equal(digest, mac(this.cfg.recovery, `word:${user._id}:${claims.challengeId}:${position}:${answers.get(position) ?? ''}`))));
      if (!correct)
          throw new BadRequestException('Incorrect words');
      const active = await this.db.tx(async (s) => {
          const u = await this.db.c('users').findOneAndUpdate({ _id: user._id, status: 'pending', challengeId: claims.challengeId }, { $set: { status: 'active' }, $unset: { challengeId: '', challengeDigests: '', challengePositions: '', challengeExpires: '', challengeAttempts: '' } }, { session: s, returnDocument: 'after' });
          if (!u)
              throw new ConflictException('Challenge already used');
          for (const asset of assets)
              await this.db.c('wallets').updateOne({ userId: u._id, asset }, { $setOnInsert: { _id: randomUUID(), userId: u._id, asset, available: '0', reserved: '0', invested: '0', createdAt: new Date() } }, { upsert: true, session: s });
          return u;
      });
      return this.issue(active, res);
  }
  async login(input: LoginDto, res: Response) {
      const u = await this.db.c<UserModel>('users').findOne({ email: input.email });
      if (!u) {
          await hashPassword(input.password);
          throw new UnauthorizedException('Invalid credentials');
      }
      if (!await checkPassword(input.password, u.passwordHash) || !['active', 'pending'].includes(u.status))
          throw new UnauthorizedException('Invalid credentials');
      if (u.status === 'pending') {
          const p = u.recoveryPhrase ? this.phraseChallenge(u._id, u.recoveryPhrase) : await this.newPhrase(u._id);
          const r = await this.db.c('users').updateOne({ _id: u._id, status: 'pending', passwordHash: u.passwordHash, challengeId: u.challengeId }, { $set: p.fields, $unset: { phraseKey: '', challengeDigests: '' } });
          if (!r.matchedCount)
              throw new ConflictException('Try login again');
          return p.response;
      }
      return this.issue(u, res);
  }
  async getRecoveryPhrase(actor: Actor) {
      const user = await this.db.c<UserModel>('users').findOne(
          { _id: actor.id, status: 'active' },
          { projection: { recoveryPhrase: 1 } },
      );
      if (!user?.recoveryPhrase)
          throw new ConflictException('Recovery phrase unavailable. Submit your original recovery phrase first.');
      return { recoveryPhrase: user.recoveryPhrase.split(' ') };
  }
  async restoreRecoveryPhrase(actor: Actor, original: string) {
      const recoveryPhrase = normalizePhrase(original);
      const phraseKey = mac(this.cfg.recovery, 'phrase:' + recoveryPhrase);
      const user = await this.db.c<UserModel>('users').findOneAndUpdate(
          { _id: actor.id, role: 'user', status: 'active', phraseKey, recoveryPhrase: { $exists: false } },
          { $set: { recoveryPhrase }, $unset: { phraseKey: '' } },
          { projection: { recoveryPhrase: 1 }, returnDocument: 'after' },
      );
      if (!user)
          throw new BadRequestException('Original recovery phrase did not match an account awaiting restoration');
      return { recoveryPhrase: user.recoveryPhrase!.split(' ') };
  }
  async recover(input: RecoverAccountDto) {
      if (input.password !== input.confirmPassword)
          throw new BadRequestException('Passwords do not match');
      const recoveryPhrase = normalizePhrase(input.phrase);
      const phraseKey = mac(this.cfg.recovery, 'phrase:' + recoveryPhrase);
      const match = { status: 'active' as const, role: 'user' as const, $or: [{ recoveryPhrase }, { phraseKey }] };
      const u = await this.db.c<UserModel>('users').findOne({ ...match, email: input.email });
      if (!u)
          throw new UnauthorizedException('Recovery failed');
      const p = await this.newPhrase(u._id);
      const h = await hashPassword(input.password);
      await this.db.tx(async (s) => {
          const r = await this.db.c<UserModel>('users').updateOne({ ...match, _id: u._id }, { $set: { ...p.fields, passwordHash: h, status: 'pending' }, $unset: { phraseKey: '', challengeDigests: '' } }, { session: s });
          if (!r.matchedCount)
              throw new ConflictException('Recovery already used');
          await this.db.c('sessions').deleteMany({ userId: u._id }, { session: s });
      });
      return p.response;
  }
  async authenticate(req: Request): Promise<Actor> {
    let claims: any;
    try {
      claims = this.jwt.verify(req.cookies?.lab_access || "");
      if (claims.kind !== "access") throw Error();
    } catch {
      throw new UnauthorizedException("Sign in required");
    }
    const [u, s] = await Promise.all([
      this.db
        .c<UserModel>("users")
        .findOne({ _id: claims.sub, status: "active" }),
      this.db
        .c<SessionModel>("sessions")
        .findOne({
          _id: claims.sid,
          userId: claims.sub,
          expiresAt: { $gt: new Date() },
        }),
    ]);
    if (!u || !s) throw new UnauthorizedException("Session expired");
    return {
      id: u._id,
      role: u.role,
      email: u.email,
      fullName: u.fullName,
      sid: s._id,
    };
  }
  async refresh(req: Request, res: Response) {
    const [sid, token] = (req.cookies?.lab_refresh || "").split(".");
    if (!sid || !token) throw new UnauthorizedException("No session");
    const previous = mac(this.cfg.jwt, token),
      refresh = randomBytes(32).toString("hex");
    const s = await this.db
      .c("sessions")
      .findOneAndUpdate(
        { _id: sid, hash: previous, expiresAt: { $gt: new Date() } },
        {
          $set: {
            hash: mac(this.cfg.jwt, refresh),
            expiresAt: new Date(Date.now() + 7 * 86400000),
          },
        },
        { returnDocument: "after" },
      );
    if (!s) throw new UnauthorizedException("Session expired");
    const u = await this.db
      .c<UserModel>("users")
      .findOne({ _id: s.userId, status: "active" });
    if (!u) throw new UnauthorizedException("Session expired");
    this.cookies(res, u._id, sid, refresh);
    return { user: safeUser(u) };
  }
  async logout(req: Request, res: Response) {
    const [sid, token] = (req.cookies?.lab_refresh || "").split(".");
    if (sid && token)
      await this.db
        .c("sessions")
        .deleteOne({ _id: sid, hash: mac(this.cfg.jwt, token) });
    this.clear(res);
    return { ok: true };
  }
  async change(actor: Actor, input: ChangePasswordDto, res: Response) {
    if (input.password !== input.confirmPassword)
      throw new BadRequestException("Passwords do not match");
    const u = await this.db.c<UserModel>("users").findOne({ _id: actor.id });
    if (!u || !(await checkPassword(input.currentPassword, u.passwordHash)))
      throw new UnauthorizedException("Incorrect password");
    const h = await hashPassword(input.password);
    await this.db.tx(async (s) => {
      const r = await this.db
        .c("users")
        .updateOne(
          { _id: actor.id, passwordHash: u.passwordHash },
          { $set: { passwordHash: h } },
          { session: s },
        );
      if (!r.matchedCount) throw new ConflictException("Retry");
      await this.db
        .c("sessions")
        .deleteMany({ userId: actor.id }, { session: s });
    });
    this.clear(res);
    return { ok: true };
  }
  publicUser(u: Row) {
    return safeUser(u);
  }
}
