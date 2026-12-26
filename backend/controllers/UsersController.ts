import type express from 'express';
import bcrypt from 'bcrypt';
import { Op } from 'sequelize';
import { Body, Controller, Get, Path, Post, Put, Query, Request, Route, Security, Tags } from '@tsoa/runtime';
import { HttpError, guard } from '../http/errors.js';
import type { Id } from '../http/types.js';
import { Member, User } from '../models/index.js';
import { isAuditor } from '../auth/access.js';
import { issueToken, publicUser, type PublicUser, type TokenResponse } from '../auth/issueToken.js';
import { AUDITOR, MIN_PASSWORD_LENGTH, isAccessDate, normalizeEmail, roles } from '../auth/settings.js';
import { accessEnded } from '../auth/token.js';
import { SUPPORTED_LOCALES } from '../config/locale.js';
import { sequelize } from '../db.js';
import { recordSignIn } from '../services/audit.js';
import { inWrite, systemContext } from '../services/context.js';
import { lastSignIns, type LastSignIn } from '../services/stats.js';
import * as service from '../services/users.js';

/** The fields user search and lookup expose. */
interface UserSummary {
  id: number;
  email: string;
  username: string;
  role: number;
  avatarPath: string | null;
}

/** A row of the admin user list. */
interface UserListRow extends UserSummary {
  isActive: boolean;
  accessUntil: string | null;
}

/** The caller's profile after a change. */
interface Profile extends UserSummary {
  locale: string | null;
}

// Body fields are unknown where the handler checks their type by hand, so wrong input keeps the hand-written answer.
interface SignInBody {
  email?: unknown;
  password?: unknown;
}

interface SignUpBody extends SignInBody {
  username?: unknown;
}

interface CreateUserBody extends SignUpBody {
  role?: unknown;
  /** YYYY-MM-DD: required for an auditor, refused for anyone else. */
  accessUntil?: unknown;
}

interface PasswordChangeBody {
  currentPassword?: unknown;
  newPassword?: unknown;
}

const INTERNAL = 'Internal Server Error';
const SUMMARY = ['id', 'email', 'username', 'role', 'avatarPath'];
const PROFILE = [...SUMMARY, 'locale'];
const tooShort = () => new HttpError(400, `New password must be at least ${MIN_PASSWORD_LENGTH} characters`);
const hash = (password: string) => bcrypt.hash(password, 10);
const me = (req: express.Request) => req.user as User;
const profile = async (id: number) => ({ user: (await User.findByPk(id, { attributes: PROFILE })) as Profile });

@Route('users')
@Tags('users')
export class UsersController extends Controller {
  @Get('signup-open')
  public async signupOpen(): Promise<{ open: boolean }> {
    return guard(INTERNAL, async () => ({ open: (await User.count()) === 0 }));
  }

  /** Active users matching the text, minus the caller and the project's members (max 7). For the project's managers. */
  @Get('search')
  @Security('jwt', ['manager:projectId'])
  public async search(
    @Request() req: express.Request,
    @Query() projectId: Id,
    @Query() search?: string
  ): Promise<UserSummary[]> {
    return guard(INTERNAL, async () => {
      if (!search) throw new HttpError(400, { error: 'projectId and search text are required' });
      const members = await Member.findAll({ where: { projectId }, attributes: ['userId'] });
      const excludeIds = [...members.map((m) => m.userId), me(req).id];
      return User.findAll({
        where: {
          [Op.or]: [{ email: { [Op.iLike]: `%${search}%` } }, { username: { [Op.iLike]: `%${search}%` } }],
          isActive: true,
          id: { [Op.notIn]: excludeIds },
        },
        attributes: SUMMARY,
        limit: 7,
      });
    });
  }

  /** An auditor gets the user without the email. */
  @Get('find/{userId}')
  @Security('jwt')
  public async find(@Request() req: express.Request, @Path() userId: Id): Promise<UserSummary> {
    return guard(INTERNAL, async () => {
      const user = await User.findByPk(userId, { attributes: SUMMARY });
      if (!user) throw new HttpError(404, 'User not found');
      if (isAuditor(me(req))) user.email = '';
      return user;
    });
  }

