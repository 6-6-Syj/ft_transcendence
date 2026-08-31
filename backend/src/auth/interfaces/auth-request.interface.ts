export interface JwtUserPayload {
  id: number;
  username: string;
}

declare global {
  namespace Express {
    interface User {
      id: number;
      username: string;
    }
  }
}
