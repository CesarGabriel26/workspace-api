import { getRepository } from '@raymondfox/lite-orm';
import { User, UserSession } from '../../../entities';
import { env } from '../../../config/env';
import { comparePassword, generateAccessToken } from '../../../utils/auth.utils';
import { httpError } from '../../../utils/http-error.util';
import { parseDeviceInfo, sanitizeUser } from '../../../utils/user-serializer.util';
import { LoginUseCaseDTO } from './loginUseCaseDTO';

export interface LoginRequestMeta {
  userAgent: string;
  ipAddress: string;
}

export default class LoginUseCase {
  async execute(dto: LoginUseCaseDTO, meta: LoginRequestMeta) {
    const userRepo = getRepository(User);
    const sessionRepo = getRepository(UserSession);

    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await userRepo.findOne({ filters: { email: normalizedEmail } });

    if (!user) {
      throw httpError(401, 'Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    if (!user.isActive || !user.isEmailAllowed) {
      throw httpError(403, 'E-mail não autorizado ou usuário desativado.', 'EMAIL_NOT_AUTHORIZED');
    }

    const passwordMatches = await comparePassword(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw httpError(401, 'Senha inválida.', 'INVALID_PASSWORD');
    }

    const token = generateAccessToken({
      userId: user.id,
      username: user.username,
      department: user.department,
      role: user.role,
    });

    const now = new Date();
    const deviceInfo = parseDeviceInfo(meta.userAgent);
    const activeSessions = await sessionRepo.find({
      filters: { userId: user.id, revokedAt: null },
      sort: { lastActivity: 'asc' },
    });

    const sameDevice = activeSessions.find(
      (s) => s.deviceInfo === deviceInfo && s.ipAddress === meta.ipAddress,
    );

    let session: UserSession;
    if (sameDevice) {
      const [updated] = await sessionRepo.update(
        { id: sameDevice.id },
        {
          token,
          userAgent: meta.userAgent,
          sessionName: dto.sessionName?.trim() || sameDevice.sessionName || deviceInfo,
          loginTime: now,
          lastActivity: now,
        },
      );
      session = updated || sameDevice;
    } else {
      const maxSessions = Math.max(1, env.auth.maxActiveSessions);
      const excessCount = activeSessions.length - maxSessions + 1;
      if (excessCount > 0) {
        const toRevoke = activeSessions.slice(0, excessCount);
        for (const oldSession of toRevoke) {
          await sessionRepo.update({ id: oldSession.id }, { revokedAt: now });
        }
      }

      session = await sessionRepo.insert({
        userId: user.id,
        token,
        deviceInfo,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        sessionName: dto.sessionName?.trim() || deviceInfo,
        loginTime: now,
        lastActivity: now,
        revokedAt: null,
      });
    }

    if (user.isReset) {
      await userRepo.update({ id: user.id }, { isReset: false });
      user.isReset = false;
    }

    return {
      token,
      sessionId: session.id,
      user: sanitizeUser(user),
    };
  }
}