  @Put('username')
  @Security('jwt')
  public async updateUsername(
    @Request() req: express.Request,
    @Body() body: { username?: unknown }
  ): Promise<{ user: Profile }> {
    return guard(INTERNAL, async () => {
      // a non-string username throws on trim(): 500, as before
      const username = body.username as string | undefined;
      if (!username || username.trim().length === 0) throw new HttpError(400, 'Username is required');
      await inWrite(req, (ctx) => service.updateUsername(ctx, me(req), username.trim()));
      return profile(me(req).id);
    });
  }

  /** Works while a password change is still required; returns a new token (other sessions end). */
  @Put('password')
  @Security('jwtAllowPasswordChange')
  public async changePassword(
    @Request() req: express.Request,
    @Body() body: PasswordChangeBody
  ): Promise<TokenResponse> {
    return guard(INTERNAL, async () => {
      const { currentPassword, newPassword } = body;
      if (!currentPassword || !newPassword) {
        throw new HttpError(400, 'Current password and new password are required');
      }
      if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) throw tooShort();
      const user = me(req);
      if (!(await bcrypt.compare(currentPassword as string, user.password))) {
        throw new HttpError(400, 'Current password is incorrect');
      }
      const passwordHash = await hash(newPassword);
      const updated = await inWrite(req, (ctx) => service.changeOwnPassword(ctx, user, passwordHash));
      if (!updated) throw new HttpError(400, 'Current password is incorrect');
      return issueToken(updated);
    });
  }

  @Put('locale')
  @Security('jwt')
  public async updateLocale(
    @Request() req: express.Request,
    @Body() body: { locale?: unknown }
  ): Promise<{ user: Profile }> {
    return guard(INTERNAL, async () => {
      const locale = typeof body.locale === 'string' ? body.locale.trim() : '';
      if (!locale) throw new HttpError(400, 'Locale is required');
      if (!SUPPORTED_LOCALES.includes(locale)) throw new HttpError(400, 'Invalid locale');
      await inWrite(req, (ctx) => service.updateLocale(ctx, me(req), locale));
      return profile(me(req).id);
    });
  }

  /** Only the first user can sign up (as administrator); admins create every other account. */
  @Post('signup')
  public async signup(@Request() req: express.Request, @Body() body: SignUpBody): Promise<TokenResponse> {
    return guard('Sign up failed', async () => {
      const email = normalizeEmail(body.email);
      const { password, username } = body;
      if (!email || typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
        throw new HttpError(400, { error: 'Invalid sign-up details' });
      }
      const passwordHash = await hash(password);
      const user = await sequelize.transaction((t) =>
        service.createFirstAdmin(systemContext('sign-up', t, req), email, passwordHash, username)
      );
      if (!user) throw new HttpError(403, { error: 'Sign-up is closed' });
      await recordSignIn(req, 'auth.sign_in', user, user.email, { method: 'password' });
      return issueToken(user);
    });
  }

  @Post('signin')
  public async signin(@Request() req: express.Request, @Body() body: SignInBody): Promise<TokenResponse> {
    return guard('Sign up failed', async () => {
      const { email, password } = body;
      const typed = typeof email === 'string' ? email.slice(0, 254) : '';
      const fail = async (reason: string, user: User | null = null) => {
        console.warn('[auth] sign-in failed', { email, ip: req.ip, reason });
        await recordSignIn(req, 'auth.sign_in_failed', user, typed, { method: 'password', reason });
        return new HttpError(401, { error: 'Authentication failed' });
      };
      if (typeof email !== 'string' || typeof password !== 'string') throw await fail('invalid_input');
      const user = await User.findOne({ where: { email: normalizeEmail(email) } });
      if (!user) throw await fail('unknown_email');
      if (!user.isActive) throw await fail('inactive', user);
      if (accessEnded(user)) throw await fail('access_ended', user);
      if (!(await bcrypt.compare(password, user.password))) throw await fail('wrong_password', user);
      await recordSignIn(req, 'auth.sign_in', user, user.email, { method: 'password' });
      return issueToken(user);
    });
  }

  /** Everyone's newest sign-in; someone who never signed in is left out. */
  @Get('last-sign-in')
  @Security('jwt', ['admin'])
  public async lastSignIns(): Promise<LastSignIn[]> {
    return guard(INTERNAL, () => lastSignIns());
  }

  @Get()
  @Security('jwt', ['admin'])
  public async listUsers(): Promise<UserListRow[]> {
    return guard(INTERNAL, () => User.findAll({ attributes: [...SUMMARY, 'isActive', 'accessUntil'] }));
  }

  /** Admin creates an account with a temporary password the user must change at first sign-in. */
  @Post()
  @Security('jwt', ['admin'])
  public async createUser(
    @Request() req: express.Request,
    @Body() body: CreateUserBody
  ): Promise<{ user: PublicUser }> {
    return guard(INTERNAL, async () => {
      const email = normalizeEmail(body.email);
      const { username, role, password, accessUntil } = body;
      if (
        !email ||
        typeof username !== 'string' ||
        !username.trim() ||
        typeof password !== 'string' ||
        password.length < MIN_PASSWORD_LENGTH ||
        !Number.isInteger(role) ||
        !roles[role as number] ||
        (role === AUDITOR ? !isAccessDate(accessUntil) : accessUntil != null)
      ) {
        throw new HttpError(400, { error: 'Invalid user details' });
      }
      const passwordHash = await hash(password);
      const fields = {
        email,
        username: username.trim(),
        role: role as number,
        passwordHash,
        accessUntil: (accessUntil as string | null | undefined) ?? null,
      };
      return { user: publicUser(await inWrite(req, (ctx) => service.createUser(ctx, fields))) };
    });
  }

  /** Admin resets another user's password: forces a change and ends their sessions. */
  @Put('{id}/password')
  @Security('jwt', ['admin'])
  public async resetPassword(
    @Request() req: express.Request,
    @Path() id: Id,
    @Body() body: { newPassword?: unknown }
  ): Promise<{ user: { id: number } }> {
    return guard(INTERNAL, async () => {
      const { newPassword } = body;
      if (!newPassword) throw new HttpError(400, 'New password is required');
      if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) throw tooShort();
      const passwordHash = await hash(newPassword);
      if (!(await inWrite(req, (ctx) => service.resetPassword(ctx, id, passwordHash)))) {
        throw new HttpError(404, 'User not found');
      }
      return { user: { id } };
    });
  }

  /** id is a string so a non-integer gets the hand-written 400, as before. */
  @Put('{id}/active')
  @Security('jwt', ['admin'])
  public async setActive(
    @Request() req: express.Request,
    @Path() id: string,
    @Body() body: { active?: unknown }
  ): Promise<{ user: PublicUser }> {
    return guard(INTERNAL, async () => {
      const userId = Number(id);
      const { active } = body;
      if (!Number.isInteger(userId) || userId <= 0) {
        throw new HttpError(400, { error: 'id must be a positive integer' });
      }
      if (typeof active !== 'boolean') throw new HttpError(400, { error: 'active must be a boolean' });
      if (!active && userId === me(req).id) throw new HttpError(400, { error: 'You cannot deactivate yourself' });
      const user = await inWrite(req, (ctx) => service.setActive(ctx, me(req).id, userId, active));
      return { user: publicUser(user) };
    });
  }

  /** Admin moves an auditor's last day of access. */
  @Put('{id}/access-until')
  @Security('jwt', ['admin'])
  public async setAccessUntil(
    @Request() req: express.Request,
    @Path() id: Id,
    @Body() body: { accessUntil?: unknown }
  ): Promise<{ user: PublicUser }> {
    return guard(INTERNAL, async () => {
      const { accessUntil } = body;
      if (!isAccessDate(accessUntil)) throw new HttpError(400, { error: 'accessUntil must be a date, today or later' });
      return { user: publicUser(await inWrite(req, (ctx) => service.setAccessUntil(ctx, id, accessUntil))) };
    });
  }

  @Put('{userId}/role')
  @Security('jwt', ['admin'])
  public async setRole(
    @Request() req: express.Request,
    @Path() userId: Id,
    @Body() body: { newRole?: number | null }
  ): Promise<{ user: PublicUser }> {
    return guard(INTERNAL, async () => {
      const { newRole } = body;
      if (newRole === undefined || newRole === null) throw new HttpError(400, 'newRole is required');
      if (!roles[newRole]) throw new HttpError(400, 'newRole is not a role');
      const user = await inWrite(req, (ctx) => service.setRole(ctx, me(req).id, userId, newRole));
      return { user: publicUser(user) };
    });
  }
}
