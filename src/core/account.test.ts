function load(key = 'sb_publishable_test') {
  const env = process.env;
  let account!: typeof import('./account');
  try {
    process.env = { ...env, EXPO_PUBLIC_SUPABASE_URL: 'https://project.supabase.co/', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key };
    jest.isolateModules(() => { account = jest.requireActual('./account'); });
    return account;
  } finally {
    process.env = env;
  }
}

const api = load();
const email = 'test@example.com';
const valid = {
  access_token: 'new-access', refresh_token: 'new-refresh', expires_at: 4102444800, user: { id: 'uid', email },
};

function reply(status: number, payload?: unknown) {
  return jest.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify(payload), { status }));
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('sends an email OTP and verifies a code without dropping its leading zero', async () => {
  const request = reply(200, {});
  await api.sendCode(' ' + email + ' ');
  expect(request).toHaveBeenCalledWith('https://project.supabase.co/auth/v1/otp', expect.objectContaining({
    headers: { apikey: 'sb_publishable_test', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, create_user: true }),
  }));
  reply(200, valid);
  await expect(api.verifyCode(email, '012345')).resolves.toEqual({
    access: 'new-access', refresh: 'new-refresh', expiresAt: 4102444800000, id: 'uid', email,
  });
  expect(request).toHaveBeenLastCalledWith(expect.stringMatching(/\/verify$/), expect.objectContaining({
    body: JSON.stringify({ type: 'email', email, token: '012345' }),
  }));
});

it('does not send invalid input or use an unconfigured project', async () => {
  const request = reply(200);
  await expect(api.sendCode('test')).rejects.toThrow('valid email');
  await expect(api.verifyCode(email, 'abc')).rejects.toThrow('numeric');
  await expect(load('').sendCode(email)).rejects.toThrow('not configured');
  expect(load('sb_secret_no').configured).toBe(false);
  expect(load('eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.signature').configured).toBe(false);
  expect(request).not.toHaveBeenCalled();
});

it('rejects malformed responses and distinguishes a bad code from a revoked session', async () => {
  reply(200, {});
  await expect(api.verifyCode(email, '012345')).rejects.toThrow('valid session');
  reply(403, { message: 'private server message' });
  await expect(api.verifyCode(email, '012345')).rejects.toThrow('expired code');
  await expect(api.renew('bad')).rejects.toBeInstanceOf(api.InvalidSession);
});

it('rotates credentials and signs out of the current device only', async () => {
  const request = reply(200, valid);
  const next = await api.renew('old-refresh');
  expect(request).toHaveBeenCalledWith(expect.stringContaining('grant_type=refresh_token'), expect.objectContaining({
    body: JSON.stringify({ refresh_token: 'old-refresh' }),
  }));
  expect(next.refresh).toBe('new-refresh');
  reply(204);
  await api.logout(next.access);
  expect(request).toHaveBeenLastCalledWith(expect.stringContaining('logout?scope=local'), expect.objectContaining({
    headers: expect.objectContaining({ Authorization: 'Bearer new-access' }),
  }));
});

it('sends authenticated RPCs and does not treat insufficient permissions as lost credentials', async () => {
  const request = reply(200, { companies: [] });
  await expect(api.rpc('token', 'directory', {})).resolves.toEqual({ companies: [] });
  expect(request).toHaveBeenCalledWith(expect.stringMatching(/\/rpc\/directory$/), expect.objectContaining({
    headers: expect.objectContaining({ Authorization: 'Bearer token' }),
  }));
  reply(403);
  await expect(api.rpc('token', 'roster', {})).rejects.toThrow('permission');
  reply(401);
  await expect(api.rpc('token', 'directory', {})).rejects.toBeInstanceOf(api.InvalidSession);
});

it('keeps service failures distinct from revoked sessions', async () => {
  reply(503);
  await expect(api.renew('refresh')).rejects.toThrow('temporarily unavailable');
  reply(429);
  await expect(api.sendCode(email)).rejects.toThrow('Too many attempts');
});

