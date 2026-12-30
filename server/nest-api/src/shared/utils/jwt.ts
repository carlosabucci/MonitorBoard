import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RoleName } from '../types/role.types';

export interface JwtPayload {
  sub: string;
  email: string;
  roleName: RoleName;
  /** Id da sessão que assinou o token (o `jti`): é ele que diz qual dispositivo é o atual. */
  jti?: string;
  iat?: number;
  exp?: number;
}

export interface RefreshPayload {
  sub: string;
  jti: string;
}

@Injectable()
export class JwtUtil {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  signAccess(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
    return this.jwtService.sign(payload, {
      secret: this.config.get('JWT_SECRET'),
      expiresIn: this.config.get('JWT_EXPIRES_IN', '15m'),
    });
  }

  signRefresh(sub: string, jti: string): string {
    return this.jwtService.sign({ sub, jti }, {
      secret: this.config.get('JWT_REFRESH_SECRET'),
      expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '7d'),
    });
  }

  verifyRefresh(token: string): RefreshPayload {
    return this.jwtService.verify(token, {
      secret: this.config.get('JWT_REFRESH_SECRET'),
    });
  }
}
