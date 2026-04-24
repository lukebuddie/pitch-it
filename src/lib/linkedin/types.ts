/** LinkedIn OAuth 2.0 token endpoint response */
export type LinkedInTokenResponse = {
  access_token: string;
  expires_in: number;
  scope?: string;
  token_type: string;
  id_token?: string;
  refresh_token?: string;
  refresh_token_expires_in?: number;
};

/** OpenID Connect userinfo (openid profile email) */
export type LinkedInUserInfo = {
  sub: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  email?: string;
  email_verified?: boolean;
  locale?: string;
};

export type LinkedInOAuthErrorResponse = {
  error?: string;
  error_description?: string;
};
