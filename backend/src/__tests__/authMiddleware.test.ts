import { Request, Response, NextFunction } from 'express';
import { authRateLimit } from '../middleware/auth';

const createMockReq = (ip: string, userAgent = 'test-agent'): Request =>
  ({
    ip,
    socket: { remoteAddress: ip },
    get: jest.fn((header: string) => (header.toLowerCase() === 'user-agent' ? userAgent : undefined)),
  } as unknown as Request);

const createMockRes = () => {
  const headers: Record<string, string> = {};
  const res = {
    headers,
    set: jest.fn((values: Record<string, string>) => {
      Object.assign(headers, values);
      return res;
    }),
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  return res as unknown as Response & {
    headers: Record<string, string>;
    set: jest.Mock;
    status: jest.Mock;
    json: jest.Mock;
  };
};

describe('authRateLimit', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('첫 요청부터 증가 후 카운트 기준으로 X-RateLimit-Remaining을 계산한다', () => {
    const now = 1_700_000_000_000;
    const windowMs = 60_000;
    jest.spyOn(Date, 'now').mockReturnValue(now);

    const limiter = authRateLimit(3, windowMs);
    const next: NextFunction = jest.fn();

    const res1 = createMockRes();
    limiter(createMockReq('10.0.0.1'), res1, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(res1.headers['X-RateLimit-Limit']).toBe('3');
    expect(res1.headers['X-RateLimit-Remaining']).toBe('2');
    expect(res1.headers['X-RateLimit-Reset']).toBe(new Date(now + windowMs).toISOString());

    const res2 = createMockRes();
    limiter(createMockReq('10.0.0.1'), res2, next);
    expect(res2.headers['X-RateLimit-Remaining']).toBe('1');

    const res3 = createMockRes();
    limiter(createMockReq('10.0.0.1'), res3, next);
    expect(res3.headers['X-RateLimit-Remaining']).toBe('0');
    expect(next).toHaveBeenCalledTimes(3);

    const res4 = createMockRes();
    limiter(createMockReq('10.0.0.1'), res4, next);
    expect(next).toHaveBeenCalledTimes(3);
    expect(res4.status).toHaveBeenCalledWith(429);
    expect(res4.headers['X-RateLimit-Remaining']).toBe('0');
    expect(res4.headers['Retry-After']).toBe('60');
    expect(res4.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        code: 'RATE_LIMITED',
        retryAfter: now + windowMs,
      }),
    );
  });

  it('윈도우 만료 후 새 윈도우의 카운트와 resetTime으로 헤더를 갱신한다', () => {
    const start = 1_700_000_000_000;
    const windowMs = 60_000;
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(start);

    const limiter = authRateLimit(2, windowMs);
    const next: NextFunction = jest.fn();

    limiter(createMockReq('10.0.0.2'), createMockRes(), next);
    limiter(createMockReq('10.0.0.2'), createMockRes(), next);

    const afterExpiry = start + windowMs + 1;
    nowSpy.mockReturnValue(afterExpiry);

    const resAfterReset = createMockRes();
    limiter(createMockReq('10.0.0.2'), resAfterReset, next);

    expect(next).toHaveBeenCalledTimes(3);
    expect(resAfterReset.headers['X-RateLimit-Remaining']).toBe('1');
    expect(resAfterReset.headers['X-RateLimit-Reset']).toBe(new Date(afterExpiry + windowMs).toISOString());
  });

  it('같은 IP에서 User-Agent를 바꿔도 레이트리밋을 우회할 수 없다', () => {
    const limiter = authRateLimit(2, 60_000);
    const next: NextFunction = jest.fn();

    limiter(createMockReq('10.0.0.3', 'Agent-1'), createMockRes(), next);
    limiter(createMockReq('10.0.0.3', 'Agent-2'), createMockRes(), next);

    const blockedRes = createMockRes();
    limiter(createMockReq('10.0.0.3', 'Agent-3'), blockedRes, next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(blockedRes.status).toHaveBeenCalledWith(429);
  });
});
