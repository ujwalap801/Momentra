export interface RequestWithCookies {
  headers: { cookie?: string };
}

export interface CookieResponse {
  setHeader(name: string, value: string | string[]): void;
  redirect(url: string): void;
}
