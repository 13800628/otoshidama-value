function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`環境変数 {$name} がありません`);
  return value;
};

export const env = {
  clientId: required('GITHUB_CLIENT_ID'),
  clientSecret: required('GITHUB_CLIENT_SECRET'),
  cookieSecret: required('COOKIE_SECRET'),
  appUrl: required('APP_URL'),
};
