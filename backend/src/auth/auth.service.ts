import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

export type AccountProfile = Pick<User, 'id' | 'email' | 'name' | 'createdAt'>;

interface JwtPayload {
  sub: string;
  email: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(data: RegisterDto) {
    const user = await this.prisma.user.create({
      data: {
        name: data.name.trim(),
        email: data.email.trim().toLowerCase(),
        passwordHash: await this.hashPassword(data.password),
      },
    });
    return this.createSession(user);
  }

  async login(data: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: data.email.trim().toLowerCase() },
    });
    if (!user || !(await this.verifyPassword(data.password, user.passwordHash))) {
      throw new UnauthorizedException('Email or password is incorrect');
    }
    return this.createSession(user);
  }

  async updateProfile(id: string, data: UpdateProfileDto): Promise<AccountProfile> {
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name.trim() } : {}),
        ...(data.email !== undefined ? { email: data.email.trim().toLowerCase() } : {}),
      },
    });
    return this.toProfile(user);
  }

  async changePassword(id: string, data: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || !(await this.verifyPassword(data.currentPassword, user.passwordHash))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash: await this.hashPassword(data.newPassword) },
    });
    return { message: 'Password changed successfully' };
  }

  async validateSession(payload: JwtPayload): Promise<AccountProfile> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, name: true, createdAt: true },
    });
    if (!user) throw new UnauthorizedException();
    return user;
  }

  private async createSession(user: User) {
    const profile = this.toProfile(user);
    const token = await this.jwt.signAsync({ sub: user.id, email: user.email });
    return { user: profile, token };
  }

  private toProfile(user: User): AccountProfile {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.createdAt,
    };
  }

  private hashPassword(password: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    return new Promise((resolve, reject) => {
      scrypt(password, salt, 64, (error, derivedKey) => {
        if (error) return reject(error);
        resolve(`scrypt$${salt}$${derivedKey.toString('hex')}`);
      });
    });
  }

  private verifyPassword(password: string, storedHash: string): Promise<boolean> {
    const [algorithm, salt, storedKey] = storedHash.split('$');
    if (algorithm !== 'scrypt' || !salt || !storedKey) return Promise.resolve(false);

    return new Promise((resolve, reject) => {
      scrypt(password, salt, 64, (error, derivedKey) => {
        if (error) return reject(error);
        const expected = Buffer.from(storedKey, 'hex');
        resolve(expected.length === derivedKey.length && timingSafeEqual(expected, derivedKey));
      });
    });
  }
}