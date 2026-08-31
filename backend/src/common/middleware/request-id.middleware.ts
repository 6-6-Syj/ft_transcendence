import { Request, Response, NextFunction } from 'express';
import { randomBytes } from 'crypto';
import { requestStorage } from '../context/request.context';

export function requestIdMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const id = `req_${randomBytes(4).toString('hex')}`;
  req['requestId'] = id;
  res.setHeader('x-request-id', id);

  requestStorage.run({ requestId: id }, () => {
    next();
  });
}