it('aborts stalled requests', async () => {
  jest.useFakeTimers();
  jest.spyOn(globalThis, 'fetch').mockImplementation((_input, options) =>
    new Promise((_resolve, reject) => options?.signal?.addEventListener('abort', () => reject(new Error()))));
  const outcome = expect(api.renew('refresh')).rejects.toThrow('timed out');
  jest.advanceTimersByTime(15000);
  await outcome;
});

it('accepts only this project’s email links and ignores redirects', async () => {
  const request = reply(200, valid);
  const suffix = '/auth/v1/verify?token=opaque&type=signup&redirect_to=https://example.org';
  await expect(api.verifyCode(email, 'https://other.supabase.co' + suffix)).rejects.toThrow('sign-in link');
  expect(request).not.toHaveBeenCalled();
  await expect(api.verifyCode(email, 'https://project.supabase.co' + suffix)).resolves.toMatchObject({ email });
  expect(request).toHaveBeenCalledWith('https://project.supabase.co/auth/v1/verify', expect.objectContaining({
    body: JSON.stringify({ type: 'email', token_hash: 'opaque' }),
  }));
});

it('requests an existing account only during recovery, including resends', async () => {
  const request = reply(200, {});
  await api.sendCode(email, 'recover');
  await api.sendCode(email, 'recover');
  expect(request.mock.calls.map(([, options]) => JSON.parse(String(options?.body))))
    .toEqual(Array(2).fill({ email, create_user: false }));
});

it.each(['123456', 'https://project.supabase.co/auth/v1/verify?token=opaque&type=magiclink'])(
  'rejects an unexpected identity and closes only the returned session (%#)', async code => {
    const request = reply(200, valid);
    await expect(api.verifyCode('different@example.org', code)).rejects.toThrow('different email');
    expect(request).toHaveBeenLastCalledWith(expect.stringMatching(/logout\?scope=local$/), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer new-access' }),
    }));
  });

it('revokes other devices without revoking the active session', async () => {
  const request = reply(204);
  await api.logoutOthers('current');
  expect(request).toHaveBeenCalledWith('https://project.supabase.co/auth/v1/logout?scope=others', expect.objectContaining({
    headers: expect.objectContaining({ Authorization: 'Bearer current' }),
  }));
  reply(503);
  await expect(api.logoutOthers('current')).rejects.toThrow('temporarily unavailable');
});

it('deletes only the freshly verified account after preparing local storage', async () => {
  const request = reply(200, { deleted: true });
  request.mockResolvedValueOnce(new Response(JSON.stringify(valid)));
  const prepare = jest.fn(async () => {});
  await expect(api.deleteWithProof('uid', email, '123456', prepare)).resolves.toBe('deleted');
  expect(prepare).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenLastCalledWith('https://project.supabase.co/rest/v1/rpc/delete_my_account',
    expect.objectContaining({ body: '{}', headers: expect.objectContaining({ Authorization: 'Bearer new-access' }) }));
});

it('does not delete after account mismatch or inability to clear offline access', async () => {
  const request = reply(200, valid);
  const prepare = jest.fn(async () => { throw new Error('storage'); });
  await expect(api.deleteWithProof('other', email, '123456', prepare)).rejects.toThrow('different account');
  expect(prepare).not.toHaveBeenCalled();
  await expect(api.deleteWithProof('uid', email, '123456', prepare)).rejects.toThrow('storage');
  expect(request.mock.calls.map(([url]) => String(url)).join()).not.toContain('delete_my_account');
});

it.each(['last_admin', 'reauthenticate', 'unknown'])('handles deletion outcome %s and closes the proof session', async reason => {
  const request = reply(204);
  request.mockResolvedValueOnce(new Response(JSON.stringify(valid)))
    .mockResolvedValueOnce(new Response(JSON.stringify({ deleted: false, reason }), { status: reason === 'unknown' ? 503 : 200 }));
  await expect(api.deleteWithProof('uid', email, '123456', async () => {})).resolves.toBe(reason);
  expect(request).toHaveBeenLastCalledWith(expect.stringMatching(/logout\?scope=local$/), expect.anything());
});
