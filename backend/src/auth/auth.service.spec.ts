import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  let prisma: PrismaService;
  let jwt: JwtService;
  let service: AuthService;

  beforeEach(() => {
    prisma = {
      user: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: 'user-1', createdAt, ...data }),
        ),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    } as unknown as PrismaService;
    jwt = { signAsync: jest.fn().mockResolvedValue('signed-session-token') } as unknown as JwtService;
    service = new AuthService(prisma, jwt);
  });

  it('normalizes registration and returns only safe account fields', async () => {
    const result = await service.register({
      name: 'Test User',
      email: 'TEST@example.com ',
      password: 'a-strong-test-password',
    });
    const createdUser = (prisma.user.create as jest.Mock).mock.results[0].value;
    const hash = (await createdUser).passwordHash as string;

    expect((prisma.user.create as jest.Mock).mock.calls[0][0].data.email).toBe('test@example.com');
    expect(hash).toMatch(/^scrypt\$/);
    expect(hash).not.toContain('a-strong-test-password');
    expect(result.user).toEqual({
      id: 'user-1',
      name: 'Test User',
      email: 'test@example.com',
      createdAt,
    });
    expect(result).not.toHaveProperty('user.passwordHash');
  });

  it('rejects an incorrect password with a generic login error', async () => {
    const registration = await service.register({
      name: 'Test User',
      email: 'test@example.com',
      password: 'a-strong-test-password',
    });
    const createCall = (prisma.user.create as jest.Mock).mock.calls[0][0];
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'user-1',
      createdAt,
      ...createCall.data,
    });

    await expect(
      service.login({ email: 'test@example.com', password: 'wrong-password' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(registration.user.email).toBe('test@example.com');
  });
});