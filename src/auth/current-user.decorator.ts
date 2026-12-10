import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { AdminUserModel } from './auth.types';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AdminUserModel => {
    const ctx = GqlExecutionContext.create(context);
    return ctx.getContext().req.user as AdminUserModel;
  },
);
