import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../config/prisma.module';
import { JwtPayload } from '../../shared/utils/jwt';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest:   ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey:      config.getOrThrow<string>('JWT_SECRET'),
      // Validate issuer & audience to prevent token confusion attacks
      issuer:           config.get<string>('APP_NAME', 'Inserth'),
      audience:         'inserth-client',
    });
  }

  async validate(payload: JwtPayload & { step?: string }) {
    // Reject temp 2FA tokens from accessing protected routes
    if (payload.step === '2fa') {
      throw new UnauthorizedException('Token temporário de 2FA não pode ser usado como acesso geral');
    }

    const user = await this.prisma.user.findUnique({
      where:  { id: payload.sub },
      select: {
        id:               true,
        email:            true,
        name:             true,
        initials:         true,
        dept:             true,
        roleName:         true,
        accountStatus:    true,
        avatarGradient:   true,
        twoFactorEnabled: true,
      },
    });

    if (!user)                              throw new UnauthorizedException('Usuário não encontrado');
    if (user.accountStatus === 'suspended') throw new UnauthorizedException('Conta suspensa');
    if (user.accountStatus === 'deleted')   throw new UnauthorizedException('Conta removida');

    // O `jti` do token é o id da sessão: o logout encerra a linha certa em `Session`.
    return { ...user, sessionId: payload.jti };
  }
}